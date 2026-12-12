"use client";

import Link from "next/link";
import { useActionState, type ReactNode } from "react";

import { FormMessage } from "@/components/form-errors";
import { SubmitButton } from "@/components/submit-button";
import { SelectField, TextField } from "@/components/ui/field";
import type { FormState } from "@/lib/auth-forms";
import { CUISINES, US_STATES, US_TIME_ZONES } from "@/lib/onboarding";

import { submitApplication } from "../actions";

const CUISINE_OPTIONS = CUISINES.map((c) => [c, c] as const);

/** The restaurant application. `start` fills it in again after a declined one. */
export function ApplyForm({ start }: { start?: Partial<Record<string, string>> }) {
  const [state, action] = useActionState(submitApplication, { values: start } as FormState);
  const v = state.values ?? {};
  const e = state.fields ?? {};
  const termsError = e.terms;
  return (
    <form action={action} className="grid gap-8" noValidate>
      <FormMessage state={state} />

      <Group title="Your restaurant">
        <TextField
          label="Restaurant name"
          name="restaurantName"
          required
          maxLength={80}
          autoComplete="off"
          defaultValue={v.restaurantName}
          error={e.restaurantName}
          hint="As customers will see it."
        />
        <SelectField
          label="Cuisine"
          name="cuisine"
          required
          placeholder="Choose a cuisine"
          options={CUISINE_OPTIONS}
          defaultValue={v.cuisine ?? ""}
          error={e.cuisine}
        />
      </Group>

      <Group title="Business and contact">
        <TextField
          label="Legal business name"
          name="legalName"
          required
          maxLength={200}
          autoComplete="organization"
          defaultValue={v.legalName}
          error={e.legalName}
          hint="As registered with your state, for example Lucia's Kitchen LLC."
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            label="Contact name"
            name="contactName"
            required
            maxLength={120}
            autoComplete="name"
            defaultValue={v.contactName}
            error={e.contactName}
          />
          <TextField
            label="Phone"
            name="phone"
            type="tel"
            inputMode="tel"
            required
            maxLength={30}
            autoComplete="tel-national"
            placeholder="(512) 555-0142"
            defaultValue={v.phone}
            error={e.phone}
          />
        </div>
      </Group>

      <Group title="Address">
        <TextField
          label="Street address"
          name="addressLine1"
          required
          maxLength={200}
          autoComplete="address-line1"
          defaultValue={v.addressLine1}
          error={e.addressLine1}
        />
        <TextField
          label="Suite or unit (optional)"
          name="addressLine2"
          maxLength={100}
          autoComplete="address-line2"
          defaultValue={v.addressLine2}
          error={e.addressLine2}
        />
        <div className="grid gap-5 sm:grid-cols-[1fr_1fr_140px]">
          <TextField
            label="City"
            name="city"
            required
            maxLength={100}
            autoComplete="address-level2"
            defaultValue={v.city}
            error={e.city}
          />
          <SelectField
            label="State"
            name="state"
            required
            placeholder="Choose"
            autoComplete="address-level1"
            options={US_STATES}
            defaultValue={v.state ?? ""}
            error={e.state}
          />
          <TextField
            label="ZIP code"
            name="postalCode"
            required
            inputMode="numeric"
            maxLength={10}
            autoComplete="postal-code"
            defaultValue={v.postalCode}
            error={e.postalCode}
          />
        </div>
        <SelectField
          label="Time zone"
          name="timeZone"
          required
          placeholder="Choose a time zone"
          options={US_TIME_ZONES}
          defaultValue={v.timeZone ?? ""}
          error={e.timeZone}
          hint="Used for your opening hours and order times."
        />
      </Group>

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
            I&apos;m authorized to act for this business, the details above are accurate, and I agree to the{" "}
            <Link href="/legal/terms#partners" target="_blank" className="font-bold text-primary hover:underline">
              partner terms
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

      <SubmitButton className="w-full sm:w-auto sm:justify-self-start">Continue to payment</SubmitButton>
    </form>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="grid gap-5">
      <legend className="mb-4 font-display text-[19px] font-extrabold tracking-[-0.02em]">{title}</legend>
      {children}
    </fieldset>
  );
}
