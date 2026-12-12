"use server";

import { redirect } from "next/navigation";

import { ServiceError, callService } from "@/lib/api";
import { authErrorMessage, fieldErrors, type FormState } from "@/lib/auth-forms";
import { FIELD_MESSAGES, usPhone } from "@/lib/onboarding";
import { applicationSchema } from "@/lib/onboarding-schema";
import { requireViewer } from "@/lib/session";

const FIELDS = [
  "restaurantName",
  "cuisine",
  "legalName",
  "contactName",
  "phone",
  "addressLine1",
  "addressLine2",
  "city",
  "state",
  "postalCode",
  "timeZone",
] as const;

/** Copy for the service's refusals that are not about one field. */
function refusal(error: unknown): string {
  if (error instanceof ServiceError) {
    if (error.code === "rate_limited") return authErrorMessage("too_many_attempts");
    if (error.code === "unavailable") return authErrorMessage("network");
    if (error.code === "payment_unavailable") {
      return "Payments are unavailable right now. Your application is saved; try again in a few minutes.";
    }
  }
  return authErrorMessage(undefined);
}

/** Sends the application. The service checks every field again and decides. */
export async function submitApplication(_: FormState, form: FormData): Promise<FormState> {
  const viewer = await requireViewer("/restaurant/apply");
  const values = Object.fromEntries(FIELDS.map((f) => [f, String(form.get(f) ?? "")]));
  const parsed = applicationSchema.safeParse({ ...values, terms: form.get("terms") ?? undefined });
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };

  const input = parsed.data;
  try {
    await callService("/v1/merchant/application", {
      token: viewer.token,
      method: "POST",
      body: {
        restaurantName: input.restaurantName,
        cuisine: input.cuisine,
        legalName: input.legalName,
        contactName: input.contactName,
        phone: usPhone(input.phone),
        addressLine1: input.addressLine1,
        addressLine2: input.addressLine2 || null,
        city: input.city,
        state: input.state,
        postalCode: input.postalCode,
        timeZone: input.timeZone,
      },
    });
  } catch (error) {
    if (error instanceof ServiceError && error.code === "already_applied") redirect("/restaurant");
    if (error instanceof ServiceError && error.code === "bad_request" && error.fields.length > 0) {
      const fields = Object.fromEntries(error.fields.map((f) => [f, FIELD_MESSAGES[f] ?? "Check this field."]));
      return { fields, values };
    }
    return { error: refusal(error), values };
  }
  redirect("/restaurant");
}

/**
 * Opens Stripe Checkout for the activation fee. The amount is the service's;
 * nothing here can change it.
 */
export async function startCheckout(): Promise<FormState> {
  const viewer = await requireViewer("/restaurant");
  let url: string | null;
  try {
    const result = await callService<{ checkoutUrl: string | null }>("/v1/merchant/application/checkout", {
      token: viewer.token,
      method: "POST",
    });
    url = result.checkoutUrl;
  } catch (error) {
    // Nothing to pay any more (paid, or decided): the page shows where it stands.
    if (error instanceof ServiceError && (error.code === "not_allowed" || error.code === "not_found")) {
      redirect("/restaurant");
    }
    return { error: refusal(error) };
  }
  // Only ever on to Stripe's own checkout page.
  if (url && !url.startsWith("https://checkout.stripe.com/")) return { error: refusal(null) };
  redirect(url ?? "/restaurant");
}
