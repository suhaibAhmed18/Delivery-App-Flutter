import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { ApiError } from '../../errors.js';
import type { GeoPoint } from '../browse/home.js';
import type { PostalAddress } from '../browse/menu.js';
import {
  distanceM,
  type Place,
  PLACES_PROVIDER,
  type PlacesProvider,
  PlacesUnavailableError,
  type PlaceSuggestion,
} from './places.js';

export const DROPOFF_CHOICES = ['hand_to_me', 'leave_at_door'] as const;
export type DropoffChoice = (typeof DROPOFF_CHOICES)[number];

export interface Address {
  readonly id: string;
  readonly label: string | null;
  readonly address: PostalAddress;
  readonly location: GeoPoint;
  readonly instructions: string | null;
  readonly dropoff: DropoffChoice;
  readonly createdAt: string;
}

/** What the customer adds to a place: unit, label and courier notes. */
export interface AddressDetails {
  readonly line2: string | null;
  readonly label: string | null;
  readonly instructions: string | null;
  readonly dropoff: DropoffChoice;
}

export interface AddressStore {
  list(customerId: string): Promise<Address[]>;
  create(
    customerId: string,
    place: Place,
    location: GeoPoint,
    details: AddressDetails,
  ): Promise<Address>;
  /** Null when there is no such address of this customer's. */
  update(
    customerId: string,
    addressId: string,
    change: Partial<AddressDetails>,
  ): Promise<Address | null>;
  remove(customerId: string, addressId: string): Promise<boolean>;
  /** True when an active delivery zone covers the point. */
  deliverable(point: GeoPoint): Promise<boolean>;
}

export const ADDRESS_STORE = Symbol('AddressStore');

/** How far a customer may move the pin from the place they picked. */
export const MAX_PIN_MOVE_M = 150;

type Parsed<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly fields: string[] };

const CREATE_KEYS = new Set([
  'placeId',
  'pin',
  'line2',
  'label',
  'instructions',
  'dropoff',
]);
const UPDATE_KEYS = new Set(['line2', 'label', 'instructions', 'dropoff']);

export interface AddressCreate {
  readonly placeId: string;
  readonly pin: GeoPoint | null;
  readonly details: AddressDetails;
}

export function parseAddressCreate(body: unknown): Parsed<AddressCreate> {
  if (!isObject(body)) return { ok: false, fields: [] };
  const fields = unknownKeys(body, CREATE_KEYS);
  const placeId = body.placeId;
  if (
    typeof placeId !== 'string' ||
    placeId.length < 1 ||
    placeId.length > 300
  ) {
    fields.push('placeId');
  }
  let pin: GeoPoint | null = null;
  if (body.pin !== undefined) {
    pin = geoPoint(body.pin);
    if (!pin) fields.push('pin');
  }
  const details = parseDetails(body, fields);
  if (fields.length > 0) return { ok: false, fields };
  return {
    ok: true,
    value: {
      placeId: placeId as string,
      pin,
      details: {
        line2: null,
        label: null,
        instructions: null,
        dropoff: 'hand_to_me',
        ...details,
      },
    },
  };
}

export function parseAddressUpdate(
  body: unknown,
): Parsed<Partial<AddressDetails>> {
  if (!isObject(body)) return { ok: false, fields: [] };
  const fields = unknownKeys(body, UPDATE_KEYS);
  const details = parseDetails(body, fields);
  if (fields.length === 0 && Object.keys(details).length === 0) {
    return { ok: false, fields: [] };
  }
  return fields.length > 0
    ? { ok: false, fields }
    : { ok: true, value: details };
}

function parseDetails(
  body: Record<string, unknown>,
  fields: string[],
): Partial<AddressDetails> {
  const details: { -readonly [K in keyof AddressDetails]?: AddressDetails[K] } =
    {};
  const text = (key: 'line2' | 'label' | 'instructions', max: number) => {
    if (!(key in body)) return;
    const value = body[key];
    if (value === null) {
      details[key] = null;
      return;
    }
    if (
      typeof value !== 'string' ||
      hasControl(value, key === 'instructions')
    ) {
      fields.push(key);
      return;
    }
    const trimmed = value.trim();
    if (trimmed.length > max) fields.push(key);
    else details[key] = trimmed.length === 0 ? null : trimmed;
  };
  text('line2', 100);
  text('label', 40);
  text('instructions', 500);
  if ('dropoff' in body) {
    if ((DROPOFF_CHOICES as readonly unknown[]).includes(body.dropoff)) {
      details.dropoff = body.dropoff as DropoffChoice;
    } else {
      fields.push('dropoff');
    }
  }
  return details;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function unknownKeys(
  body: Record<string, unknown>,
  allowed: ReadonlySet<string>,
): string[] {
  return Object.keys(body).filter((k) => !allowed.has(k));
}

/** Control characters, except line breaks in free-text notes. */
function hasControl(value: string, allowNewlines: boolean): boolean {
  for (const ch of value) {
    const code = ch.charCodeAt(0);
    if (allowNewlines && (ch === '\n' || ch === '\r')) continue;
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

export function geoPoint(value: unknown): GeoPoint | null {
  if (!isObject(value)) return null;
  const keys = Object.keys(value);
  if (keys.length !== 2 || !('lat' in value) || !('lng' in value)) return null;
  const { lat, lng } = value;
  if (
    typeof lat !== 'number' ||
    typeof lng !== 'number' ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180
  ) {
    return null;
  }
  return { lat, lng };
}

/**
 * The customer's address book. Every address is a place the service looked
 * up itself, inside a delivery zone; the app only adds the unit, a label,
 * notes for the courier and where to leave the order.
 */
@Injectable()
export class AddressBook {
  private readonly logger = new Logger('AddressBook');

  constructor(
    @Inject(ADDRESS_STORE) private readonly store: AddressStore,
    @Inject(PLACES_PROVIDER) private readonly places: PlacesProvider,
  ) {}

  list(customerId: string): Promise<Address[]> {
    return this.store.list(customerId);
  }

  async create(customerId: string, body: unknown): Promise<Address> {
    const parsed = parseAddressCreate(body);
    if (!parsed.ok) {
      throw new ApiError('bad_request', HttpStatus.BAD_REQUEST, parsed.fields);
    }
    const { placeId, pin, details } = parsed.value;
    const lookup = await this.lookup(() => this.places.details(placeId, null));
    if (!lookup.ok) {
      throw new ApiError('address_incomplete', HttpStatus.UNPROCESSABLE_ENTITY);
    }
    const place = lookup.place;
    if (pin && distanceM(pin, place.location) > MAX_PIN_MOVE_M) {
      throw new ApiError('bad_request', HttpStatus.BAD_REQUEST, ['pin']);
    }
    const location = pin ?? place.location;
    if (!(await this.store.deliverable(location))) {
      throw new ApiError(
        'out_of_delivery_area',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
    return this.store.create(customerId, place, location, details);
  }

  async update(
    customerId: string,
    addressId: string,
    body: unknown,
  ): Promise<Address> {
    const parsed = parseAddressUpdate(body);
    if (!parsed.ok) {
      throw new ApiError('bad_request', HttpStatus.BAD_REQUEST, parsed.fields);
    }
    const address = await this.store.update(
      customerId,
      addressId,
      parsed.value,
    );
    if (!address) throw new ApiError('not_found', HttpStatus.NOT_FOUND);
    return address;
  }

  async remove(customerId: string, addressId: string): Promise<void> {
    if (!(await this.store.remove(customerId, addressId))) {
      throw new ApiError('not_found', HttpStatus.NOT_FOUND);
    }
  }

  autocomplete(
    input: string,
    sessionToken: string,
    near: GeoPoint | null,
  ): Promise<PlaceSuggestion[]> {
    return this.lookup(() =>
      this.places.autocomplete(input, sessionToken, near),
    );
  }

  async place(placeId: string, sessionToken: string): Promise<Place> {
    const lookup = await this.lookup(() =>
      this.places.details(placeId, sessionToken),
    );
    if (lookup.ok) return lookup.place;
    if (lookup.reason === 'not_found') {
      throw new ApiError('not_found', HttpStatus.NOT_FOUND);
    }
    throw new ApiError('address_incomplete', HttpStatus.UNPROCESSABLE_ENTITY);
  }

  /** A geocoder call; its outages reach the app as a retryable 503. */
  private async lookup<T>(call: () => Promise<T>): Promise<T> {
    try {
      return await call();
    } catch (error) {
      if (error instanceof PlacesUnavailableError) {
        this.logger.warn(error.message);
        throw new ApiError('internal', HttpStatus.SERVICE_UNAVAILABLE);
      }
      throw error;
    }
  }
}
