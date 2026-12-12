import { z } from "zod";

import { CUISINES, FIELD_MESSAGES, US_STATES, US_TIME_ZONES, usPhone } from "./onboarding";

// Kept apart from onboarding.ts, which the apply form loads in the browser:
// building a zod schema there probes for eval, which the site's CSP refuses.

const text = (field: string, max: number) =>
  z.string().trim().min(1, FIELD_MESSAGES[field]).max(max, FIELD_MESSAGES[field]);
const oneOf = (field: string, values: readonly string[]) =>
  z.string().refine((v) => values.includes(v), FIELD_MESSAGES[field]);

/**
 * The form's own checks, for quick, specific messages. The service checks
 * everything again and is the one that decides.
 */
export const applicationSchema = z.object({
  restaurantName: text("restaurantName", 80),
  cuisine: oneOf("cuisine", CUISINES),
  legalName: text("legalName", 200),
  contactName: text("contactName", 120),
  phone: z.string().refine((v) => usPhone(v) !== null, FIELD_MESSAGES.phone),
  addressLine1: text("addressLine1", 200),
  addressLine2: z.string().trim().max(100, FIELD_MESSAGES.addressLine2),
  city: text("city", 100),
  state: oneOf("state", US_STATES.map(([code]) => code)),
  postalCode: z.string().trim().regex(/^[0-9]{5}(-[0-9]{4})?$/, FIELD_MESSAGES.postalCode),
  timeZone: oneOf("timeZone", US_TIME_ZONES.map(([zone]) => zone)),
  terms: z.literal("on", { error: FIELD_MESSAGES.terms }),
});
