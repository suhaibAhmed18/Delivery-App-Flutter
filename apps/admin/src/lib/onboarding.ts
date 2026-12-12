/** Where a restaurant's application stands (the service's ApplicationState). */
export type ApplicationState = "awaiting_payment" | "in_review" | "approved" | "declined";

/** A restaurant application as the service sends it. */
export interface Application {
  merchantId: string;
  storeId: string;
  state: ApplicationState;
  restaurantName: string;
  legalName: string;
  contactName: string;
  /** E.164, e.g. +15125550142. */
  phone: string;
  cuisine: string;
  address: { line1: string; line2: string | null; city: string; state: string; postalCode: string };
  timeZone: string;
  feeCents: number | null;
  paidAt: string | null;
  decidedAt: string | null;
  declineReason: string | null;
  refundStatus: "pending" | "succeeded" | "failed" | null;
  createdAt: string;
}

/** The same lists as the API contract (Cuisine, UsState, UsTimeZone). */
export const CUISINES = [
  "American", "BBQ", "Bakery & Cafe", "Breakfast", "Burgers", "Caribbean", "Chicken", "Chinese",
  "Desserts", "Halal", "Healthy", "Indian", "Italian", "Japanese", "Korean", "Mediterranean",
  "Mexican", "Middle Eastern", "Pizza", "Sandwiches", "Seafood", "Soul Food", "Thai", "Vegan",
  "Vietnamese", "Wings", "Other",
] as const;

export const US_STATES = [
  ["AL", "Alabama"], ["AK", "Alaska"], ["AZ", "Arizona"], ["AR", "Arkansas"], ["CA", "California"],
  ["CO", "Colorado"], ["CT", "Connecticut"], ["DE", "Delaware"], ["DC", "District of Columbia"],
  ["FL", "Florida"], ["GA", "Georgia"], ["HI", "Hawaii"], ["ID", "Idaho"], ["IL", "Illinois"],
  ["IN", "Indiana"], ["IA", "Iowa"], ["KS", "Kansas"], ["KY", "Kentucky"], ["LA", "Louisiana"],
  ["ME", "Maine"], ["MD", "Maryland"], ["MA", "Massachusetts"], ["MI", "Michigan"], ["MN", "Minnesota"],
  ["MS", "Mississippi"], ["MO", "Missouri"], ["MT", "Montana"], ["NE", "Nebraska"], ["NV", "Nevada"],
  ["NH", "New Hampshire"], ["NJ", "New Jersey"], ["NM", "New Mexico"], ["NY", "New York"],
  ["NC", "North Carolina"], ["ND", "North Dakota"], ["OH", "Ohio"], ["OK", "Oklahoma"], ["OR", "Oregon"],
  ["PA", "Pennsylvania"], ["RI", "Rhode Island"], ["SC", "South Carolina"], ["SD", "South Dakota"],
  ["TN", "Tennessee"], ["TX", "Texas"], ["UT", "Utah"], ["VT", "Vermont"], ["VA", "Virginia"],
  ["WA", "Washington"], ["WV", "West Virginia"], ["WI", "Wisconsin"], ["WY", "Wyoming"],
] as const;

export const US_TIME_ZONES = [
  ["America/New_York", "Eastern"],
  ["America/Chicago", "Central"],
  ["America/Denver", "Mountain"],
  ["America/Phoenix", "Mountain, no daylight saving (Arizona)"],
  ["America/Los_Angeles", "Pacific"],
  ["America/Anchorage", "Alaska"],
  ["Pacific/Honolulu", "Hawaii"],
] as const;

/** What each field says when it is wrong, here or at the service. */
export const FIELD_MESSAGES: Record<string, string> = {
  restaurantName: "Enter your restaurant's name, using letters, numbers and common punctuation.",
  legalName: "Enter the business's legal name, using letters, numbers and common punctuation.",
  contactName: "Enter the name of the person we should contact.",
  phone: "Enter a US phone number, like (512) 555-0142.",
  cuisine: "Choose the cuisine that fits best.",
  addressLine1: "Enter the street address.",
  addressLine2: "Keep the apartment or suite to 100 characters, using letters and numbers.",
  city: "Enter the city.",
  state: "Choose a state.",
  postalCode: "Enter a 5-digit ZIP code, like 78701.",
  timeZone: "Choose your restaurant's time zone.",
  terms: "Agree to the partner terms to continue.",
};

/** A US phone number as E.164, or null. Area codes and exchanges never start with 0 or 1. */
export function usPhone(value: string): string | null {
  if (value.length > 30 || !/^[0-9+()\-. ]+$/.test(value)) return null;
  let digits = value.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("1")) digits = digits.slice(1);
  return /^[2-9][0-9]{2}[2-9][0-9]{6}$/.test(digits) ? `+1${digits}` : null;
}

export function formatUsd(cents: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

/** +15125550142 as (512) 555-0142. */
export function formatPhone(e164: string): string {
  const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : e164;
}

/** A moment in the restaurant's own time zone, e.g. "Dec 11, 2026, 3:04 PM CST". */
export function formatWhen(iso: string, timeZone: string): string {
  // Styles can't be combined with a zone name, so the parts are spelled out.
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
    timeZoneName: "short",
  }).format(new Date(iso));
}

export function stateName(code: string): string {
  return US_STATES.find(([c]) => c === code)?.[1] ?? code;
}
