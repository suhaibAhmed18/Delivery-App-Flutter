/** Where a restaurant's application stands. */
export const APPLICATION_STATES = [
  'awaiting_payment',
  'in_review',
  'approved',
  'declined',
] as const;
export type ApplicationState = (typeof APPLICATION_STATES)[number];

/** Cuisines a restaurant can list under; the apps filter by these. */
export const CUISINES = [
  'American',
  'BBQ',
  'Bakery & Cafe',
  'Breakfast',
  'Burgers',
  'Caribbean',
  'Chicken',
  'Chinese',
  'Desserts',
  'Halal',
  'Healthy',
  'Indian',
  'Italian',
  'Japanese',
  'Korean',
  'Mediterranean',
  'Mexican',
  'Middle Eastern',
  'Pizza',
  'Sandwiches',
  'Seafood',
  'Soul Food',
  'Thai',
  'Vegan',
  'Vietnamese',
  'Wings',
  'Other',
] as const;

/** The 50 states and DC, by postal code. */
export const US_STATES = [
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL', 'GA', 'HI', 'ID',
  'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD', 'MA', 'MI', 'MN', 'MS', 'MO',
  'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA',
  'RI', 'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY',
] as const; // prettier-ignore

/** US time zones a restaurant can keep its hours in. */
export const US_TIME_ZONES = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Phoenix',
  'America/Los_Angeles',
  'America/Anchorage',
  'Pacific/Honolulu',
] as const;

export interface ApplicationInput {
  readonly restaurantName: string;
  readonly legalName: string;
  readonly contactName: string;
  /** E.164: +1 and ten digits. */
  readonly phone: string;
  readonly cuisine: (typeof CUISINES)[number];
  readonly addressLine1: string;
  readonly addressLine2: string | null;
  readonly city: string;
  readonly state: (typeof US_STATES)[number];
  readonly postalCode: string;
  readonly timeZone: (typeof US_TIME_ZONES)[number];
}

// Letters of any script, digits, spaces and the punctuation names and
// addresses use, including the curly quotes and dashes phones type. No
// control characters, angle brackets or braces.
const TEXT = /^[\p{L}\p{M}\p{N} .,'‘’"“”&()\-–—/#:;+!?@]+$/u;

/** Trims, folds runs of spaces, and checks length and characters. */
function text(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (clean.length < 1 || clean.length > max || !TEXT.test(clean)) return null;
  return clean;
}

function oneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
): T | null {
  return typeof value === 'string' &&
    (allowed as readonly string[]).includes(value)
    ? (value as T)
    : null;
}

/**
 * A US phone number as E.164, or null. Takes the usual ways of writing one:
 * (312) 555-0142, 312-555-0142, +1 312 555 0142. Area codes and exchanges
 * never start with 0 or 1 (the North American Numbering Plan).
 */
export function usPhone(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 30) return null;
  if (!/^[0-9+()\-. ]+$/.test(value)) return null;
  let digits = value.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1);
  if (!/^[2-9][0-9]{2}[2-9][0-9]{6}$/.test(digits)) return null;
  return `+1${digits}`;
}

/** Field names in the order a form shows them, for errors. */
export type ApplicationField = keyof ApplicationInput;

/**
 * Checks an application. Returns the clean input, or the fields that are
 * wrong. Everything is validated here, never trusted from the website.
 */
export function parseApplication(
  body: unknown,
):
  | { ok: true; input: ApplicationInput }
  | { ok: false; fields: ApplicationField[] } {
  const b = (typeof body === 'object' && body !== null ? body : {}) as Record<
    string,
    unknown
  >;
  const line2Raw = b.addressLine2;
  const line2Empty =
    line2Raw === undefined ||
    line2Raw === null ||
    (typeof line2Raw === 'string' && line2Raw.trim() === '');
  const postal =
    typeof b.postalCode === 'string' &&
    /^[0-9]{5}(-[0-9]{4})?$/.test(b.postalCode.trim())
      ? b.postalCode.trim()
      : null;

  const fields: Partial<Record<ApplicationField, unknown>> = {
    restaurantName: text(b.restaurantName, 80),
    legalName: text(b.legalName, 200),
    contactName: text(b.contactName, 120),
    phone: usPhone(b.phone),
    cuisine: oneOf(b.cuisine, CUISINES),
    addressLine1: text(b.addressLine1, 200),
    addressLine2: line2Empty ? null : text(line2Raw, 100),
    city: text(b.city, 100),
    state: oneOf(b.state, US_STATES),
    postalCode: postal,
    timeZone: oneOf(b.timeZone, US_TIME_ZONES),
  };
  const wrong = (Object.keys(fields) as ApplicationField[]).filter(
    (k) => fields[k] === null && !(k === 'addressLine2' && line2Empty),
  );
  if (wrong.length) return { ok: false, fields: wrong };
  return { ok: true, input: fields as unknown as ApplicationInput };
}

/** A decline reason the restaurant will read: plain text, 5 to 500 characters. */
export function declineReason(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const clean = value
    .normalize('NFC')
    .trim()
    .replace(/[ \t]+/g, ' ');
  // Plain text for the restaurant to read; no markup, no control characters.
  if (clean.length < 5 || clean.length > 500) return null;
  if (/[<>{}]/.test(clean) || hasControl(clean)) return null;
  return clean;
}

/** Whether the text holds a control character other than a line break. */
function hasControl(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if ((code < 0x20 && code !== 0x0a && code !== 0x0d) || code === 0x7f) {
      return true;
    }
  }
  return false;
}
