import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { ApiError } from '../../errors.js';
import {
  CARD_HOLDS,
  type CardHold,
  type CardHolds,
} from '../../payments/card-holds.js';
import { etaRange } from '../browse/home.js';
import {
  CHECKOUT_STORE,
  type CheckoutStore,
  type OrderDetail,
  type OrderLine,
  type OrderPage,
  type PaymentRecord,
  type Quote,
} from './checkout-store.js';
import { decodeCursor } from './pg-checkout-store.js';
import type { TransitionError } from './order-state-machine.js';
import {
  type CartLine,
  MAX_SUBTOTAL_CENTS,
  MIN_CHARGE_CENTS,
  priceCart,
  priceOrder,
  type PricedLine,
} from './pricing.js';

/** Marks our PaymentIntents in Stripe, so the webhook can tell them apart. */
export const ORDER_PURPOSE = 'order';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{8,200}$/;

export interface QuoteRequest {
  readonly storeId: string;
  readonly addressId: string;
  readonly lines: readonly CartLine[];
}

/** The quote body, checked against the contract's QuoteRequest. */
export function parseQuoteRequest(
  body: unknown,
): { ok: true; value: QuoteRequest } | { ok: false; fields: string[] } {
  if (!isObject(body)) return { ok: false, fields: [] };
  const fields = Object.keys(body).filter(
    (k) => !['storeId', 'addressId', 'lines'].includes(k),
  );
  if (!isUuid(body.storeId)) fields.push('storeId');
  if (!isUuid(body.addressId)) fields.push('addressId');
  const lines: CartLine[] = [];
  if (
    !Array.isArray(body.lines) ||
    body.lines.length < 1 ||
    body.lines.length > 50
  ) {
    fields.push('lines');
  } else {
    body.lines.forEach((raw: unknown, i) => {
      const line = isObject(raw) ? raw : null;
      const ids = line?.optionIds;
      const ok =
        line !== null &&
        Object.keys(line).every((k) =>
          ['itemId', 'quantity', 'optionIds'].includes(k),
        ) &&
        isUuid(line.itemId) &&
        Number.isInteger(line.quantity) &&
        (line.quantity as number) >= 1 &&
        (line.quantity as number) <= 99 &&
        Array.isArray(ids) &&
        ids.length <= 20 &&
        ids.every(isUuid) &&
        new Set(ids.map((id) => (id as string).toLowerCase())).size ===
          ids.length;
      if (!ok) {
        fields.push(`lines.${i}`);
        return;
      }
      lines.push({
        itemId: (line.itemId as string).toLowerCase(),
        quantity: line.quantity as number,
        optionIds: (ids as string[]).map((id) => id.toLowerCase()),
      });
    });
  }
  if (fields.length > 0) return { ok: false, fields };
  return {
    ok: true,
    value: {
      storeId: (body.storeId as string).toLowerCase(),
      addressId: (body.addressId as string).toLowerCase(),
      lines,
    },
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

function lineView(line: PricedLine): OrderLine {
  return {
    name: line.name,
    quantity: line.quantity,
    unitPriceCents: line.unitPriceCents,
    options: line.options.map((o) => ({
      name: o.name,
      priceCents: o.priceCents,
    })),
    lineTotalCents: line.lineTotalCents,
  };
}

/** Transition refusals as the contract answers them. */
function transitionFailure(error: TransitionError | 'not_found'): ApiError {
  switch (error) {
    case 'not_found':
      return new ApiError('not_found', HttpStatus.NOT_FOUND);
    case 'actor_not_permitted':
      return new ApiError('actor_not_permitted', HttpStatus.FORBIDDEN);
    default:
      return new ApiError(error, HttpStatus.CONFLICT);
  }
}

/**
 * A customer's checkout: price the cart, create the order, hold the card,
 * place the order once Stripe confirms the hold, and release the hold if
 * the order ends before the restaurant accepts.
 *
 * Money rules: prices come only from the database; one transaction writes
 * the order, its lines, its payment row and its payment timer, and Stripe is
 * called only after it commits; every Stripe call carries an idempotency key
 * made from our ids; and an order is placed only after the service re-reads
 * the PaymentIntent itself.
 */
@Injectable()
export class Checkout {
  private readonly logger = new Logger('Checkout');

  constructor(
    @Inject(CHECKOUT_STORE) private readonly store: CheckoutStore,
    @Inject(CARD_HOLDS) private readonly holds: CardHolds | null,
  ) {}

  async quote(customerId: string, body: unknown): Promise<Quote> {
    const parsed = parseQuoteRequest(body);
    if (!parsed.ok) {
      throw new ApiError('bad_request', HttpStatus.BAD_REQUEST, parsed.fields);
    }
    const request = parsed.value;
    const found = await this.store.quoteContext(
      customerId,
      request.storeId,
      request.addressId,
      request.lines.map((l) => l.itemId),
    );
    if (!found.ok) throw new ApiError('not_found', HttpStatus.NOT_FOUND);
    const { context } = found;
    if (!context.store.isOpen || !context.store.acceptingOrders) {
      throw new ApiError('store_unavailable', HttpStatus.UNPROCESSABLE_ENTITY);
    }
    if (!context.inRange) {
      throw new ApiError(
        'out_of_delivery_area',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
    const cart = priceCart(context.catalog, request.lines);
    if (!cart.ok) {
      throw new ApiError(
        'item_unavailable',
        HttpStatus.UNPROCESSABLE_ENTITY,
        cart.fields,
      );
    }
    if (cart.subtotalCents > MAX_SUBTOTAL_CENTS) {
      throw new ApiError('bad_request', HttpStatus.BAD_REQUEST, ['lines']);
    }
    const money = priceOrder(cart.subtotalCents, context.store.pricing);
    if (money.totalCents < MIN_CHARGE_CENTS) {
      throw new ApiError('bad_request', HttpStatus.BAD_REQUEST, ['lines']);
    }
    const saved = await this.store.saveQuote({
      customerId,
      storeId: context.store.id,
      zoneId: context.store.zoneId,
      lines: cart.lines,
      dropoff: context.dropoff,
      pricing: context.store.pricing,
      money,
    });
    return {
      id: saved.id,
      storeId: context.store.id,
      addressId: context.dropoff.addressId,
      expiresAt: saved.expiresAt.toISOString(),
      lines: cart.lines.map(lineView),
      money,
      eta: etaRange(context.store.prepMinutes, context.distanceM),
    };
  }

  /**
   * An order awaiting payment, and the PaymentSheet's client secret. A retry
   * with the same key returns the same order and the same PaymentIntent.
   */
  async createOrder(
    customerId: string,
    idempotencyKey: unknown,
    body: unknown,
  ): Promise<{ order: OrderDetail; paymentClientSecret: string }> {
    if (
      typeof idempotencyKey !== 'string' ||
      !IDEMPOTENCY_KEY.test(idempotencyKey)
    ) {
      throw new ApiError('bad_request', HttpStatus.BAD_REQUEST, [
        'Idempotency-Key',
      ]);
    }
    const quoteId = isObject(body) ? body.quoteId : undefined;
    if (
      !isObject(body) ||
      Object.keys(body).some((k) => k !== 'quoteId') ||
      !isUuid(quoteId)
    ) {
      throw new ApiError('bad_request', HttpStatus.BAD_REQUEST, ['quoteId']);
    }
    // Without Stripe there is nothing to pay with: refuse before any order.
    const holds = this.requireHolds();

    const outcome = await this.store.createOrder(
      customerId,
      idempotencyKey,
      quoteId.toLowerCase(),
    );
    if (!outcome.ok) {
      switch (outcome.reason) {
        case 'quote_not_found':
          throw new ApiError('not_found', HttpStatus.NOT_FOUND);
        case 'key_reused':
          throw new ApiError(
            'idempotency_key_reused',
            HttpStatus.UNPROCESSABLE_ENTITY,
          );
        default:
          throw new ApiError(outcome.reason, HttpStatus.UNPROCESSABLE_ENTITY);
      }
    }

    const payment = await this.store.payment(outcome.orderId);
    if (!payment) throw new Error(`Order ${outcome.orderId} has no payment`);
    if (payment.orderState !== 'pending_payment') {
      // Already paid (a retry after success) or ended: nothing to pay.
      throw new ApiError('not_allowed', HttpStatus.CONFLICT);
    }
    const hold = await this.stripe(() => this.ensureHold(holds, payment));
    if (!hold.clientSecret) {
      throw new ApiError('payment_unavailable', HttpStatus.SERVICE_UNAVAILABLE);
    }
    return {
      order: await this.requireOrder(customerId, outcome.orderId),
      paymentClientSecret: hold.clientSecret,
    };
  }

  /** The PaymentSheet reported success: check it with Stripe, then place. */
  async confirmPayment(
    customerId: string,
    orderId: string,
  ): Promise<OrderDetail> {
    const payment = await this.store.payment(orderId);
    if (!payment || payment.customerId !== customerId) {
      throw new ApiError('not_found', HttpStatus.NOT_FOUND);
    }
    if (payment.orderState === 'pending_payment') {
      const holds = this.requireHolds();
      const outcome = await this.stripe(() =>
        this.placeFromPayment(holds, payment),
      );
      if (outcome === 'not_confirmed') {
        throw new ApiError('payment_not_confirmed', HttpStatus.CONFLICT);
      }
      if (outcome === 'too_late') {
        throw new ApiError('terminal_state', HttpStatus.CONFLICT);
      }
    } else if (payment.orderState === 'expired') {
      throw new ApiError('terminal_state', HttpStatus.CONFLICT);
    }
    return this.requireOrder(customerId, orderId);
  }

  /** Before the restaurant accepts. The hold is released after commit. */
  async cancel(
    customerId: string,
    orderId: string,
    body: unknown,
  ): Promise<OrderDetail> {
    const version = isObject(body) ? body.stateVersion : undefined;
    if (
      !isObject(body) ||
      Object.keys(body).some((k) => k !== 'stateVersion') ||
      !Number.isInteger(version) ||
      (version as number) < 0
    ) {
      throw new ApiError('bad_request', HttpStatus.BAD_REQUEST, [
        'stateVersion',
      ]);
    }
    const outcome = await this.store.cancel(
      customerId,
      orderId,
      version as number,
    );
    if (!outcome.ok) throw transitionFailure(outcome.error);
    this.logger.log(`Order ${orderId} cancelled by its customer`);
    // The worker releases it too; doing it now returns the money sooner.
    try {
      await this.releaseHold(orderId);
    } catch (error) {
      this.logger.warn(
        `Release for ${orderId} left to the worker: ${messageOf(error)}`,
      );
    }
    return this.requireOrder(customerId, orderId);
  }

  async order(customerId: string, orderId: string): Promise<OrderDetail> {
    return this.requireOrder(customerId, orderId);
  }

  async orders(
    customerId: string,
    cursor: unknown,
    limit: unknown,
  ): Promise<OrderPage> {
    let after: { createdAt: string; id: string } | null = null;
    if (cursor !== undefined) {
      after = typeof cursor === 'string' ? decodeCursor(cursor) : null;
      if (!after)
        throw new ApiError('bad_request', HttpStatus.BAD_REQUEST, ['cursor']);
    }
    let size = 20;
    if (limit !== undefined) {
      size =
        typeof limit === 'string' && /^\d{1,2}$/.test(limit)
          ? Number(limit)
          : 0;
      if (size < 1 || size > 50) {
        throw new ApiError('bad_request', HttpStatus.BAD_REQUEST, ['limit']);
      }
    }
    return this.store.listOrders(customerId, after, size);
  }

  /** A signed Stripe event about one of our PaymentIntents. */
  async handleEvent(event: {
    id: string;
    type: string;
    object: Record<string, unknown>;
    raw: Record<string, unknown>;
  }): Promise<void> {
    if (!(await this.store.receiveEvent(event.id, event.type, event.raw))) {
      return; // Seen and processed before.
    }
    const orderId = metadataOf(event.object).order_id ?? '';
    const holds = this.holds;
    if (UUID.test(orderId) && holds) {
      const payment = await this.store.payment(orderId);
      if (payment && payment.intentId === event.object.id) {
        if (
          event.type === 'payment_intent.amount_capturable_updated' &&
          payment.orderState === 'pending_payment'
        ) {
          await this.placeFromPayment(holds, payment);
        } else if (event.type === 'payment_intent.canceled') {
          await this.store.markReleased(orderId);
        }
      }
    }
    await this.store.eventProcessed(event.id);
  }

  /** True for Stripe events this module owns. */
  static owns(event: {
    type: string;
    object: Record<string, unknown>;
  }): boolean {
    return (
      event.type.startsWith('payment_intent.') &&
      metadataOf(event.object).purpose === ORDER_PURPOSE
    );
  }

  /**
   * The payment timer. An order still unpaid after the window expires; but
   * Stripe is asked first, so a payment whose confirmation was lost still
   * places the order.
   */
  async paymentTimeout(orderId: string, version: number): Promise<void> {
    const holds = this.holds;
    let payment = await this.store.payment(orderId);
    if (
      !payment ||
      payment.orderState !== 'pending_payment' ||
      payment.orderVersion !== version
    ) {
      return; // Paid, or moved on: a stale timer does nothing.
    }
    if (holds) {
      if (!payment.intentId) {
        // Half-made: Stripe may hold a PaymentIntent under our key.
        await this.ensureHold(holds, payment);
        payment = (await this.store.payment(orderId))!;
      }
      const hold = await holds.getHold(payment.intentId!);
      if (this.verified(payment, hold)) {
        await this.place(holds, payment, hold);
        return;
      }
      if (hold.status === 'processing') {
        throw new Error(`Payment for ${orderId} is still processing`);
      }
      if (hold.status !== 'canceled') {
        await holds.releaseHold(hold.id, releaseKey(orderId));
      }
    }
    if (await this.store.expire(orderId, version)) {
      this.logger.log(`Order ${orderId} expired unpaid`);
    }
    await this.store.markReleased(orderId);
  }

  /** Releases an order's hold, if it still has one. Safe to repeat. */
  async releaseHold(orderId: string): Promise<void> {
    const payment = await this.store.payment(orderId);
    if (
      !payment ||
      !['creating', 'requires_payment', 'authorized'].includes(payment.status)
    ) {
      return;
    }
    // Only an order that has ended gives its hold back.
    if (!['cancelled', 'expired', 'rejected'].includes(payment.orderState)) {
      return;
    }
    if (payment.intentId) {
      await this.requireHolds().releaseHold(
        payment.intentId,
        releaseKey(orderId),
      );
    }
    await this.store.markReleased(orderId);
    this.logger.log(`Card hold for order ${orderId} released`);
  }

  private async placeFromPayment(
    holds: CardHolds,
    payment: PaymentRecord,
  ): Promise<'placed' | 'not_confirmed' | 'too_late'> {
    if (!payment.intentId) return 'not_confirmed';
    const hold = await holds.getHold(payment.intentId);
    if (!this.verified(payment, hold)) return 'not_confirmed';
    return this.place(holds, payment, hold);
  }

  private async place(
    holds: CardHolds,
    payment: PaymentRecord,
    hold: CardHold,
  ): Promise<'placed' | 'too_late'> {
    const outcome = await this.store.place(payment.orderId, hold.captureBefore);
    if (outcome === 'too_late') {
      // Paid after the order ended: the money goes back.
      await holds.releaseHold(hold.id, releaseKey(payment.orderId));
      await this.store.markReleased(payment.orderId);
      this.logger.warn(`Released a late payment for order ${payment.orderId}`);
      return 'too_late';
    }
    if (outcome === 'placed')
      this.logger.log(`Order ${payment.orderId} placed`);
    return 'placed';
  }

  /** The hold is exactly this order's: authorised, in full, in dollars. */
  private verified(payment: PaymentRecord, hold: CardHold): boolean {
    return (
      hold.id === payment.intentId &&
      hold.status === 'requires_capture' &&
      hold.amountCents === payment.amountCents &&
      hold.amountCapturableCents === payment.amountCents &&
      hold.currency === payment.currency.toLowerCase() &&
      hold.metadata.order_id === payment.orderId &&
      hold.metadata.purpose === ORDER_PURPOSE
    );
  }

  /** The order's PaymentIntent: made once, then read back. */
  private async ensureHold(
    holds: CardHolds,
    payment: PaymentRecord,
  ): Promise<CardHold> {
    if (payment.intentId) return holds.getHold(payment.intentId);
    const hold = await holds.createHold({
      amountCents: payment.amountCents,
      description: `Order from ${payment.storeName}`,
      metadata: { purpose: ORDER_PURPOSE, order_id: payment.orderId },
      idempotencyKey: `order:${payment.orderId}:pi`,
    });
    await this.store.recordHold(payment.orderId, hold.id);
    return hold;
  }

  private async requireOrder(
    customerId: string,
    orderId: string,
  ): Promise<OrderDetail> {
    const order = await this.store.orderDetail(customerId, orderId);
    if (!order) throw new ApiError('not_found', HttpStatus.NOT_FOUND);
    return order;
  }

  private requireHolds(): CardHolds {
    if (!this.holds) {
      throw new ApiError('payment_unavailable', HttpStatus.SERVICE_UNAVAILABLE);
    }
    return this.holds;
  }

  /** A Stripe call from a request: its failures reach the app as a 503. */
  private async stripe<T>(call: () => Promise<T>): Promise<T> {
    try {
      return await call();
    } catch (error) {
      if (error instanceof ApiError) throw error;
      this.logger.error(`Stripe call failed: ${messageOf(error)}`);
      throw new ApiError('payment_unavailable', HttpStatus.SERVICE_UNAVAILABLE);
    }
  }
}

function releaseKey(orderId: string): string {
  return `order:${orderId}:release`;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'unknown error';
}

function metadataOf(object: Record<string, unknown>): Record<string, string> {
  const metadata = object.metadata;
  if (typeof metadata !== 'object' || metadata === null) return {};
  return Object.fromEntries(
    Object.entries(metadata).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    ),
  );
}
