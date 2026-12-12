"use client";

import { useActionState } from "react";

import { FormMessage } from "@/components/form-errors";
import { PasswordField } from "@/components/password-field";
import { SubmitButton } from "@/components/submit-button";
import type { FormState } from "@/lib/auth-forms";

import { deleteAccount } from "./actions";

export function DeleteForm() {
  const [state, action] = useActionState(deleteAccount, {} as FormState);
  return (
    <form action={action} className="grid gap-5" noValidate>
      <FormMessage state={state} />
      <PasswordField label="Enter your password to confirm" autoComplete="current-password" error={state.fields?.password} />
      <SubmitButton kind="danger" className="w-full">
        Delete my account
      </SubmitButton>
    </form>
  );
}
