import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { ApiError } from '../../errors.js';
import {
  type CheckoutSummary,
  type PaymentsGateway,
  refundStatusOf,
} from '../../payments/gateway.js';
import { parseApplication } from './application.js';
import {
  type Application,
  APPLICATION_STORE,
  type ApplicationRecord,
  type ApplicationStore,
  publicView,
} from './application-store.js';

/** Card payments for onboarding, or null when Stripe is not set up. */
export interface OnboardingPayments {
  readonly gateway: PaymentsGateway;
  readonly activationFeeCents: number;
  /** The restaurant website, where Stripe sends people back. */
  readonly websiteUrl: URL;
}

export const ONBOARDING_PAYMENTS = Symbol('OnboardingPayments');

/** Marks our Checkout sessions and refunds in Stripe, for the webhook. */
export const ACTIVATION_PURPOSE = 'restaurant_activation';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/**
 * A restaurant's way onto the platform: apply, pay the activation fee,
 * wait for review. Approval grants the panel; a paid application that is
 * declined is refunded in full.
 *
 * Money rules: the fee comes from configuration, never from the client; a
 * payment counts only after Stripe confirms it (re-read, or a signed
 * webhook); every Stripe call carries an idempotency key; and a payment
 * that cannot be matched to an application waiting for it is refunded.
 */
@Injectable()
export class Onboarding {
  private readonly logger = new Logger('Onboarding');

  constructor(
    @Inject(APPLICATION_STORE) private readonly store: ApplicationStore,
    @Inject(ONBOARDING_PAYMENTS)
    private readonly payments: OnboardingPayments | null,
  ) {}

  /** The fee in cents, or null while payments are not set up. */
  get activationFeeCents(): number | null {
    return this.payments?.activationFeeCents ?? null;
  }

  async mine(userId: string): Promise<Application | null> {
    const record = await this.store.forApplicant(userId);
    return record ? publicView(record) : null;
  }

  async apply(userId: string, body: unknown): Promise<Application> {
    const parsed = parseApplication(body);
    if (!parsed.ok) {
      throw new ApiError('bad_request', HttpStatus.BAD_REQUEST, parsed.fields);
    }
    const created = await this.store.create(userId, parsed.input);
    if (created === 'already_applied') {
      throw new ApiError('already_applied', HttpStatus.CONFLICT);
    }
    return publicView(created);
  }

  /**
   * The Stripe Checkout page for the fee. An open page is reused, so a
   * double click or a second tab never makes two; an expired one is
   * replaced. Returns no URL when the fee turns out to be paid already.
   */
  async checkout(
    userId: string,
  ): Promise<{ checkoutUrl: string | null; application: Application }> {
    const payments = this.requirePayments();
    const record = await this.requireMine(userId);
    if (record.state !== 'awaiting_payment') {
      throw new ApiError('not_allowed', HttpStatus.CONFLICT);
    }

    if (record.checkoutSessionId) {
      const existing = await this.stripe(() =>
        payments.gateway.getCheckout(record.checkoutSessionId!),
      );
      if (existing.status === 'open' && existing.url) {
        return { checkoutUrl: existing.url, application: publicView(record) };
      }
      if (existing.status === 'complete') {
        await this.settle(existing);
        return {
          checkoutUrl: null,
          application: publicView(await this.requireMine(userId)),
        };
      }
      // Expired: make a new one below.
    }

    const fee = payments.activationFeeCents;
    const site = payments.websiteUrl;
    const session = await this.stripe(() =>
      payments.gateway.createCheckout({
        amountCents: fee,
        productName: 'Restaurant activation fee',
        description: `One-time activation fee for ${record.restaurantName}`,
        reference: record.merchantId,
        metadata: {
          purpose: ACTIVATION_PURPOSE,
          merchant_id: record.merchantId,
        },
        // The return page asks the service to confirm; it reads the session
        // stored here, so the address carries nothing to trust.
        successUrl: new URL('/restaurant/paid', site).toString(),
        cancelUrl: new URL('/restaurant', site).toString(),
        // One key per fee and per page it replaces: a retry gets the same
        // page, and an expired page is replaced by a new one.
        idempotencyKey: `onboarding:${record.merchantId}:checkout:${fee}:${record.checkoutSessionId ?? 'first'}`,
      }),
    );
    if (!session.url) {
      throw new ApiError('payment_unavailable', HttpStatus.SERVICE_UNAVAILABLE);
    }
    if (!(await this.store.setCheckout(record.merchantId, session.id, fee))) {
      // Paid or declined in the meantime.
      throw new ApiError('not_allowed', HttpStatus.CONFLICT);
    }
    return {
      checkoutUrl: session.url,
      application: publicView((await this.store.forApplicant(userId))!),
    };
  }

  /**
   * Back from Stripe: re-reads the checkout so the payment counts even when
   * the webhook is slow or not set up. Only the application's own checkout
   * is read; nothing the browser sends is trusted.
   */
  async confirm(userId: string): Promise<Application> {
    const record = await this.requireMine(userId);
    if (
      record.state === 'awaiting_payment' &&
      record.checkoutSessionId &&
      this.payments
    ) {
      const payments = this.payments;
      const session = await this.stripe(() =>
        payments.gateway.getCheckout(record.checkoutSessionId!),
      );
      if (session.status === 'complete') await this.settle(session);
      return publicView(await this.requireMine(userId));
    }
    return publicView(record);
  }

  async list(state: Application['state'] | null): Promise<Application[]> {
    return (await this.store.list(state, 200)).map(publicView);
  }

  async approve(merchantId: string, adminId: string): Promise<Application> {
    this.decided(await this.store.approve(merchantId, adminId));
    this.logger.log(`Application ${merchantId} approved by ${adminId}`);
    return this.adminView(merchantId);
  }

  /** Declines, then refunds a paid fee. A refund that fails stays owed. */
  async decline(
    merchantId: string,
    adminId: string,
    reason: string,
  ): Promise<Application> {
    this.decided(await this.store.decline(merchantId, adminId, reason));
    this.logger.log(`Application ${merchantId} declined by ${adminId}`);
    try {
      await this.refundIfOwed(merchantId);
    } catch (error) {
      this.logger.error(
        `Refund for application ${merchantId} not made yet: ${messageOf(error)}`,
      );
    }
    return this.adminView(merchantId);
  }

  /**
   * Tries an owed refund again, or reads where a made one stands. For the
   * operations team when a refund stayed pending.
   */
  async retryRefund(merchantId: string): Promise<Application> {
    const record = await this.store.byMerchant(merchantId);
    if (!record) throw new ApiError('not_found', HttpStatus.NOT_FOUND);
    if (record.refundStatus !== 'pending') {
      throw new ApiError('not_allowed', HttpStatus.CONFLICT);
    }
    const payments = this.requirePayments();
    if (record.refundId) {
      const refund = await this.stripe(() =>
        payments.gateway.getRefund(record.refundId!),
      );
      await this.store.recordRefund(merchantId, refund.id, refund.status);
    } else {
      await this.stripe(() => this.refundIfOwed(merchantId));
    }
    return this.adminView(merchantId);
  }

  /** A signed Stripe event, stored once and processed until it succeeds. */
  async handleEvent(event: {
    id: string;
    type: string;
    object: Record<string, unknown>;
    raw: Record<string, unknown>;
  }): Promise<void> {
    if (!(await this.store.receiveWebhook(event.id, event.type, event.raw))) {
      return; // Seen and processed before.
    }
    const metadata = metadataOf(event.object);
    if (metadata.purpose === ACTIVATION_PURPOSE) {
      if (
        event.type === 'checkout.session.completed' ||
        event.type === 'checkout.session.async_payment_succeeded'
      ) {
        await this.settle(checkoutOf(event.object));
      } else if (event.type.startsWith('refund.')) {
        const merchantId = metadata.merchant_id ?? '';
        const id = event.object.id;
        const status = event.object.status;
        if (UUID.test(merchantId) && typeof id === 'string') {
          await this.store.recordRefund(
            merchantId,
            id,
            refundStatusOf(typeof status === 'string' ? status : null),
          );
        }
      }
    }
    await this.store.webhookProcessed(event.id);
  }

  /**
   * Counts a completed checkout. Anything that is not exactly this
   * application's fee, paid in US dollars while it waited for payment, is
   * refunded instead.
   */
  private async settle(session: CheckoutSummary): Promise<void> {
    const merchantId = session.metadata.merchant_id ?? '';
    if (
      !session.paid ||
      session.metadata.purpose !== ACTIVATION_PURPOSE ||
      !session.paymentIntentId ||
      session.amountCents === null
    ) {
      return;
    }
    const outcome =
      UUID.test(merchantId) && session.currency === 'usd'
        ? await this.store.markPaid(merchantId, {
            checkoutSessionId: session.id,
            paymentIntentId: session.paymentIntentId,
            amountCents: session.amountCents,
          })
        : 'unexpected';
    switch (outcome) {
      case 'paid':
        this.logger.log(`Activation fee paid for application ${merchantId}`);
        return;
      case 'already_paid':
      case 'refund_due':
        await this.refundIfOwed(merchantId);
        return;
      case 'unexpected':
      case 'not_found':
        this.logger.warn(
          `Refunding a payment that matched no waiting application (${session.id})`,
        );
        await this.requirePayments().gateway.refund({
          paymentIntentId: session.paymentIntentId,
          amountCents: session.amountCents,
          metadata: { purpose: 'unmatched_payment' },
          idempotencyKey: `onboarding:refund:${session.paymentIntentId}`,
        });
        return;
    }
  }

  /** Refunds a declined, paid application that has no refund yet. */
  private async refundIfOwed(merchantId: string): Promise<void> {
    const record = await this.store.byMerchant(merchantId);
    if (
      !record ||
      record.refundStatus !== 'pending' ||
      record.refundId ||
      !record.paymentIntentId ||
      record.feeCents === null
    ) {
      return;
    }
    const refund = await this.requirePayments().gateway.refund({
      paymentIntentId: record.paymentIntentId,
      amountCents: record.feeCents,
      metadata: { purpose: ACTIVATION_PURPOSE, merchant_id: merchantId },
      // Per payment: the same payment is never refunded twice.
      idempotencyKey: `onboarding:refund:${record.paymentIntentId}`,
    });
    await this.store.recordRefund(merchantId, refund.id, refund.status);
  }

  private decided(outcome: 'done' | 'not_found' | 'invalid_state'): void {
    if (outcome === 'not_found') {
      throw new ApiError('not_found', HttpStatus.NOT_FOUND);
    }
    if (outcome === 'invalid_state') {
      throw new ApiError('not_allowed', HttpStatus.CONFLICT);
    }
  }

  private async adminView(merchantId: string): Promise<Application> {
    const record = await this.store.byMerchant(merchantId);
    if (!record) throw new ApiError('not_found', HttpStatus.NOT_FOUND);
    return publicView(record);
  }

  private async requireMine(userId: string): Promise<ApplicationRecord> {
    const record = await this.store.forApplicant(userId);
    if (!record) throw new ApiError('not_found', HttpStatus.NOT_FOUND);
    return record;
  }

  private requirePayments(): OnboardingPayments {
    if (!this.payments) {
      throw new ApiError('payment_unavailable', HttpStatus.SERVICE_UNAVAILABLE);
    }
    return this.payments;
  }

  /** A Stripe call: its failures reach the client as payment_unavailable. */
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

/** A Checkout Session from a signed event, in the gateway's terms. */
function checkoutOf(object: Record<string, unknown>): CheckoutSummary {
  const intent = object.payment_intent;
  const str = (v: unknown) => (typeof v === 'string' ? v : null);
  const status = object.status;
  return {
    id: str(object.id) ?? '',
    url: null,
    status: status === 'complete' || status === 'expired' ? status : 'open',
    paid: object.payment_status === 'paid',
    paymentIntentId:
      str(intent) ??
      (typeof intent === 'object' && intent !== null
        ? str((intent as { id?: unknown }).id)
        : null),
    amountCents:
      typeof object.amount_total === 'number' ? object.amount_total : null,
    currency: str(object.currency),
    metadata: metadataOf(object),
  };
}
