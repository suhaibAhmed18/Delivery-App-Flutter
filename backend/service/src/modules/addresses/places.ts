import type { GeoPoint } from '../browse/home.js';
import type { PostalAddress } from '../browse/menu.js';

/** One autocomplete suggestion. */
export interface PlaceSuggestion {
  readonly placeId: string;
  /** The street address, e.g. "100 Congress Ave". */
  readonly primaryText: string;
  /** The rest, e.g. "Austin, TX 78701". */
  readonly secondaryText: string;
}

/** A street address and its point, as the geocoder found it. */
export interface Place {
  readonly placeId: string;
  readonly address: PostalAddress;
  readonly location: GeoPoint;
}

export type PlaceLookup =
  | { readonly ok: true; readonly place: Place }
  /** No such place, or one that is not a US street address. */
  | { readonly ok: false; readonly reason: 'not_found' | 'not_street_address' };

/**
 * Turns typed text into US street addresses with points. The app never
 * sends an address or a point to save: it sends a place id, and the service
 * looks the place up itself.
 */
export interface PlacesProvider {
  /** Up to five suggestions, best first. */
  autocomplete(
    input: string,
    sessionToken: string,
    near: GeoPoint | null,
  ): Promise<PlaceSuggestion[]>;
  details(placeId: string, sessionToken: string | null): Promise<PlaceLookup>;
}

export const PLACES_PROVIDER = Symbol('PlacesProvider');

/** The geocoder could not be reached or answered with an error. */
export class PlacesUnavailableError extends Error {
  constructor(reason: string) {
    super(`Places lookup failed: ${reason}`);
    this.name = 'PlacesUnavailableError';
  }
}

const EARTH_RADIUS_M = 6_371_008.8;

/** Great-circle distance in metres. Close enough at street scale. */
export function distanceM(a: GeoPoint, b: GeoPoint): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

const DIRECTIONALS = new Set(['N', 'S', 'E', 'W', 'NE', 'NW', 'SE', 'SW']);

/**
 * "600 CONGRESS AVE" to "600 Congress Ave". Compass directions stay in
 * capitals and numbers keep a lower-case suffix ("1ST" to "1st").
 */
export function titleCase(text: string): string {
  return text
    .toLowerCase()
    .split(' ')
    .filter((word) => word.length > 0)
    .map((word) => {
      if (DIRECTIONALS.has(word.toUpperCase())) return word.toUpperCase();
      if (/^\d/.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

/** Fetch with a deadline, so a slow geocoder cannot hold a request. */
export async function fetchJson(
  fetcher: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<{ status: number; body: unknown }> {
  let response: Response;
  try {
    response = await fetcher(url, {
      ...init,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw new PlacesUnavailableError(
      error instanceof Error ? error.name : 'network error',
    );
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  return { status: response.status, body };
}
