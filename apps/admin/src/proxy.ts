import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { contentSecurityPolicy, newNonce } from "@/lib/csp";
import { env } from "@/lib/env";
import { sessionCookieOptions } from "@/lib/supabase/cookies";

/** Pages for signed-in people only. Each page still checks access itself. */
const PRIVATE = ["/home", "/account", "/restaurant", "/admin"];

/** Explains deletion to anyone (app stores link here), then asks to sign in. */
const PUBLIC_EXCEPTIONS = new Set(["/account/delete"]);

/**
 * Runs before every page: gives the response its own script nonce, refreshes
 * the Supabase session (so pages see a current token), and sends signed-out
 * visitors on private pages to sign-in. This is a convenience, not the
 * access check: pages and server actions verify the session themselves.
 */
export async function proxy(request: NextRequest) {
  const nonce = newNonce();
  const csp = contentSecurityPolicy(nonce, process.env.NODE_ENV === "development");

  // What the page sees: the nonce, the policy (Next reads its nonce from
  // here), and the cookies as refreshed below.
  const forwarded = () => {
    const headers = new Headers(request.headers);
    headers.set("x-nonce", nonce);
    headers.set("content-security-policy", csp);
    return headers;
  };

  let response = NextResponse.next({ request: { headers: forwarded() } });
  const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = env();
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: sessionCookieOptions(),
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(toSet, cacheHeaders) {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request: { headers: forwarded() } });
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
        // Keeps shared caches from storing a response that sets a session.
        for (const [key, value] of Object.entries(cacheHeaders)) response.headers.set(key, value);
      },
    },
  });

  // Verifies the token's signature and refreshes it when it has expired.
  // Nothing may run between creating the client and this call.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);

  const path = request.nextUrl.pathname;
  const isPrivate = !PUBLIC_EXCEPTIONS.has(path) && PRIVATE.some((p) => path === p || path.startsWith(`${p}/`));
  if (isPrivate && !signedIn) {
    const url = request.nextUrl.clone();
    url.pathname = "/sign-in";
    url.search = "";
    url.searchParams.set("next", path);
    const redirect = NextResponse.redirect(url);
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    redirect.headers.set("Content-Security-Policy", csp);
    return redirect;
  }

  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      // Everything but build assets and files with an extension.
      source: "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2|txt)$).*)",
      // Prefetches carry no HTML, so they need no nonce.
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
