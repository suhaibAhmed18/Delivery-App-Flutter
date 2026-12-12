"use client";

import { useActionState } from "react";

import { CodeField } from "@/components/code-field";
import { FormMessage } from "@/components/form-errors";
import { PasswordField } from "@/components/password-field";
import { SubmitButton } from "@/components/submit-button";
import type { FormState } from "@/lib/auth-forms";

import { resendResetCode, resetPassword } from "../../actions";

export function ResetForm() {
  const [state, action] = useActionState(resetPassword, {} as FormState);
  const [resendState, resend] = useActionState(resendResetCode, {} as FormState);
  return (
    <div className="grid gap-5">
      <form action={action} className="grid gap-5" noValidate>
        <FormMessage state={state.error || state.notice ? state : resendState} />
        <CodeField label="6-digit code" error={state.fields?.code} defaultValue={state.values?.code} />
        <PasswordField
          label="New password"
          autoComplete="new-password"
          error={state.fields?.password}
          hint="At least 12 characters, with lowercase and capital letters and a number."
        />
        <SubmitButton className="w-full">Set new password</SubmitButton>
      </form>
      <form action={resend} className="text-center">
        <SubmitButton kind="ghost" className="h-10 text-sm">
          Send a new code
        </SubmitButton>
      </form>
    </div>
  );
}
