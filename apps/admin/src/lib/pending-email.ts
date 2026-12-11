import "server-only";

import { cookies } from "next/headers";

/** The email waiting for a code, kept in a cookie so it never sits in a URL. */
const PENDING_EMAIL = "pending_email";

export async function readPendingEmail(): Promise<string | undefined> {
  return (await cookies()).get(PENDING_EMAIL)?.value;
}

/** Only callable from server actions, where cookies can be written. */
export async function rememberPendingEmail(email: string) {
  (await cookies()).set(PENDING_EMAIL, email, {
    path: "/",
    maxAge: 60 * 60,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
}

export async function forgetPendingEmail() {
  (await cookies()).delete(PENDING_EMAIL);
}
