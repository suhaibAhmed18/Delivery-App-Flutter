"use client";

import { useActionState } from "react";

import { CodeField } from "@/components/code-field";
import { FormMessage } from "@/components/form-errors";
import { SubmitButton } from "@/components/submit-button";
import type { FormState } from "@/lib/auth-forms";

import { verifySecondFactor } from "../../actions";

export function VerifyForm({ next }: { next: string | null }) {
  const [state, action] = useActionState(verifySecondFactor, {} as FormState);
  return (
    <form action={action} className="grid gap-5" noValidate>
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <FormMessage state={state} />
      <CodeField label="6-digit code" error={state.fields?.code} />
      <SubmitButton className="w-full">Verify</SubmitButton>
    </form>
  );
}
