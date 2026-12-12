"use client";

import Link from "next/link";
import { useActionState } from "react";

import { FormMessage } from "@/components/form-errors";
import { PasswordField } from "@/components/password-field";
import { SubmitButton } from "@/components/submit-button";
import { TextField } from "@/components/ui/field";
import type { FormState } from "@/lib/auth-forms";

import { signUp } from "../actions";

export function SignUpForm() {
  const [state, action] = useActionState(signUp, {} as FormState);
  const termsError = state.fields?.terms;
  return (
    <form action={action} className="grid gap-5" noValidate>
      <FormMessage state={state} />
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.values?.email}
        error={state.fields?.email}
      />
      <PasswordField
        label="Password"
        autoComplete="new-password"
        error={state.fields?.password}
        hint="At least 12 characters, with lowercase and capital letters and a number."
      />
      <div className="grid gap-1.5">
        <label className="flex items-start gap-3 text-[15px] leading-snug">
          <input
            type="checkbox"
            name="terms"
            // Not `required`: browsers would flag the unticked box as invalid
            // before anyone touches it. The server checks it.
            aria-required
            aria-invalid={termsError ? true : undefined}
            aria-describedby={termsError ? "terms-error" : undefined}
            className="mt-0.5 size-5 shrink-0 rounded-[6px] accent-[var(--gh-primary)]"
          />
          <span>
            I agree to the{" "}
            <Link href="/legal/terms" target="_blank" className="font-bold text-primary hover:underline">
              Terms of Service
            </Link>{" "}
            and the{" "}
            <Link href="/legal/privacy" target="_blank" className="font-bold text-primary hover:underline">
              Privacy Policy
            </Link>
            .
          </span>
        </label>
        {termsError ? (
          <p id="terms-error" className="pl-8 text-[13px] font-semibold text-danger">
            {termsError}
          </p>
        ) : null}
      </div>
      <SubmitButton className="mt-1 w-full">Create account</SubmitButton>
    </form>
  );
}
