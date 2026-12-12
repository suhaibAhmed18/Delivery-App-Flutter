"use client";

import { Lock } from "lucide-react";
import { useActionState } from "react";

import { FormMessage } from "@/components/form-errors";
import { SubmitButton } from "@/components/submit-button";
import type { FormState } from "@/lib/auth-forms";

import { startCheckout } from "./actions";

/** The button that opens Stripe Checkout for the activation fee. */
export function PayForm({ amount }: { amount: string }) {
  const [state, action] = useActionState(startCheckout, {} as FormState);
  return (
    <form action={action} className="grid gap-4">
      <FormMessage state={state} />
      <SubmitButton className="w-full sm:w-auto">
        <Lock aria-hidden className="size-4" strokeWidth={2.5} />
        Pay {amount}
      </SubmitButton>
    </form>
  );
}
