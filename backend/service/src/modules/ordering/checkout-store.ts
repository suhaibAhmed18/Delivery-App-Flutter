import type { DropoffChoice } from '../addresses/address-book.js';
import type { EtaRange, GeoPoint } from '../browse/home.js';
import type { PostalAddress } from '../browse/menu.js';
import type { DeliveryJobState } from '../fulfilment/delivery-job-state-machine.js';
import type {
  Fulfilment,
  OrderKind,
  OrderState,
  TransitionError,
} from './order-state-machine.js';
import type {
  CatalogItem,
  MoneyBreakdown,
  PricedLine,
  ZonePricing,
} from './pricing.js';

/** An address as an order keeps it: frozen at checkout. */
export interface DropoffSnapshot {
  readonly addressId: string;
  readonly label: string | null;
  readonly address: PostalAddress;
  readonly location: GeoPoint;
  readonly instructions: string | null;
  readonly dropoff: DropoffChoice;
}

/** Everything a quote is priced from, read in one go. */
export interface QuoteContext {
  readonly store: {
    readonly id: string;
    readonly zoneId: string;
    readonly prepMinutes: number;
    readonly isOpen: boolean;
    readonly acceptingOrders: boolean;
    readonly pricing: ZonePricing;
  };
  readonly dropoff: DropoffSnapshot;
  /** Straight-line distance from the store, in metres. */
  readonly distanceM: number;
  /** Inside the store's delivery radius and its zone. */
  readonly inRange: boolean;
  readonly catalog: ReadonlyMap<string, CatalogItem>;
}

export type QuoteContextResult =
  | { readonly ok: true; readonly context: QuoteContext }
  | {
      readonly ok: false;
      readonly reason: 'store_not_found' | 'address_not_found';
    };

export interface NewQuote {
  readonly customerId: string;
  readonly storeId: string;
  readonly zoneId: string;
  readonly lines: readonly PricedLine[];
  readonly dropoff: DropoffSnapshot;
  readonly pricing: ZonePricing;
  readonly money: MoneyBreakdown;
}

export type CreateOrderOutcome =
  | { readonly ok: true; readonly orderId: string }
  | {
      readonly ok: false;
      readonly reason:
        | 'key_reused'
        | 'quote_not_found'
        | 'quote_expired'
        | 'store_unavailable';
    };

/** An order's card payment, with the order state it belongs to. */
export interface PaymentRecord {
  readonly orderId: string;
  readonly customerId: string;
  readonly orderState: OrderState;
  readonly orderVersion: number;
  readonly intentId: string | null;
  readonly status:
    | 'creating'
    | 'requires_payment'
    | 'authorized'
    | 'captured'
    | 'canceled'
    | 'failed';
  readonly amountCents: number;
  /** Upper case, as stored: 'USD'. */
  readonly currency: string;
  readonly storeName: string;
}

export type PlaceOutcome =
  | 'placed'
  | 'already_placed'
  /** The order expired or was cancelled before the payment counted. */
  | 'too_late'
  | 'not_found';

export type CancelOutcome =
  | { readonly ok: true }
  | { readonly ok: false; readonly error: TransitionError | 'not_found' };

export interface LineOption {
  readonly name: string;
  readonly priceCents: number;
}

export interface OrderLine {
  readonly name: string;
  readonly quantity: number;
  readonly unitPriceCents: number;
  readonly options: readonly LineOption[];
  readonly lineTotalCents: number;
}

export interface Quote {
  readonly id: string;
  readonly storeId: string;
  readonly addressId: string;
  readonly expiresAt: string;
  readonly lines: readonly OrderLine[];
  readonly money: MoneyBreakdown;
  readonly eta: EtaRange;
}

export interface OrderDetail {
  readonly id: string;
  readonly kind: OrderKind;
  readonly fulfilment: Fulfilment;
  readonly state: OrderState;
  readonly stateVersion: number;
  readonly store: {
    readonly id: string;
    readonly name: string;
    readonly imageUrl: string | null;
    readonly address: PostalAddress;
    readonly location: GeoPoint;
  };
  readonly customerFirstName: string | null;
  readonly lines: readonly OrderLine[];
  readonly money: MoneyBreakdown;
  readonly dropoff: {
    readonly address: PostalAddress;
    readonly location: GeoPoint;
    readonly instructions: string | null;
    readonly dropoff: DropoffChoice;
  } | null;
  readonly estimatedReadyAt: string | null;
  readonly timeline: readonly {
    readonly state: OrderState;
    readonly at: string;
  }[];
  readonly delivery: {
    readonly jobId: string;
    readonly state: DeliveryJobState;
    readonly stateVersion: number;
    readonly courierFirstName: string | null;
    readonly courierPosition: {
      readonly location: GeoPoint;
      readonly recordedAt: string;
    } | null;
  } | null;
  readonly createdAt: string;
}

export interface OrderSummary {
  readonly id: string;
  readonly storeName: string;
  readonly state: OrderState;
  readonly stateVersion: number;
  readonly itemCount: number;
  readonly totalCents: number;
  readonly currency: string;
  readonly createdAt: string;
}

export interface OrderPage {
  readonly orders: readonly OrderSummary[];
  readonly nextCursor: string | null;
}

/** Ordering's database work. Each method is one transaction or one read. */
export interface CheckoutStore {
  quoteContext(
    customerId: string,
    storeId: string,
    addressId: string,
    itemIds: readonly string[],
  ): Promise<QuoteContextResult>;
  /** Saves a quote valid for ten minutes, by the database clock. */
  saveQuote(quote: NewQuote): Promise<{ id: string; expiresAt: Date }>;
  /**
   * Turns a quote into an order awaiting payment, with its lines, its
   * payment row and its payment timer, under an idempotency key.
   */
  createOrder(
    customerId: string,
    idempotencyKey: string,
    quoteId: string,
  ): Promise<CreateOrderOutcome>;
  payment(orderId: string): Promise<PaymentRecord | null>;
  /** Records the PaymentIntent made for an order's payment. */
  recordHold(orderId: string, intentId: string): Promise<void>;
  /** Places an order awaiting payment, once its hold is verified. */
  place(orderId: string, captureBefore: Date | null): Promise<PlaceOutcome>;
  /** The customer cancels; a release of the hold is queued with it. */
  cancel(
    customerId: string,
    orderId: string,
    expectedVersion: number,
  ): Promise<CancelOutcome>;
  /** Expires an unpaid order still at this version. False if it moved on. */
  expire(orderId: string, expectedVersion: number): Promise<boolean>;
  /** The hold is gone: marks a payment that was not captured as cancelled. */
  markReleased(orderId: string): Promise<void>;
  /** One of the customer's orders, or null. */
  orderDetail(customerId: string, orderId: string): Promise<OrderDetail | null>;
  listOrders(
    customerId: string,
    cursor: { createdAt: string; id: string } | null,
    limit: number,
  ): Promise<OrderPage>;
  /** Stores a webhook event once; false if it was processed before. */
  receiveEvent(
    eventId: string,
    type: string,
    payload: unknown,
  ): Promise<boolean>;
  eventProcessed(eventId: string): Promise<void>;
}

export const CHECKOUT_STORE = Symbol('CheckoutStore');
