"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { ServiceError, callService } from "@/lib/api";
import { authErrorMessage, fieldErrors, passwordField, type FormState } from "@/lib/auth-forms";
import { RateLimiter } from "@/lib/rate-limit";
import { getViewer } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

const attempts = new RateLimiter(5, 15 * 60_000);

/** Why the service kept the account, in words. */
function refusal(error: unknown): string {
  if (!(error instanceof ServiceError)) return authErrorMessage(undefined);
  switch (error.code) {
    case "open_orders":
      return "You have an order on its way. You can delete your account once it's delivered or cancelled.";
    case "staff_account":
      return "This is a work account for a restaurant, courier or our team. Ask the account's administrator to close it.";
    case "rate_limited":
      return authErrorMessage("too_many_attempts");
    case "unavailable":
      return authErrorMessage("network");
    default:
      return authErrorMessage(undefined);
  }
}

/**
 * Deletes the signed-in account. The password is checked by signing in
 * again: the service only deletes for a sign-in from the last ten minutes.
 */
export async function deleteAccount(_: FormState, form: FormData): Promise<FormState> {
  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in?next=/account/delete");
  const parsed = z.object({ password: passwordField }).safeParse({ password: form.get("password") });
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  if (!attempts.take(viewer.userId)) return { error: authErrorMessage("too_many_attempts") };

  const supabase = await createClient();
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: viewer.email,
    password: parsed.data.password,
  });
  if (signInError) {
    return signInError.code === "invalid_credentials"
      ? { fields: { password: "That password isn't right." } }
      : { error: authErrorMessage(signInError.code) };
  }
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return { error: authErrorMessage(undefined) };

  try {
    await callService<void>("/v1/me", { token, method: "DELETE" });
  } catch (error) {
    return { error: refusal(error) };
  }
  // The account is gone; clear this browser's session cookies.
  await supabase.auth.signOut({ scope: "local" });
  redirect("/account/delete?done=1");
}
