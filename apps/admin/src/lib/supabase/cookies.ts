/**
 * Cookie settings for the Supabase session: never readable by script (only
 * the server talks to Supabase), https-only in production, and not sent on
 * cross-site posts.
 */
export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
  };
}
