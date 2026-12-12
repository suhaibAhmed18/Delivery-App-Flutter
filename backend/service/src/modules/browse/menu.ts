import type { GeoPoint, StoreCard } from './home.js';

/** A US street address, as the contract's PostalAddress. */
export interface PostalAddress {
  readonly line1: string;
  readonly line2: string | null;
  readonly city: string;
  readonly region: string;
  readonly postalCode: string;
}

export interface OpeningHours {
  readonly weekday: number;
  readonly opensAt: string;
  readonly closesAt: string;
}

export interface FeeSchedule {
  readonly deliveryFeeCents: number;
  readonly serviceFeeBps: number;
  readonly serviceFeeMinCents: number;
  readonly serviceFeeMaxCents: number;
  readonly smallOrderThresholdCents: number;
  readonly smallOrderFeeCents: number;
}

export interface StoreDetail {
  readonly id: string;
  readonly name: string;
  readonly imageUrl: string | null;
  readonly address: PostalAddress;
  readonly location: GeoPoint;
  readonly timezone: string;
  readonly hours: readonly OpeningHours[];
  readonly isOpen: boolean;
  readonly acceptingOrders: boolean;
  readonly prepMinutes: number;
  readonly fees: FeeSchedule;
}

export interface ModifierOption {
  readonly id: string;
  readonly name: string;
  readonly priceCents: number;
  readonly isAvailable: boolean;
}

export interface ModifierGroup {
  readonly id: string;
  readonly name: string;
  readonly minChoices: number;
  readonly maxChoices: number;
  readonly options: readonly ModifierOption[];
}

export interface MenuItem {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly priceCents: number;
  readonly imageUrl: string | null;
  readonly isAvailable: boolean;
  readonly modifierGroups: readonly ModifierGroup[];
}

export interface MenuCategory {
  readonly id: string | null;
  readonly name: string;
  readonly items: readonly MenuItem[];
}

export interface Menu {
  readonly store: StoreDetail;
  readonly categories: readonly MenuCategory[];
}

export interface SearchItem {
  readonly storeId: string;
  readonly storeName: string;
  readonly itemId: string;
  readonly name: string;
  readonly priceCents: number;
  readonly imageUrl: string | null;
}

export interface SearchResult {
  readonly stores: readonly StoreCard[];
  readonly items: readonly SearchItem[];
}

/** Menus and search, read from the catalogue. */
export interface MenuReader {
  /** The menu of an active store, or null when there is none to show. */
  menu(storeId: string, at: Date): Promise<Menu | null>;
  /** Stores and dishes that deliver to a point, by name. */
  search(query: string, point: GeoPoint, at: Date): Promise<SearchResult>;
}

export const MENU_READER = Symbol('MenuReader');

/** The heading for items that have no category. */
export const UNCATEGORISED = 'More';

/**
 * Plain search text: trimmed, inner spaces collapsed, 2 to 80 characters,
 * and no control characters. Null when it isn't one.
 */
export function searchText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim().replace(/\s+/g, ' ');
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(text)) return null;
  return text.length >= 2 && text.length <= 80 ? text : null;
}

/** A LIKE pattern that matches the text anywhere, with its wildcards escaped. */
export function containsPattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}
