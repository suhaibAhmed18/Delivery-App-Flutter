"use server";

import type { AuthError } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import {
  authErrorMessage,
  codeField,
  emailField,
  fieldErrors,
  newPasswordField,
  passwordField,
  type FormState,
} from "@/lib/auth-forms";
import { clientIp } from "@/lib/client-ip";
import { forgetPendingEmail, readPendingEmail, rememberPendingEmail } from "@/lib/pending-email";
import { RateLimiter } from "@/lib/rate-limit";
import { safeNext } from "@/lib/safe-next";
import { secondFactorPending } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

// Per visitor address and per account, so neither many guesses from one
// place nor a spread-out attack on one account gets far.
const signInByIp = new RateLimiter(10, 60_000);
const signInByEmail = new RateLimiter(8, 15 * 60_000);
const codesByIp = new RateLimiter(10, 15 * 60_000);
const codesByEmail = new RateLimiter(6, 15 * 60_000);
const emailsByIp = new RateLimiter(5, 15 * 60_000);

async function ip() {
  return clientIp(await headers());
}

function failed(error: AuthError | null): string {
  if (!error) return authErrorMessage(undefined);
  if (error.status === 0 || error.name === "AuthRetryableFetchError") return authErrorMessage("network");
  if (error.status === 429) return authErrorMessage("over_request_rate_limit");
  return authErrorMessage(error.code);
}

const tooMany = { error: authErrorMessage("too_many_attempts") } satisfies FormState;

// Sign in ----------------------------------------------------------------

const signInSchema = z.object({ email: emailField, password: passwordField });

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const parsed = signInSchema.safeParse({ email: form.get("email"), password: form.get("password") });
  const values = { email: String(form.get("email") ?? "") };
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  const { email, password } = parsed.data;
  if (!signInByIp.take(await ip()) || !signInByEmail.take(email)) return { ...tooMany, values };

  const supabase = await createClient();
  const { data: signedIn, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error?.code === "email_not_confirmed") {
    // Their code may have expired: send a fresh one and ask for it.
    await supabase.auth.resend({ type: "signup", email });
    await rememberPendingEmail(email);
    redirect("/sign-up/confirm?resent=1");
  }
  if (error) return { error: failed(error), values };

  const next = safeNext(form.get("next"));
  const pending = await secondFactorPending(supabase, signedIn.session.access_token);
  if (pending === null) return { error: authErrorMessage("network"), values };
  if (pending) {
    redirect(next ? `/sign-in/verify?next=${encodeURIComponent(next)}` : "/sign-in/verify");
  }
  redirect(next ?? "/home");
}

// Second factor -------------------------------------------------------------

export async function verifySecondFactor(_: FormState, form: FormData): Promise<FormState> {
  const parsed = z.object({ code: codeField }).safeParse({ code: form.get("code") });
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) redirect("/sign-in");
  if (!codesByIp.take(await ip()) || !codesByEmail.take(`mfa:${userId}`)) return tooMany;

  const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
  const factor = factors?.totp.find((f) => f.status === "verified");
  if (listError || !factor) return { error: failed(listError) };

  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: parsed.data.code });
  if (error) return { error: failed(error) };
  redirect(safeNext(form.get("next")) ?? "/home");
}

// Sign up ----------------------------------------------------------------

const signUpSchema = z.object({
  email: emailField,
  password: newPasswordField,
  terms: z.literal("on", { error: "Agree to the Terms of Service and Privacy Policy to continue." }),
});

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const values = { email: String(form.get("email") ?? "") };
  const parsed = signUpSchema.safeParse({
    email: form.get("email"),
    password: form.get("password"),
    terms: form.get("terms") ?? undefined,
  });
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  if (!emailsByIp.take(await ip())) return { ...tooMany, values };

  const supabase = await createClient();
  // For an email that already has an account, Supabase answers the same way
  // and sends nothing, so this page never reveals who has an account.
  const { error } = await supabase.auth.signUp({ email: parsed.data.email, password: parsed.data.password });
  if (error) return { error: failed(error), values };
  await rememberPendingEmail(parsed.data.email);
  redirect("/sign-up/confirm");
}

export async function confirmSignUp(_: FormState, form: FormData): Promise<FormState> {
  const email = await readPendingEmail();
  if (!email) redirect("/sign-up");
  const parsed = z.object({ code: codeField }).safeParse({ code: form.get("code") });
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  if (!codesByIp.take(await ip()) || !codesByEmail.take(email)) return tooMany;

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token: parsed.data.code, type: "signup" });
  if (error) return { error: failed(error) };
  await forgetPendingEmail();
  redirect("/home");
}

export async function resendSignUpCode(): Promise<FormState> {
  const email = await readPendingEmail();
  if (!email) redirect("/sign-up");
  if (!emailsByIp.take(await ip())) return tooMany;
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({ type: "signup", email });
  if (error) return { error: failed(error) };
  return { notice: "We sent a new code. It can take a minute to arrive." };
}

// Password reset -----------------------------------------------------------

export async function requestPasswordReset(_: FormState, form: FormData): Promise<FormState> {
  const values = { email: String(form.get("email") ?? "") };
  const parsed = z.object({ email: emailField }).safeParse({ email: form.get("email") });
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  if (!emailsByIp.take(await ip())) return { ...tooMany, values };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email);
  // Only a failure to reach Supabase is reported; an unknown email looks
  // like any other, so the form never reveals who has an account.
  if (error && (error.status === 0 || error.status === 429)) return { error: failed(error), values };
  await rememberPendingEmail(parsed.data.email);
  redirect("/forgot-password/reset");
}

const resetSchema = z.object({ code: codeField, password: newPasswordField });

export async function resetPassword(_: FormState, form: FormData): Promise<FormState> {
  const email = await readPendingEmail();
  if (!email) redirect("/forgot-password");
  const parsed = resetSchema.safeParse({ code: form.get("code"), password: form.get("password") });
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values: { code: String(form.get("code") ?? "") } };
  if (!codesByIp.take(await ip()) || !codesByEmail.take(email)) return tooMany;

  const supabase = await createClient();
  // A code is single-use: if it worked on an earlier try but the password
  // was refused, the person is already signed in and only the password is left.
  const { data: current } = await supabase.auth.getClaims();
  if (current?.claims?.email !== email) {
    const { error: verifyError } = await supabase.auth.verifyOtp({ email, token: parsed.data.code, type: "recovery" });
    if (verifyError) return { error: failed(verifyError) };
  }
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: failed(error), values: { code: parsed.data.code } };
  await forgetPendingEmail();
  redirect("/home");
}

export async function resendResetCode(): Promise<FormState> {
  const email = await readPendingEmail();
  if (!email) redirect("/forgot-password");
  if (!emailsByIp.take(await ip())) return tooMany;
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email);
  return { notice: "If that email has an account, a new code is on its way." };
}
