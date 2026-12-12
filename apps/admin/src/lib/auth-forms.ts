import { z } from "zod";

/** What a form shows after a failed submit. */
export interface FormState {
  error?: string;
  fields?: Partial<Record<string, string>>;
  /** Typed values to put back, so nothing is retyped (never passwords). */
  values?: Partial<Record<string, string>>;
  notice?: string;
}

export const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "That email is too long.")
  .pipe(z.email("Enter an email address like name@example.com."));

/** The same rule Supabase Auth enforces (config.toml): 12+ with a-z, A-Z and 0-9. */
export const newPasswordField = z
  .string()
  .min(12, "Use at least 12 characters.")
  .max(72, "Use at most 72 characters.")
  .refine((v) => /[a-z]/.test(v) && /[A-Z]/.test(v) && /[0-9]/.test(v), {
    message: "Mix lowercase and capital letters with at least one number.",
  });

export const passwordField = z.string().min(1, "Enter your password.").max(72, "That password is too long.");

export const codeField = z
  .string()
  .transform((v) => v.replace(/\s+/g, ""))
  .pipe(z.string().regex(/^[0-9]{6}$/, "Enter the 6-digit code."));

/** Field errors keyed by field name, first message each. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}

/** Copy for Supabase Auth's error codes; never the raw message. */
export function authErrorMessage(code: string | undefined): string {
  switch (code) {
    case "invalid_credentials":
      return "That email and password don't match an account.";
    case "otp_expired":
      return "That code is wrong or has expired. Check the latest email, or send a new code.";
    case "mfa_verification_failed":
    case "mfa_challenge_expired":
      return "That code didn't work. Codes change every 30 seconds; try the current one.";
    case "weak_password":
      return "Choose a stronger password: 12 or more characters, mixing letters and numbers.";
    case "same_password":
      return "Choose a password you haven't used for this account.";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
    case "too_many_attempts":
      return "Too many tries. Wait a few minutes, then try again.";
    case "signup_disabled":
      return "New accounts can't be created right now.";
    case "network":
      return "We couldn't reach the server. Check your connection and try again.";
    default:
      return "Something went wrong on our side. Try again in a moment.";
  }
}
