import type { GeoPoint } from '../browse/home.js';
import {
  fetchJson,
  type PlaceLookup,
  type PlacesProvider,
  PlacesUnavailableError,
  type PlaceSuggestion,
} from './places.js';

const BASE = 'https://places.googleapis.com/v1';
const TIMEOUT_MS = 5_000;
// Suggestions near the device: 50 km covers a metro area.
const BIAS_RADIUS_M = 50_000;

interface Component {
  readonly longText?: string;
  readonly shortText?: string;
  readonly types?: readonly string[];
}

/**
 * Google Places (New), proxied so the key stays on the server. One session
 * token groups the keystrokes and the details call that ends them, which
 * Google bills as one session.
 */
export class GooglePlaces implements PlacesProvider {
  constructor(
    private readonly apiKey: string,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  async autocomplete(
    input: string,
    sessionToken: string,
    near: GeoPoint | null,
  ): Promise<PlaceSuggestion[]> {
    const { status, body } = await fetchJson(
      this.fetcher,
      `${BASE}/places:autocomplete`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-api-key': this.apiKey,
          'x-goog-fieldmask':
            'suggestions.placePrediction.placeId,suggestions.placePrediction.structuredFormat',
        },
        body: JSON.stringify({
          input,
          sessionToken,
          includedRegionCodes: ['us'],
          includedPrimaryTypes: ['street_address', 'premise', 'subpremise'],
          languageCode: 'en',
          ...(near && {
            locationBias: {
              circle: {
                center: { latitude: near.lat, longitude: near.lng },
                radius: BIAS_RADIUS_M,
              },
            },
          }),
        }),
      },
      TIMEOUT_MS,
    );
    if (status !== 200) throw new PlacesUnavailableError(`status ${status}`);
    return googleSuggestions(body);
  }

  async details(
    placeId: string,
    sessionToken: string | null,
  ): Promise<PlaceLookup> {
    if (!/^[A-Za-z0-9_-]{1,300}$/.test(placeId)) {
      return { ok: false, reason: 'not_found' };
    }
    const url = new URL(`${BASE}/places/${placeId}`);
    if (sessionToken) url.searchParams.set('sessionToken', sessionToken);
    const { status, body } = await fetchJson(
      this.fetcher,
      url.toString(),
      {
        headers: {
          'x-goog-api-key': this.apiKey,
          'x-goog-fieldmask': 'id,addressComponents,location',
        },
      },
      TIMEOUT_MS,
    );
    // An unknown or malformed id.
    if (status === 404 || status === 400) {
      return { ok: false, reason: 'not_found' };
    }
    if (status !== 200) throw new PlacesUnavailableError(`status ${status}`);
    return googlePlace(placeId, body);
  }
}

export function googleSuggestions(body: unknown): PlaceSuggestion[] {
  const suggestions = (body as { suggestions?: unknown } | null)?.suggestions;
  if (!Array.isArray(suggestions)) return [];
  const out: PlaceSuggestion[] = [];
  for (const s of suggestions) {
    const prediction = (
      s as {
        placePrediction?: {
          placeId?: unknown;
          structuredFormat?: {
            mainText?: { text?: unknown };
            secondaryText?: { text?: unknown };
          };
        };
      } | null
    )?.placePrediction;
    const placeId = prediction?.placeId;
    const main = prediction?.structuredFormat?.mainText?.text;
    const secondary = prediction?.structuredFormat?.secondaryText?.text;
    if (typeof placeId === 'string' && typeof main === 'string') {
      out.push({
        placeId,
        primaryText: main,
        secondaryText: typeof secondary === 'string' ? secondary : '',
      });
    }
    if (out.length === 5) break;
  }
  return out;
}

/** A US street address from Place Details, or why it isn't one. */
export function googlePlace(placeId: string, body: unknown): PlaceLookup {
  const place = body as {
    addressComponents?: unknown;
    location?: { latitude?: unknown; longitude?: unknown };
  } | null;
  const components = Array.isArray(place?.addressComponents)
    ? (place.addressComponents as Component[])
    : [];
  const find = (type: string) =>
    components.find((c) => c.types?.includes(type));

  const country = find('country')?.shortText;
  const number = find('street_number')?.longText;
  const route = find('route')?.shortText ?? find('route')?.longText;
  const city = (find('locality') ?? find('sublocality') ?? find('postal_town'))
    ?.longText;
  const region = find('administrative_area_level_1')?.shortText;
  const zip = find('postal_code')?.longText;
  const lat = place?.location?.latitude;
  const lng = place?.location?.longitude;

  if (
    country !== 'US' ||
    !number ||
    !route ||
    !city ||
    !region ||
    !/^[A-Z]{2}$/.test(region) ||
    !zip ||
    !/^\d{5}$/.test(zip) ||
    typeof lat !== 'number' ||
    typeof lng !== 'number'
  ) {
    return { ok: false, reason: 'not_street_address' };
  }
  const line1 = `${number} ${route}`;
  if (line1.length > 200 || city.length > 100) {
    return { ok: false, reason: 'not_street_address' };
  }
  return {
    ok: true,
    place: {
      placeId,
      address: { line1, line2: null, city, region, postalCode: zip },
      location: { lat, lng },
    },
  };
}
