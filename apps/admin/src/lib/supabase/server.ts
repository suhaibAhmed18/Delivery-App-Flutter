import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { env } from "@/lib/env";
import { sessionCookieOptions } from "@/lib/supabase/cookies";

/**
 * Supabase for server components, server actions and route handlers, with
 * the visitor's session in cookies. Session cookies are httpOnly: no script
 * on the page can read the tokens.
 */
export async function createClient() {
  const store = await cookies();
  const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = env();
  return createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: sessionCookieOptions(),
    cookies: {
      getAll: () => store.getAll(),
      setAll(toSet) {
        try {
          for (const { name, value, options } of toSet) store.set(name, value, options);
        } catch {
          // Called while rendering a page, where cookies are read-only. The
          // proxy refreshes the session on every request, so nothing is lost.
        }
      },
    },
  });
}
