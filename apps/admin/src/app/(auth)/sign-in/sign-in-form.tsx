"use client";

import Link from "next/link";
import { useActionState } from "react";

import { FormMessage } from "@/components/form-errors";
import { PasswordField } from "@/components/password-field";
import { SubmitButton } from "@/components/submit-button";
import { TextField } from "@/components/ui/field";
import type { FormState } from "@/lib/auth-forms";

import { signIn } from "../actions";

export function SignInForm({ next }: { next: string | null }) {
  const [state, action] = useActionState(signIn, {} as FormState);
  return (
    <form action={action} className="grid gap-5" noValidate>
      {next ? <input type="hidden" name="next" value={next} /> : null}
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
        autoComplete="current-password"
        error={state.fields?.password}
        aside={
          <Link href="/forgot-password" className="rounded-xs text-[13px] font-bold text-primary hover:underline">
            Forgot password?
          </Link>
        }
      />
      <SubmitButton className="mt-1 w-full">Sign in</SubmitButton>
    </form>
  );
}
