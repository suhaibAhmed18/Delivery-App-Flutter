import type { GeoPoint } from '../browse/home.js';
import {
  fetchJson,
  type Place,
  type PlaceLookup,
  type PlacesProvider,
  PlacesUnavailableError,
  type PlaceSuggestion,
  titleCase,
} from './places.js';

const ENDPOINT =
  'https://geocoding.geo.census.gov/geocoder/locations/onelineaddress';
const PREFIX = 'census:';
const TIMEOUT_MS = 8_000;

interface CensusMatch {
  readonly matchedAddress: string;
  readonly coordinates: { readonly x: number; readonly y: number };
}

/**
 * US street addresses from the US Census Bureau's geocoder, for when no
 * Google Maps key is set. It is free, needs no key or account, covers every
 * US state from the Census address ranges, and its data is public domain.
 * It is not an autocomplete: it matches a complete address ("600 Congress
 * Ave, Austin TX"), so suggestions appear once a house number, a street and
 * a city or ZIP code are typed. Points are interpolated along the block,
 * which is accurate enough for delivery.
 *
 * A place id is the matched address itself ("census:" plus base64url). The
 * details call geocodes it again on the server, so a point never comes from
 * the app.
 */
export class CensusGeocoder implements PlacesProvider {
  constructor(private readonly fetcher: typeof fetch = fetch) {}

  async autocomplete(input: string): Promise<PlaceSuggestion[]> {
    // A house number and a street at least; anything less never matches.
    if (!/\d/.test(input) || !/[A-Za-z]{2}/.test(input)) return [];
    const matches = await this.geocode(input);
    const seen = new Set<string>();
    const suggestions: PlaceSuggestion[] = [];
    for (const match of matches) {
      const parts = splitMatched(match.matchedAddress);
      if (!parts || seen.has(match.matchedAddress)) continue;
      seen.add(match.matchedAddress);
      suggestions.push({
        placeId: censusPlaceId(match.matchedAddress),
        primaryText: titleCase(parts.street),
        secondaryText: `${titleCase(parts.city)}, ${parts.region} ${parts.postalCode}`,
      });
      if (suggestions.length === 5) break;
    }
    return suggestions;
  }

  async details(placeId: string): Promise<PlaceLookup> {
    const matched = matchedAddressOf(placeId);
    if (!matched) return { ok: false, reason: 'not_found' };
    const match = (await this.geocode(matched)).find(
      (m) => m.matchedAddress === matched,
    );
    if (!match) return { ok: false, reason: 'not_found' };
    const place = placeOf(placeId, match);
    return place
      ? { ok: true, place }
      : { ok: false, reason: 'not_street_address' };
  }

  private async geocode(address: string): Promise<CensusMatch[]> {
    const url = new URL(ENDPOINT);
    url.searchParams.set('address', address);
    url.searchParams.set('benchmark', 'Public_AR_Current');
    url.searchParams.set('format', 'json');
    const { status, body } = await fetchJson(
      this.fetcher,
      url.toString(),
      { headers: { accept: 'application/json' } },
      TIMEOUT_MS,
    );
    if (status !== 200) throw new PlacesUnavailableError(`status ${status}`);
    return censusMatches(body);
  }
}

/** The matches in a Census response, keeping only well-formed ones. */
export function censusMatches(body: unknown): CensusMatch[] {
  const matches = (body as { result?: { addressMatches?: unknown } } | null)
    ?.result?.addressMatches;
  if (!Array.isArray(matches)) {
    throw new PlacesUnavailableError('unexpected response');
  }
  return matches.filter((m: unknown): m is CensusMatch => {
    const match = m as Partial<CensusMatch> | null;
    return (
      typeof match?.matchedAddress === 'string' &&
      typeof match.coordinates?.x === 'number' &&
      typeof match.coordinates.y === 'number' &&
      Number.isFinite(match.coordinates.x) &&
      Number.isFinite(match.coordinates.y)
    );
  });
}

/** "600 CONGRESS AVE, AUSTIN, TX, 78701" in its four parts. */
export function splitMatched(
  matched: string,
): { street: string; city: string; region: string; postalCode: string } | null {
  const parts = matched.split(', ');
  if (parts.length !== 4) return null;
  const [street, city, region, postalCode] = parts as [
    string,
    string,
    string,
    string,
  ];
  if (
    !/^\d/.test(street) ||
    street.length > 200 ||
    city.length === 0 ||
    city.length > 100 ||
    !/^[A-Z]{2}$/.test(region) ||
    !/^\d{5}(-\d{4})?$/.test(postalCode)
  ) {
    return null;
  }
  return { street, city, region, postalCode };
}

export function censusPlaceId(matched: string): string {
  return PREFIX + Buffer.from(matched, 'utf8').toString('base64url');
}

function matchedAddressOf(placeId: string): string | null {
  if (!placeId.startsWith(PREFIX)) return null;
  const encoded = placeId.slice(PREFIX.length);
  if (!/^[A-Za-z0-9_-]{1,290}$/.test(encoded)) return null;
  const matched = Buffer.from(encoded, 'base64url').toString('utf8');
  return splitMatched(matched) ? matched : null;
}

function placeOf(placeId: string, match: CensusMatch): Place | null {
  const parts = splitMatched(match.matchedAddress);
  const location: GeoPoint = {
    lat: match.coordinates.y,
    lng: match.coordinates.x,
  };
  if (!parts || Math.abs(location.lat) > 90 || Math.abs(location.lng) > 180) {
    return null;
  }
  return {
    placeId,
    address: {
      line1: titleCase(parts.street),
      line2: null,
      city: titleCase(parts.city),
      region: parts.region,
      postalCode: parts.postalCode,
    },
    location,
  };
}
