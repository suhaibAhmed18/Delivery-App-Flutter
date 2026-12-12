import Stripe from 'stripe';

/**
 * A card authorisation for an order: a PaymentIntent with manual capture.
 * The card is held when the customer pays and charged only when the
 * restaurant accepts; a cancel or timeout before then releases the hold.
 */
export interface CardHold {
  readonly id: string;
  /** Stripe's PaymentIntent status, e.g. requires_capture or canceled. */
  readonly status: string;
  readonly amountCents: number;
  /** What could be captured now; the full amount once authorised. */
  readonly amountCapturableCents: number;
  /** Lower case, as Stripe writes it: 'usd'. */
  readonly currency: string;
  readonly metadata: Readonly<Record<string, string>>;
  /** For the app's PaymentSheet. Never logged or stored. */
  readonly clientSecret: string | null;
  /** When the card network drops an uncaptured hold. */
  readonly captureBefore: Date | null;
}

export interface HoldRequest {
  readonly amountCents: number;
  readonly description: string;
  readonly metadata: Readonly<Record<string, string>>;
  /** Same key, same PaymentIntent: a retry never makes a second hold. */
  readonly idempotencyKey: string;
}

export const CARD_HOLDS = Symbol('CardHolds');

/** What ordering needs from the card processor. */
export interface CardHolds {
  createHold(request: HoldRequest): Promise<CardHold>;
  getHold(id: string): Promise<CardHold>;
  /** Cancels the PaymentIntent; an authorised amount goes back to the card. */
  releaseHold(id: string, idempotencyKey: string): Promise<CardHold>;
}

export function cardHoldOf(intent: Stripe.PaymentIntent): CardHold {
  const charge = intent.latest_charge;
  const captureBefore =
    typeof charge === 'object' && charge !== null
      ? (charge.payment_method_details?.card?.capture_before ?? null)
      : null;
  return {
    id: intent.id,
    status: intent.status,
    amountCents: intent.amount,
    amountCapturableCents: intent.amount_capturable,
    currency: intent.currency,
    metadata: intent.metadata ?? {},
    clientSecret: intent.client_secret,
    captureBefore:
      captureBefore === null ? null : new Date(captureBefore * 1000),
  };
}

/** The real thing, on Stripe test mode until launch. */
export class StripeCardHolds implements CardHolds {
  private readonly stripe: Stripe;

  constructor(secretKey: string) {
    this.stripe = new Stripe(secretKey, {
      maxNetworkRetries: 2,
      timeout: 10_000,
      appInfo: { name: 'delivery-service' },
    });
  }

  async createHold(request: HoldRequest): Promise<CardHold> {
    const intent = await this.stripe.paymentIntents.create(
      {
        amount: request.amountCents,
        currency: 'usd',
        capture_method: 'manual',
        // Methods that support a hold and need no redirect: cards, with
        // Apple Pay and Google Pay where the app offers them.
        automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
        description: request.description,
        metadata: { ...request.metadata },
      },
      { idempotencyKey: request.idempotencyKey },
    );
    return cardHoldOf(intent);
  }

  async getHold(id: string): Promise<CardHold> {
    return cardHoldOf(
      await this.stripe.paymentIntents.retrieve(id, {
        expand: ['latest_charge'],
      }),
    );
  }

  async releaseHold(id: string, idempotencyKey: string): Promise<CardHold> {
    try {
      return cardHoldOf(
        await this.stripe.paymentIntents.cancel(
          id,
          { cancellation_reason: 'abandoned' },
          { idempotencyKey },
        ),
      );
    } catch (error) {
      // Already cancelled (by us before, or by Stripe): that is the goal.
      const current = await this.getHold(id);
      if (current.status === 'canceled') return current;
      throw error;
    }
  }
}
