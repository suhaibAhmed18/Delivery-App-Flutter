/** The services on the home screen, in the order the apps show them. */
export const VERTICALS = [
  'restaurants',
  'pickup',
  'shops',
  'grocery',
  'parcel',
  'dine_in',
] as const;
export type Vertical = (typeof VERTICALS)[number];

/** Services that take orders now. The rest arrive in later phases. */
const LIVE_VERTICALS: ReadonlySet<Vertical> = new Set(['restaurants']);

export interface GeoPoint {
  readonly lat: number;
  readonly lng: number;
}

export interface VerticalTile {
  readonly vertical: Vertical;
  readonly status: 'live' | 'coming_soon';
}

export interface EtaRange {
  readonly min: number;
  readonly max: number;
}

export interface StoreCard {
  readonly id: string;
  readonly name: string;
  readonly imageUrl: string | null;
  readonly isOpen: boolean;
  readonly acceptingOrders: boolean;
  readonly distanceM: number;
  readonly deliveryFeeCents: number;
  readonly serviceFeeBps: number;
  readonly eta: EtaRange;
}

export interface Home {
  readonly deliverable: boolean;
  readonly verticals: readonly VerticalTile[];
  readonly stores: readonly StoreCard[];
}

/** Reads what the home screen shows for a point, at a moment. */
export interface HomeReader {
  home(point: GeoPoint, at: Date): Promise<Home>;
}

export const HOME_READER = Symbol('HomeReader');

/**
 * The service tiles for a point. Where no zone delivers, nothing is live
 * there yet.
 */
export function verticalTiles(deliverable: boolean): VerticalTile[] {
  return VERTICALS.map((vertical) => ({
    vertical,
    status:
      deliverable && LIVE_VERTICALS.has(vertical) ? 'live' : 'coming_soon',
  }));
}

// Straight-line distance until road routing (P3): roads run about 1.4 times
// longer, at about 25 km/h in town.
const MINUTES_PER_METRE = 1.4 / (25_000 / 60);
// Collecting the order and handing it over.
const HANDOFF_MINUTES = 5;
const ETA_SPREAD_MINUTES = 10;

/**
 * Minutes until delivery, as a range: kitchen time, the ride, and the
 * hand-offs, rounded to five minutes.
 */
export function etaRange(prepMinutes: number, distanceM: number): EtaRange {
  const ride = Math.ceil(distanceM * MINUTES_PER_METRE);
  const min = Math.round((prepMinutes + ride + HANDOFF_MINUTES) / 5) * 5;
  return { min, max: min + ETA_SPREAD_MINUTES };
}
