/**
 * Checks for everything a restaurant sends to change its menu and store.
 * Each parser returns the clean value, or the names of the fields that are
 * wrong. Nothing from the website or the apps is trusted.
 */

/** Per store, so one menu cannot grow without bound. */
export const LIMITS = {
  categories: 50,
  items: 500,
  modifierGroups: 100,
  optionsPerGroup: 30,
  groupsPerItem: 10,
} as const;

export const MAX_ITEM_PRICE_CENTS = 100_000;
export const MAX_OPTION_PRICE_CENTS = 10_000;
export const PREP_MINUTES = { min: 5, max: 120 } as const;
export const PHOTO_BUCKET = 'store-photos';

export type Parsed<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly fields: readonly string[] };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// Letters and digits of any script, spaces, symbols such as emoji and the
// degree sign, and the punctuation menus use. No control characters, angle
// brackets, braces, brackets, backslashes or backticks.
const MENU_TEXT =
  /^[\p{L}\p{M}\p{N}\p{Zs}\p{So} .,'‘’"“”&()\-–—/#:;+!?@%*$]+$/u;

function record(body: unknown): Record<string, unknown> | null {
  return typeof body === 'object' && body !== null && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : null;
}

/** Field names the body has that the request does not take. */
function unknownKeys(
  body: Record<string, unknown>,
  allowed: readonly string[],
): string[] {
  return Object.keys(body).filter((k) => !allowed.includes(k));
}

/** A name: trimmed, single-spaced, 1 to `max` characters. */
export function menuName(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (clean.length < 1 || clean.length > max || !MENU_TEXT.test(clean)) {
    return null;
  }
  return clean;
}

/**
 * A description: plain text with line breaks kept (at most one blank line
 * in a row), up to 1,000 characters. Empty means none.
 */
export function menuDescription(
  value: unknown,
): { ok: true; value: string | null } | { ok: false } {
  if (value === null || value === undefined) return { ok: true, value: null };
  if (typeof value !== 'string') return { ok: false };
  const clean = value
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim().replace(/\s+/g, ' '))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (clean === '') return { ok: true, value: null };
  if (clean.length > 1000) return { ok: false };
  if (!clean.split('\n').every((line) => line === '' || MENU_TEXT.test(line))) {
    return { ok: false };
  }
  return { ok: true, value: clean };
}

/** Whole cents from 0 to `max`. Fractions, strings and negatives are refused. */
export function cents(value: unknown, max: number): number | null {
  return typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= max
    ? value
    : null;
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

/** A list of distinct ids, at most `max` of them. */
export function idList(value: unknown, max: number): string[] | null {
  if (!Array.isArray(value) || value.length > max) return null;
  if (!value.every(isUuid)) return null;
  return new Set(value).size === value.length ? [...value] : null;
}

/**
 * Where the store's photos are served from: the public URL of the
 * store-photos bucket, always https. Supabase serves the same path over
 * plain http on a local stack (http://127.0.0.1:54321); the database accepts
 * only https photo URLs, so local photos are recorded in their production
 * shape too, and only a local website shows them over http.
 */
export function photoBaseUrl(supabaseUrl: URL): string {
  return `https://${supabaseUrl.host}/storage/v1/object/public/${PHOTO_BUCKET}`;
}

/**
 * A photo URL in this store's own folder of the bucket, with the name the
 * upload policy allows: <storeId>/<uuid>.<jpg|png|webp>. Null removes the
 * photo; undefined means the value is not acceptable.
 */
export function photoUrl(
  value: unknown,
  storeId: string,
  base: string,
): string | null | undefined {
  if (value === null) return null;
  if (typeof value !== 'string' || value.length > 500) return undefined;
  const prefix = `${base}/${storeId}/`;
  if (!value.startsWith(prefix)) return undefined;
  const name = value.slice(prefix.length);
  const dot = name.lastIndexOf('.');
  if (
    !UUID.test(name.slice(0, dot)) ||
    !/^(jpg|png|webp)$/.test(name.slice(dot + 1))
  ) {
    return undefined;
  }
  return value;
}

export interface ItemInput {
  readonly name: string;
  readonly description: string | null;
  readonly priceCents: number;
  readonly categoryId: string | null;
  readonly imageUrl: string | null;
  readonly isAvailable: boolean;
  readonly modifierGroupIds: readonly string[];
}

/** A change to an item: only the fields sent. */
export type ItemChange = Partial<ItemInput>;

const ITEM_FIELDS = [
  'name',
  'description',
  'priceCents',
  'categoryId',
  'imageUrl',
  'isAvailable',
  'modifierGroupIds',
] as const;

/** Checks the fields of an item that are present. */
function itemFields(
  body: Record<string, unknown>,
  storeId: string,
  photoBase: string,
): { change: Record<string, unknown>; wrong: string[] } {
  const change: Record<string, unknown> = {};
  const wrong = unknownKeys(body, ITEM_FIELDS);
  const has = (k: string) => Object.hasOwn(body, k);

  if (has('name')) {
    const name = menuName(body.name, 120);
    if (name === null) wrong.push('name');
    else change.name = name;
  }
  if (has('description')) {
    const description = menuDescription(body.description);
    if (!description.ok) wrong.push('description');
    else change.description = description.value;
  }
  if (has('priceCents')) {
    const price = cents(body.priceCents, MAX_ITEM_PRICE_CENTS);
    if (price === null) wrong.push('priceCents');
    else change.priceCents = price;
  }
  if (has('categoryId')) {
    if (body.categoryId === null || isUuid(body.categoryId)) {
      change.categoryId = body.categoryId;
    } else wrong.push('categoryId');
  }
  if (has('imageUrl')) {
    const url = photoUrl(body.imageUrl, storeId, photoBase);
    if (url === undefined) wrong.push('imageUrl');
    else change.imageUrl = url;
  }
  if (has('isAvailable')) {
    if (typeof body.isAvailable === 'boolean') {
      change.isAvailable = body.isAvailable;
    } else wrong.push('isAvailable');
  }
  if (has('modifierGroupIds')) {
    const ids = idList(body.modifierGroupIds, LIMITS.groupsPerItem);
    if (ids === null) wrong.push('modifierGroupIds');
    else change.modifierGroupIds = ids;
  }
  return { change, wrong };
}

/** A new item: a name and a price are needed; the rest have defaults. */
export function parseNewItem(
  body: unknown,
  storeId: string,
  photoBase: string,
): Parsed<ItemInput> {
  const b = record(body);
  if (!b) return { ok: false, fields: ['name', 'priceCents'] };
  const { change, wrong } = itemFields(b, storeId, photoBase);
  if (!Object.hasOwn(b, 'name')) wrong.push('name');
  if (!Object.hasOwn(b, 'priceCents')) wrong.push('priceCents');
  if (wrong.length) return { ok: false, fields: wrong };
  return {
    ok: true,
    value: {
      name: change.name as string,
      priceCents: change.priceCents as number,
      description: (change.description as string | null | undefined) ?? null,
      categoryId: (change.categoryId as string | null | undefined) ?? null,
      imageUrl: (change.imageUrl as string | null | undefined) ?? null,
      isAvailable: (change.isAvailable as boolean | undefined) ?? true,
      modifierGroupIds: (change.modifierGroupIds as string[] | undefined) ?? [],
    },
  };
}

/** A change to an item: at least one field. */
export function parseItemChange(
  body: unknown,
  storeId: string,
  photoBase: string,
): Parsed<ItemChange> {
  const b = record(body);
  if (!b || Object.keys(b).length === 0) return { ok: false, fields: [] };
  const { change, wrong } = itemFields(b, storeId, photoBase);
  if (wrong.length) return { ok: false, fields: wrong };
  return { ok: true, value: change as ItemChange };
}

/** A category's name. */
export function parseCategory(body: unknown): Parsed<{ name: string }> {
  const b = record(body);
  if (!b) return { ok: false, fields: ['name'] };
  const wrong = unknownKeys(b, ['name']);
  const name = menuName(b.name, 80);
  if (name === null) wrong.push('name');
  if (wrong.length) return { ok: false, fields: wrong };
  return { ok: true, value: { name: name! } };
}

export interface OptionInput {
  /** An existing option of the group, to keep its id. */
  readonly id: string | null;
  readonly name: string;
  readonly priceCents: number;
  readonly isAvailable: boolean;
}

export interface GroupInput {
  readonly name: string;
  readonly minChoices: number;
  readonly maxChoices: number;
  readonly options: readonly OptionInput[];
}

function option(value: unknown): OptionInput | null {
  const o = record(value);
  if (!o) return null;
  if (unknownKeys(o, ['id', 'name', 'priceCents', 'isAvailable']).length) {
    return null;
  }
  const id = o.id === undefined ? null : isUuid(o.id) ? o.id : undefined;
  const name = menuName(o.name, 80);
  const price = cents(o.priceCents, MAX_OPTION_PRICE_CENTS);
  const available =
    o.isAvailable === undefined
      ? true
      : typeof o.isAvailable === 'boolean'
        ? o.isAvailable
        : null;
  if (
    id === undefined ||
    name === null ||
    price === null ||
    available === null
  ) {
    return null;
  }
  return { id, name, priceCents: price, isAvailable: available };
}

/**
 * A group of options, such as "Size" (choose 1) or "Extras" (up to 3).
 * Neither bound may exceed the number of options, or the item could never
 * be ordered as set up.
 */
export function parseGroup(body: unknown): Parsed<GroupInput> {
  const b = record(body);
  if (!b)
    return {
      ok: false,
      fields: ['name', 'minChoices', 'maxChoices', 'options'],
    };
  const wrong = unknownKeys(b, ['name', 'minChoices', 'maxChoices', 'options']);
  const name = menuName(b.name, 80);
  if (name === null) wrong.push('name');

  const options = Array.isArray(b.options)
    ? (b.options as unknown[]).map(option)
    : null;
  const optionsOk =
    options !== null &&
    options.length >= 1 &&
    options.length <= LIMITS.optionsPerGroup &&
    options.every((o) => o !== null) &&
    // An option can be kept only once.
    new Set(options.map((o) => o.id).filter(Boolean)).size ===
      options.filter((o) => o.id).length;
  if (!optionsOk) wrong.push('options');
  const count = optionsOk ? options.length : LIMITS.optionsPerGroup;

  const min =
    typeof b.minChoices === 'number' && Number.isInteger(b.minChoices)
      ? b.minChoices
      : null;
  const max =
    typeof b.maxChoices === 'number' && Number.isInteger(b.maxChoices)
      ? b.maxChoices
      : null;
  if (min === null || min < 0 || min > 20 || min > count) {
    wrong.push('minChoices');
  }
  if (
    max === null ||
    max < 1 ||
    max > 20 ||
    max > count ||
    (min !== null && max < min)
  ) {
    wrong.push('maxChoices');
  }
  if (wrong.length) return { ok: false, fields: wrong };
  return {
    ok: true,
    value: {
      name: name!,
      minChoices: min!,
      maxChoices: max!,
      options: options as OptionInput[],
    },
  };
}

export interface StoreChange {
  readonly acceptingOrders?: boolean;
  readonly prepMinutes?: number;
  readonly imageUrl?: string | null;
}

/** A change to the store's settings: at least one field. */
export function parseStoreChange(
  body: unknown,
  storeId: string,
  photoBase: string,
): Parsed<StoreChange> {
  const b = record(body);
  if (!b || Object.keys(b).length === 0) return { ok: false, fields: [] };
  const wrong = unknownKeys(b, ['acceptingOrders', 'prepMinutes', 'imageUrl']);
  const change: Record<string, unknown> = {};
  if (Object.hasOwn(b, 'acceptingOrders')) {
    if (typeof b.acceptingOrders === 'boolean') {
      change.acceptingOrders = b.acceptingOrders;
    } else wrong.push('acceptingOrders');
  }
  if (Object.hasOwn(b, 'prepMinutes')) {
    const m = b.prepMinutes;
    if (
      typeof m === 'number' &&
      Number.isInteger(m) &&
      m >= PREP_MINUTES.min &&
      m <= PREP_MINUTES.max
    ) {
      change.prepMinutes = m;
    } else wrong.push('prepMinutes');
  }
  if (Object.hasOwn(b, 'imageUrl')) {
    const url = photoUrl(b.imageUrl, storeId, photoBase);
    if (url === undefined) wrong.push('imageUrl');
    else change.imageUrl = url;
  }
  if (wrong.length) return { ok: false, fields: wrong };
  return { ok: true, value: change as StoreChange };
}
