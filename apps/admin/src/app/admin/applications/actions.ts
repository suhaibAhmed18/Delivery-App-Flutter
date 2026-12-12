"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { ServiceError, callService } from "@/lib/api";
import { authErrorMessage, type FormState } from "@/lib/auth-forms";
import { requireViewer } from "@/lib/session";

const merchantId = z.uuid();

/** Copy for the service's refusals of a review action. */
function refusal(error: unknown): string {
  if (error instanceof ServiceError) {
    switch (error.code) {
      case "not_allowed":
        return "This application has changed since the page loaded. Its current state is shown.";
      case "not_found":
        return "This application no longer exists.";
      case "mfa_required":
        return "Sign in with your authenticator app to review applications.";
      case "forbidden":
        return "Your account can't review applications.";
      case "payment_unavailable":
        return "Stripe didn't answer. The refund is still owed; try again in a few minutes.";
      case "rate_limited":
        return authErrorMessage("too_many_attempts");
      case "unavailable":
        return authErrorMessage("network");
    }
  }
  return authErrorMessage(undefined);
}

async function review(path: string, form: FormData, body?: unknown): Promise<FormState> {
  const viewer = await requireViewer("/admin/applications");
  const id = merchantId.safeParse(form.get("merchantId"));
  if (!id.success) return { error: refusal(null) };
  try {
    await callService(`/v1/admin/applications/${id.data}/${path}`, { token: viewer.token, method: "POST", body });
  } catch (error) {
    if (error instanceof ServiceError && error.code === "not_allowed") refresh();
    return { error: refusal(error) };
  }
  refresh();
  return {};
}

/** Approves an application that has paid: the restaurant gets its panel. */
export async function approveApplication(_: FormState, form: FormData): Promise<FormState> {
  return review("approve", form);
}

/** What the restaurant reads on its page; the service checks it again. */
const reasonField = z
  .string()
  .trim()
  .min(5, "Tell the restaurant why, in at least 5 characters.")
  .max(500, "Keep the reason to 500 characters.")
  .refine((v) => !/[<>{}]/.test(v), "Leave out the characters < > { }.");

/** Declines an application; a paid fee is refunded in full. */
export async function declineApplication(_: FormState, form: FormData): Promise<FormState> {
  const reason = reasonField.safeParse(String(form.get("reason") ?? ""));
  if (!reason.success) {
    return { fields: { reason: reason.error.issues[0]?.message }, values: { reason: String(form.get("reason") ?? "") } };
  }
  const result = await review("decline", form, { reason: reason.data });
  return result.error ? { ...result, values: { reason: reason.data } } : result;
}

/** Tries a declined application's refund again. */
export async function retryRefund(_: FormState, form: FormData): Promise<FormState> {
  return review("refund", form);
}
