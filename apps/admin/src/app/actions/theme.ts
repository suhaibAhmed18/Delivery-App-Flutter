"use server";

import { cookies } from "next/headers";

import { parseTheme, THEME_COOKIE } from "@/lib/theme";

/** Saves the visitor's appearance for a year; "system" forgets it. */
export async function setTheme(form: FormData) {
  const theme = parseTheme(form.get("theme")?.toString());
  const store = await cookies();
  if (theme === "system") {
    store.delete(THEME_COOKIE);
    return;
  }
  store.set(THEME_COOKIE, theme, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
}
