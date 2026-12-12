import {
  type Place,
  type PlaceLookup,
  type PlacesProvider,
  PlacesUnavailableError,
  type PlaceSuggestion,
} from '../src/modules/addresses/places.js';
import type {
  CardHold,
  CardHolds,
  HoldRequest,
} from '../src/payments/card-holds.js';

/**
 * Stripe PaymentIntents in memory, with Stripe's rules that matter here: a
 * repeated idempotency key returns the same intent, and a cancelled intent
 * holds nothing.
 */
export class FakeCardHolds implements CardHolds {
  readonly holds = new Map<string, CardHold>();
  readonly keys = new Map<string, string>();
  readonly created: HoldRequest[] = [];
  readonly released: string[] = [];
  failCalls = false;

  async createHold(request: HoldRequest): Promise<CardHold> {
    if (this.failCalls) throw new Error('Stripe is unreachable');
    this.created.push(request);
    const known = this.keys.get(request.idempotencyKey);
    if (known) return this.holds.get(known)!;
    const id = `pi_test${this.holds.size + 1}`;
    const hold: CardHold = {
      id,
      status: 'requires_payment_method',
      amountCents: request.amountCents,
      amountCapturableCents: 0,
      currency: 'usd',
      metadata: { ...request.metadata },
      clientSecret: `${id}_secret_test`,
      captureBefore: null,
    };
    this.holds.set(id, hold);
    this.keys.set(request.idempotencyKey, id);
    return hold;
  }

  async getHold(id: string): Promise<CardHold> {
    if (this.failCalls) throw new Error('Stripe is unreachable');
    const hold = this.holds.get(id);
    if (!hold) throw new Error(`No such payment_intent: ${id}`);
    return hold;
  }

  async releaseHold(id: string): Promise<CardHold> {
    if (this.failCalls) throw new Error('Stripe is unreachable');
    const hold = await this.getHold(id);
    const released: CardHold = {
      ...hold,
      status: 'canceled',
      amountCapturableCents: 0,
    };
    this.holds.set(id, released);
    this.released.push(id);
    return released;
  }

  /** The customer completes the PaymentSheet: the card is held. */
  authorize(id: string, change: Partial<CardHold> = {}): CardHold {
    const hold = this.holds.get(id)!;
    const held: CardHold = {
      ...hold,
      status: 'requires_capture',
      amountCapturableCents: hold.amountCents,
      captureBefore: new Date(Date.now() + 7 * 86_400_000),
      ...change,
    };
    this.holds.set(id, held);
    return held;
  }
}

/** Two known addresses, one far away, and one that is only a city. */
export class FakePlaces implements PlacesProvider {
  static readonly CONGRESS: Place = {
    placeId: 'census:congress',
    address: {
      line1: '1100 Congress Ave',
      line2: null,
      city: 'Austin',
      region: 'TX',
      postalCode: '78701',
    },
    location: { lat: 30.2764, lng: -97.7398 },
  };
  static readonly DALLAS: Place = {
    placeId: 'census:dallas',
    address: {
      line1: '500 Main St',
      line2: null,
      city: 'Dallas',
      region: 'TX',
      postalCode: '75202',
    },
    location: { lat: 32.7801, lng: -96.8005 },
  };
  /** Inside the zone, beyond the demo store's 8 km radius. */
  static readonly ROUND_ROCK_EDGE: Place = {
    placeId: 'census:edge',
    address: {
      line1: '9000 N Lamar Blvd',
      line2: null,
      city: 'Austin',
      region: 'TX',
      postalCode: '78753',
    },
    location: { lat: 30.44, lng: -97.84 },
  };

  readonly calls: string[] = [];
  down = false;

  async autocomplete(input: string): Promise<PlaceSuggestion[]> {
    this.calls.push(`autocomplete:${input}`);
    if (this.down) throw new PlacesUnavailableError('down');
    return [FakePlaces.CONGRESS]
      .filter((p) =>
        p.address.line1.toLowerCase().includes(input.toLowerCase()),
      )
      .map((p) => ({
        placeId: p.placeId,
        primaryText: p.address.line1,
        secondaryText: `${p.address.city}, ${p.address.region} ${p.address.postalCode}`,
      }));
  }

  async details(placeId: string): Promise<PlaceLookup> {
    this.calls.push(`details:${placeId}`);
    const place = [
      FakePlaces.CONGRESS,
      FakePlaces.DALLAS,
      FakePlaces.ROUND_ROCK_EDGE,
    ].find((p) => p.placeId === placeId);
    if (place) return { ok: true, place };
    if (placeId === 'census:city')
      return { ok: false, reason: 'not_street_address' };
    return { ok: false, reason: 'not_found' };
  }
}
