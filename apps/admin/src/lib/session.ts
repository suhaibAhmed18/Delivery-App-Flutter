import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { callService } from "@/lib/api";
import { homeFor, type RoleGrant } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

type AuthClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Whether this session still owes its second factor, or null if the Auth
 * server could not say. The token must be passed: without it supabase-js
 * reads the account's factor list from the session cookie, which the visitor
 * can edit, so a stolen password could skip the authenticator step.
 */
export async function secondFactorPending(supabase: AuthClient, token: string): Promise<boolean | null> {
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel(token);
  if (error || !data) return null;
  return data.nextLevel === "aal2" && data.currentLevel !== "aal2";
}

export interface Viewer {
  userId: string;
  email: string;
  /** Roles as the service grants them now (staff roles only after a second factor). */
  roles: RoleGrant[];
  /** The account has an authenticator app and this session has not used it yet. */
  needsSecondFactor: boolean;
  /** The access token, for calls to the service. Never sent to the page. */
  token: string;
}

/**
 * Whether someone is signed in, from the verified token alone: for headers
 * and public pages that must not depend on the service being up.
 */
export const getSignedIn = cache(async (): Promise<{ email: string } | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  return { email: typeof claims.email === "string" ? claims.email : "" };
});

/**
 * Who is signed in, checked once per request: the token's signature is
 * verified, and roles come from the service, which reads them fresh from the
 * database. Null when signed out or the token is not valid.
 */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  if (!claims?.sub) return null;

  // Only the token is read from the session; its signature was checked above.
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  if (!token) return null;

  const [pending, me] = await Promise.all([
    secondFactorPending(supabase, token),
    callService<{ userId: string; roles: RoleGrant[] }>("/v1/me", { token }),
  ]);
  // Fail closed: if we can't tell whether a second factor is owed, treat the
  // visitor as signed out rather than let them past it.
  if (pending === null) return null;
  return {
    userId: claims.sub,
    email: typeof claims.email === "string" ? claims.email : "",
    roles: me.roles,
    needsSecondFactor: pending,
    token,
  };
});

/**
 * The signed-in person, or a redirect to sign-in (and back to `next` after).
 * Accounts with an authenticator app must use it before any private page.
 */
export async function requireViewer(next: string): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  if (viewer.needsSecondFactor) redirect(`/sign-in/verify?next=${encodeURIComponent(next)}`);
  return viewer;
}

export { homeFor };
