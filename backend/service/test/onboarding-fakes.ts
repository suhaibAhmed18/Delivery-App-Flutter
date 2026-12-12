import type {
  CheckoutRequest,
  CheckoutSummary,
  PaymentsGateway,
  RefundRequest,
  RefundStatus,
  RefundSummary,
  VerifiedEvent,
} from '../src/payments/gateway.js';
import type { ApplicationInput } from '../src/modules/onboarding/application.js';
import type {
  ApplicationRecord,
  ApplicationStore,
  DecisionOutcome,
  MarkPaidOutcome,
  PaymentProof,
} from '../src/modules/onboarding/application-store.js';

export const VALID_APPLICATION = {
  restaurantName: 'Osteria Lucia',
  legalName: 'Lucia Hospitality LLC',
  contactName: 'Lucia Romano',
  phone: '(512) 555-0142',
  cuisine: 'Italian',
  addressLine1: '100 Congress Ave',
  addressLine2: 'Suite 200',
  city: 'Austin',
  state: 'TX',
  postalCode: '78701',
  timeZone: 'America/Chicago',
};

let counter = 0;
const nextId = () => {
  counter += 1;
  return `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`;
};

/**
 * The application store in memory, with the same rules as the SQL one.
 * The database tests prove the SQL version keeps them.
 */
export class FakeApplicationStore implements ApplicationStore {
  readonly rows = new Map<string, ApplicationRecord>();
  readonly roles: { userId: string; storeId: string }[] = [];
  readonly events = new Map<string, boolean>();
  fail = false;

  private all() {
    return [...this.rows.values()].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
  }

  private set(merchantId: string, change: Partial<ApplicationRecord>) {
    const row = this.rows.get(merchantId)!;
    this.rows.set(merchantId, { ...row, ...change });
  }

  async forApplicant(userId: string) {
    if (this.fail) throw new Error('connection refused');
    return this.all().find((r) => r.applicantId === userId) ?? null;
  }

  async byMerchant(merchantId: string) {
    return this.rows.get(merchantId) ?? null;
  }

  async list(state: ApplicationRecord['state'] | null) {
    return this.all().filter((r) => state === null || r.state === state);
  }

  async create(userId: string, input: ApplicationInput) {
    if (
      this.all().some((r) => r.applicantId === userId && r.state !== 'declined')
    ) {
      return 'already_applied' as const;
    }
    const merchantId = nextId();
    const record: ApplicationRecord = {
      merchantId,
      storeId: nextId(),
      applicantId: userId,
      state: 'awaiting_payment',
      restaurantName: input.restaurantName,
      legalName: input.legalName,
      contactName: input.contactName,
      phone: input.phone,
      cuisine: input.cuisine,
      address: {
        line1: input.addressLine1,
        line2: input.addressLine2,
        city: input.city,
        state: input.state,
        postalCode: input.postalCode,
      },
      timeZone: input.timeZone,
      feeCents: null,
      paidAt: null,
      decidedAt: null,
      declineReason: null,
      refundStatus: null,
      createdAt: new Date(Date.now() + counter).toISOString(),
      checkoutSessionId: null,
      paymentIntentId: null,
      refundId: null,
    };
    this.rows.set(merchantId, record);
    return record;
  }

  async setCheckout(merchantId: string, sessionId: string, feeCents: number) {
    const row = this.rows.get(merchantId);
    if (row?.state !== 'awaiting_payment') return false;
    this.set(merchantId, { checkoutSessionId: sessionId, feeCents });
    return true;
  }

  async markPaid(
    merchantId: string,
    proof: PaymentProof,
  ): Promise<MarkPaidOutcome> {
    const row = this.rows.get(merchantId);
    if (!row) return 'not_found';
    if (row.paymentIntentId === proof.paymentIntentId) return 'already_paid';
    if (row.paymentIntentId !== null || row.feeCents !== proof.amountCents) {
      return 'unexpected';
    }
    const paid = {
      paidAt: new Date().toISOString(),
      checkoutSessionId: proof.checkoutSessionId,
      paymentIntentId: proof.paymentIntentId,
    };
    if (row.state === 'declined') {
      this.set(merchantId, { ...paid, refundStatus: 'pending' });
      return 'refund_due';
    }
    if (row.state !== 'awaiting_payment') return 'unexpected';
    this.set(merchantId, { ...paid, state: 'in_review' });
    return 'paid';
  }

  async approve(merchantId: string): Promise<DecisionOutcome> {
    const row = this.rows.get(merchantId);
    if (!row) return 'not_found';
    if (row.state !== 'in_review') return 'invalid_state';
    this.set(merchantId, {
      state: 'approved',
      decidedAt: new Date().toISOString(),
    });
    this.roles.push({ userId: row.applicantId, storeId: row.storeId });
    return 'done';
  }

  async decline(
    merchantId: string,
    _adminId: string,
    reason: string,
  ): Promise<DecisionOutcome> {
    const row = this.rows.get(merchantId);
    if (!row) return 'not_found';
    if (row.state !== 'in_review' && row.state !== 'awaiting_payment') {
      return 'invalid_state';
    }
    this.set(merchantId, {
      state: 'declined',
      decidedAt: new Date().toISOString(),
      declineReason: reason,
      refundStatus: row.paidAt ? 'pending' : null,
    });
    return 'done';
  }

  async recordRefund(
    merchantId: string,
    refundId: string,
    status: RefundStatus,
  ) {
    const row = this.rows.get(merchantId);
    if (
      !row ||
      row.refundStatus === null ||
      (row.refundId !== null && row.refundId !== refundId) ||
      row.refundStatus === 'succeeded' ||
      (row.refundStatus === 'failed' && status === 'pending')
    ) {
      return;
    }
    this.set(merchantId, { refundId, refundStatus: status });
  }

  async receiveWebhook(eventId: string) {
    const processed = this.events.get(eventId);
    if (processed === undefined) this.events.set(eventId, false);
    return processed !== true;
  }

  async webhookProcessed(eventId: string) {
    this.events.set(eventId, true);
  }
}

/** Stripe in memory: sessions, refunds and signed events. */
export class FakeGateway implements PaymentsGateway {
  readonly sessions = new Map<string, CheckoutSummary>();
  readonly created: CheckoutRequest[] = [];
  readonly refunds: (RefundRequest & { id: string })[] = [];
  refundStatus: RefundStatus = 'succeeded';
  failRefunds = false;
  failCalls = false;
  /** Signed events the next verifyWebhook call returns, by signature. */
  readonly signed = new Map<string, VerifiedEvent>();

  async createCheckout(request: CheckoutRequest): Promise<CheckoutSummary> {
    if (this.failCalls) throw new Error('Stripe is unreachable');
    this.created.push(request);
    // Stripe answers a repeated idempotency key with the same session.
    const existing = [...this.sessions.values()].find(
      (s) => s.metadata.idempotency_key === request.idempotencyKey,
    );
    if (existing) return existing;
    const id = `cs_test_${this.sessions.size + 1}`;
    const session: CheckoutSummary = {
      id,
      url: `https://checkout.stripe.com/c/pay/${id}`,
      status: 'open',
      paid: false,
      paymentIntentId: null,
      amountCents: request.amountCents,
      currency: 'usd',
      metadata: {
        ...request.metadata,
        idempotency_key: request.idempotencyKey,
      },
    };
    this.sessions.set(id, session);
    return session;
  }

  async getCheckout(id: string): Promise<CheckoutSummary> {
    if (this.failCalls) throw new Error('Stripe is unreachable');
    const session = this.sessions.get(id);
    if (!session) throw new Error(`No such checkout.session: ${id}`);
    return session;
  }

  /** The payer completes the page. */
  pay(id: string, change: Partial<CheckoutSummary> = {}): CheckoutSummary {
    const session = this.sessions.get(id)!;
    const paid: CheckoutSummary = {
      ...session,
      url: null,
      status: 'complete',
      paid: true,
      paymentIntentId: `pi_${id.replace(/\W/g, '')}`,
      ...change,
    };
    this.sessions.set(id, paid);
    return paid;
  }

  expire(id: string): void {
    const session = this.sessions.get(id)!;
    this.sessions.set(id, { ...session, url: null, status: 'expired' });
  }

  async refund(request: RefundRequest): Promise<RefundSummary> {
    if (this.failRefunds || this.failCalls) throw new Error('Stripe is down');
    const existing = this.refunds.find(
      (r) => r.idempotencyKey === request.idempotencyKey,
    );
    if (existing) return { id: existing.id, status: this.refundStatus };
    const id = `re_test${this.refunds.length + 1}`;
    this.refunds.push({ ...request, id });
    return { id, status: this.refundStatus };
  }

  async getRefund(id: string): Promise<RefundSummary> {
    return { id, status: this.refundStatus };
  }

  verifyWebhook(_body: Buffer, signature: string): VerifiedEvent | null {
    return this.signed.get(signature) ?? null;
  }
}
