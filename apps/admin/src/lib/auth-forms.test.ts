import { describe, expect, it } from "vitest";
import { z } from "zod";

import { authErrorMessage, codeField, emailField, fieldErrors, newPasswordField } from "./auth-forms";
import { homeFor } from "./roles";
import { parseTheme } from "./theme";

describe("form rules", () => {
  it("normalises emails and refuses bad ones", () => {
    expect(emailField.parse("  Sam@Example.COM ")).toBe("sam@example.com");
    expect(emailField.safeParse("sam@").success).toBe(false);
  });

  it("matches Supabase's password policy", () => {
    expect(newPasswordField.safeParse("Correct-Horse-9").success).toBe(true);
    expect(newPasswordField.safeParse("short-A1").success).toBe(false);
    expect(newPasswordField.safeParse("alllowercase123").success).toBe(false);
    expect(newPasswordField.safeParse("NoNumbersHereAtAll").success).toBe(false);
  });

  it("accepts a 6-digit code with spaces, nothing else", () => {
    expect(codeField.parse("123 456")).toBe("123456");
    expect(codeField.safeParse("12345").success).toBe(false);
    expect(codeField.safeParse("12345a").success).toBe(false);
  });

  it("reports the first error per field", () => {
    const result = z.object({ email: emailField, password: newPasswordField }).safeParse({ email: "x", password: "a" });
    expect(result.success).toBe(false);
    if (!result.success) expect(Object.keys(fieldErrors(result.error)).sort()).toEqual(["email", "password"]);
  });

  it("never passes Supabase's raw message through", () => {
    expect(authErrorMessage("invalid_credentials")).toMatch(/don't match/);
    expect(authErrorMessage("something_new")).toMatch(/went wrong on our side/);
  });
});

describe("homeFor", () => {
  it("sends staff, then restaurant people, then everyone else", () => {
    expect(homeFor([{ role: "customer", storeId: null }, { role: "admin", storeId: null }])).toBe("/admin");
    expect(homeFor([{ role: "merchant_staff", storeId: "s1" }])).toBe("/restaurant");
    // Everyone else is here to apply as a restaurant, or to follow their application.
    expect(homeFor([{ role: "customer", storeId: null }])).toBe("/restaurant");
  });
});

describe("parseTheme", () => {
  it("keeps light and dark, and treats anything else as system", () => {
    expect(parseTheme("dark")).toBe("dark");
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("blue")).toBe("system");
    expect(parseTheme(undefined)).toBe("system");
  });
});
