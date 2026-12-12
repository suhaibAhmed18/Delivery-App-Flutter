"use client";

import { useActionState } from "react";

import { CodeField } from "@/components/code-field";
import { FormMessage } from "@/components/form-errors";
import { SubmitButton } from "@/components/submit-button";
import type { FormState } from "@/lib/auth-forms";

import { confirmSignUp, resendSignUpCode } from "../../actions";

export function ConfirmForm({ resent }: { resent: boolean }) {
  const [state, action] = useActionState(confirmSignUp, {} as FormState);
  const [resendState, resend] = useActionState(resendSignUpCode, (resent ? { notice: "Your email isn't confirmed yet, so we sent a new code." } : {}) as FormState);
  return (
    <div className="grid gap-5">
      <form action={action} className="grid gap-5" noValidate>
        <FormMessage state={state.error || state.notice ? state : resendState} />
        <CodeField label="6-digit code" error={state.fields?.code} />
        <SubmitButton className="w-full">Confirm email</SubmitButton>
      </form>
      <form action={resend} className="text-center">
        <SubmitButton kind="ghost" className="h-10 text-sm">
          Send a new code
        </SubmitButton>
      </form>
    </div>
  );
}
