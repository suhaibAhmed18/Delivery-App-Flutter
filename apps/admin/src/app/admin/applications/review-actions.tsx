"use client";

import { Check, RotateCcw, X } from "lucide-react";
import { useActionState, useId } from "react";

import { FormMessage } from "@/components/form-errors";
import { SubmitButton } from "@/components/submit-button";
import { buttonClass } from "@/components/ui/button";
import { TextAreaField } from "@/components/ui/field";
import type { FormState } from "@/lib/auth-forms";

import { approveApplication, declineApplication, retryRefund } from "./actions";

/** Approve, or decline with a reason, for an application in review. */
export function ReviewActions({ merchantId, name, paid }: { merchantId: string; name: string; paid: boolean }) {
  const [approved, approve] = useActionState(approveApplication, {} as FormState);
  const [declined, decline] = useActionState(declineApplication, {} as FormState);
  const reasonId = useId();
  return (
    <div className="grid gap-4">
      <FormMessage state={approved} />
      <div className="flex flex-wrap items-start gap-3">
        {paid ? (
          <form action={approve}>
            <input type="hidden" name="merchantId" value={merchantId} />
            <SubmitButton aria-label={`Approve ${name}`}>
              <Check aria-hidden className="size-4" strokeWidth={2.75} />
              Approve
            </SubmitButton>
          </form>
        ) : null}
        <details className="group grow basis-72" open={Boolean(declined.error || declined.fields)}>
          <summary className={buttonClass({ kind: "danger" }, "w-fit cursor-pointer list-none [&::-webkit-details-marker]:hidden")}>
            <X aria-hidden className="size-4" strokeWidth={2.75} />
            Decline
          </summary>
          <form action={decline} className="mt-4 grid gap-4" aria-labelledby={reasonId}>
            <input type="hidden" name="merchantId" value={merchantId} />
            <p id={reasonId} className="sr-only">
              Decline {name}
            </p>
            <FormMessage state={{ error: declined.error }} />
            <TextAreaField
              label="Reason the restaurant will see"
              name="reason"
              required
              maxLength={500}
              rows={3}
              defaultValue={declined.values?.reason}
              error={declined.fields?.reason}
              hint={paid ? "The activation fee is refunded in full." : "Nothing has been paid yet."}
            />
            <SubmitButton kind="danger" className="w-full sm:w-auto sm:justify-self-start">
              {paid ? "Decline and refund" : "Decline"}
            </SubmitButton>
          </form>
        </details>
      </div>
    </div>
  );
}

/** Tries a refund again after Stripe failed or didn't answer. */
export function RetryRefund({ merchantId, name }: { merchantId: string; name: string }) {
  const [state, action] = useActionState(retryRefund, {} as FormState);
  return (
    <form action={action} className="grid gap-3">
      <FormMessage state={state} />
      <input type="hidden" name="merchantId" value={merchantId} />
      <SubmitButton kind="secondary" className="w-full sm:w-auto sm:justify-self-start" aria-label={`Retry the refund for ${name}`}>
        <RotateCcw aria-hidden className="size-4" strokeWidth={2.5} />
        Retry refund
      </SubmitButton>
    </form>
  );
}
