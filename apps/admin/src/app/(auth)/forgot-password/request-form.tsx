"use client";

import { useActionState } from "react";

import { FormMessage } from "@/components/form-errors";
import { SubmitButton } from "@/components/submit-button";
import { TextField } from "@/components/ui/field";
import type { FormState } from "@/lib/auth-forms";

import { requestPasswordReset } from "../actions";

export function RequestForm() {
  const [state, action] = useActionState(requestPasswordReset, {} as FormState);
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
      <SubmitButton className="w-full">Send a code</SubmitButton>
    </form>
  );
}
