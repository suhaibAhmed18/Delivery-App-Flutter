import Stripe from 'stripe';

/** A hosted Stripe Checkout page and where its payment stands. */
export interface CheckoutSummary {
  readonly id: string;
  /** The page to send the payer to; null once it is complete or expired. */
  readonly url: string | null;
  readonly status: 'open' | 'complete' | 'expired';
  readonly paid: boolean;
  readonly paymentIntentId: string | null;
  readonly amountCents: number | null;
  /** Lower case, as Stripe writes it: 'usd'. */
  readonly currency: string | null;
  readonly metadata: Readonly<Record<string, string>>;
}

export interface CheckoutRequest {
  readonly amountCents: number;
  readonly productName: string;
  readonly description: string;
  /** Our own id for the thing paid for; Stripe shows it in the dashboard. */
  readonly reference: string;
  readonly metadata: Readonly<Record<string, string>>;
  readonly successUrl: string;
  readonly cancelUrl: string;
  /** Same key, same session: a retried request never makes a second one. */
  readonly idempotencyKey: string;
}

export type RefundStatus = 'pending' | 'succeeded' | 'failed';

export interface RefundSummary {
  readonly id: string;
  readonly status: RefundStatus;
}

export interface RefundRequest {
  readonly paymentIntentId: string;
  readonly amountCents: number;
  readonly metadata: Readonly<Record<string, string>>;
  /** Same key, same refund: a payment is never refunded twice. */
  readonly idempotencyKey: string;
}

/** A webhook event whose signature checked out. */
export interface VerifiedEvent {
  readonly id: string;
  readonly type: string;
  readonly object: Record<string, unknown>;
  readonly raw: Record<string, unknown>;
}

export const PAYMENTS_GATEWAY = Symbol('PaymentsGateway');

/** What the service needs from the card processor. */
export interface PaymentsGateway {
  createCheckout(request: CheckoutRequest): Promise<CheckoutSummary>;
  getCheckout(id: string): Promise<CheckoutSummary>;
  /** Refunds a captured payment in full or in part. */
  refund(request: RefundRequest): Promise<RefundSummary>;
  getRefund(id: string): Promise<RefundSummary>;
  /** The event, or null when the signature or timestamp doesn't check out. */
  verifyWebhook(rawBody: Buffer, signature: string): VerifiedEvent | null;
}

/** Maps Stripe's refund states onto the three we record. */
export function refundStatusOf(status: string | null): RefundStatus {
  switch (status) {
    case 'succeeded':
      return 'succeeded';
    case 'failed':
    case 'canceled':
      return 'failed';
    default:
      // pending and requires_action both still settle later.
      return 'pending';
  }
}

function checkoutStatusOf(status: string | null): CheckoutSummary['status'] {
  if (status === 'complete') return 'complete';
  if (status === 'expired') return 'expired';
  return 'open';
}

export function checkoutSummaryOf(
  session: Stripe.Checkout.Session,
): CheckoutSummary {
  const intent = session.payment_intent;
  return {
    id: session.id,
    url: session.status === 'open' ? session.url : null,
    status: checkoutStatusOf(session.status),
    paid: session.payment_status === 'paid',
    paymentIntentId: typeof intent === 'string' ? intent : (intent?.id ?? null),
    amountCents: session.amount_total,
    currency: session.currency,
    metadata: session.metadata ?? {},
  };
}

/** The real thing. One client per process; it pools connections itself. */
export class StripeGateway implements PaymentsGateway {
  private readonly stripe: Stripe;

  constructor(
    secretKey: string,
    private readonly webhookSecret: string,
  ) {
    this.stripe = new Stripe(secretKey, {
      maxNetworkRetries: 2,
      timeout: 10_000,
      appInfo: { name: 'delivery-service' },
    });
  }

  async createCheckout(request: CheckoutRequest): Promise<CheckoutSummary> {
    const session = await this.stripe.checkout.sessions.create(
      {
        mode: 'payment',
        // Cards (with Apple Pay and Google Pay), which settle at once. Bank
        // debits would leave the fee pending for days.
        allowed_payment_method_types: ['card'],
        submit_type: 'pay',
        client_reference_id: request.reference,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: 'usd',
              unit_amount: request.amountCents,
              product_data: {
                name: request.productName,
                description: request.description,
              },
            },
          },
        ],
        metadata: { ...request.metadata },
        payment_intent_data: {
          description: request.description,
          metadata: { ...request.metadata },
        },
        success_url: request.successUrl,
        cancel_url: request.cancelUrl,
      },
      { idempotencyKey: request.idempotencyKey },
    );
    return checkoutSummaryOf(session);
  }

  async getCheckout(id: string): Promise<CheckoutSummary> {
    return checkoutSummaryOf(await this.stripe.checkout.sessions.retrieve(id));
  }

  async refund(request: RefundRequest): Promise<RefundSummary> {
    const refund = await this.stripe.refunds.create(
      {
        payment_intent: request.paymentIntentId,
        amount: request.amountCents,
        metadata: { ...request.metadata },
      },
      { idempotencyKey: request.idempotencyKey },
    );
    return { id: refund.id, status: refundStatusOf(refund.status) };
  }

  async getRefund(id: string): Promise<RefundSummary> {
    const refund = await this.stripe.refunds.retrieve(id);
    return { id: refund.id, status: refundStatusOf(refund.status) };
  }

  verifyWebhook(rawBody: Buffer, signature: string): VerifiedEvent | null {
    let event: Stripe.Event;
    try {
      // Checks the HMAC and that the event is under five minutes old.
      event = this.stripe.webhooks.constructEvent(
        rawBody,
        signature,
        this.webhookSecret,
      );
    } catch {
      return null;
    }
    return {
      id: event.id,
      type: event.type,
      object: event.data.object as unknown as Record<string, unknown>,
      raw: event as unknown as Record<string, unknown>,
    };
  }
}
