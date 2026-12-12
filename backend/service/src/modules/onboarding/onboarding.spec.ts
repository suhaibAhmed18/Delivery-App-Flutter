import {
  FakeApplicationStore,
  FakeGateway,
  VALID_APPLICATION,
} from '../../../test/onboarding-fakes.js';
import { ApiError } from '../../errors.js';
import { ACTIVATION_PURPOSE, Onboarding } from './onboarding.js';

const APPLICANT = '0f8fad5b-d9cb-469f-a165-70867728950e';
const ADMIN = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const FEE = 19_900;

let store: FakeApplicationStore;
let gateway: FakeGateway;
let onboarding: Onboarding;

beforeEach(() => {
  store = new FakeApplicationStore();
  gateway = new FakeGateway();
  onboarding = new Onboarding(store, {
    gateway,
    activationFeeCents: FEE,
    websiteUrl: new URL('https://partners.example.com'),
  });
});

const codeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ApiError) return error.code;
    throw error;
  }
  throw new Error('Expected a refusal');
};

async function applyAndOpenCheckout() {
  const application = await onboarding.apply(APPLICANT, VALID_APPLICATION);
  const { checkoutUrl } = await onboarding.checkout(APPLICANT);
  const sessionId = store.rows.get(application.merchantId)!.checkoutSessionId!;
  return { merchantId: application.merchantId, checkoutUrl, sessionId };
}

/** A signed checkout.session.completed event for this session. */
function completedEvent(sessionId: string, id = `evt_${sessionId}`) {
  const session = gateway.sessions.get(sessionId)!;
  return {
    id,
    type: 'checkout.session.completed',
    object: {
      id: session.id,
      object: 'checkout.session',
      status: session.status,
      payment_status: session.paid ? 'paid' : 'unpaid',
      payment_intent: session.paymentIntentId,
      amount_total: session.amountCents,
      currency: session.currency,
      metadata: session.metadata,
    },
    raw: { id },
  };
}

describe('applying', () => {
  it('starts awaiting payment, with nothing priced yet', async () => {
    const application = await onboarding.apply(APPLICANT, VALID_APPLICATION);
    expect(application).toMatchObject({
      state: 'awaiting_payment',
      restaurantName: 'Osteria Lucia',
      phone: '+15125550142',
      feeCents: null,
    });
    // Internal ids stay on the server.
    expect(application).not.toHaveProperty('checkoutSessionId');
    expect(application).not.toHaveProperty('applicantId');
  });

  it('names the wrong fields', async () => {
    const error = await onboarding
      .apply(APPLICANT, { ...VALID_APPLICATION, phone: 'x' })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).fields).toEqual(['phone']);
  });

  it('allows one open application per person', async () => {
    await onboarding.apply(APPLICANT, VALID_APPLICATION);
    expect(await codeOf(onboarding.apply(APPLICANT, VALID_APPLICATION))).toBe(
      'already_applied',
    );
  });
});

describe('paying the activation fee', () => {
  it('opens a Stripe Checkout page for the configured fee', async () => {
    const { checkoutUrl, sessionId, merchantId } = await applyAndOpenCheckout();
    expect(checkoutUrl).toBe(`https://checkout.stripe.com/c/pay/${sessionId}`);
    expect(gateway.created).toHaveLength(1);
    expect(gateway.created[0]).toMatchObject({
      amountCents: FEE,
      metadata: { purpose: ACTIVATION_PURPOSE, merchant_id: merchantId },
      successUrl: 'https://partners.example.com/restaurant/paid',
      cancelUrl: 'https://partners.example.com/restaurant',
      idempotencyKey: `onboarding:${merchantId}:checkout:${FEE}:first`,
    });
    expect(store.rows.get(merchantId)!.feeCents).toBe(FEE);
  });

  it('reuses an open page instead of making a second', async () => {
    const first = await applyAndOpenCheckout();
    const again = await onboarding.checkout(APPLICANT);
    expect(again.checkoutUrl).toBe(first.checkoutUrl);
    expect(gateway.created).toHaveLength(1);
  });

  it('replaces an expired page with a new one', async () => {
    const first = await applyAndOpenCheckout();
    gateway.expire(first.sessionId);
    const again = await onboarding.checkout(APPLICANT);
    expect(again.checkoutUrl).not.toBe(first.checkoutUrl);
    expect(gateway.created[1]!.idempotencyKey).toBe(
      `onboarding:${first.merchantId}:checkout:${FEE}:${first.sessionId}`,
    );
  });

  it('moves to review when the return page confirms the payment', async () => {
    const { sessionId } = await applyAndOpenCheckout();
    gateway.pay(sessionId);
    const application = await onboarding.confirm(APPLICANT);
    expect(application.state).toBe('in_review');
    expect(application.paidAt).not.toBeNull();
  });

  it('does not count an unpaid page as paid', async () => {
    await applyAndOpenCheckout();
    expect((await onboarding.confirm(APPLICANT)).state).toBe(
      'awaiting_payment',
    );
  });

  it('counts a payment found when asking for the page again', async () => {
    const { sessionId } = await applyAndOpenCheckout();
    gateway.pay(sessionId);
    const again = await onboarding.checkout(APPLICANT);
    expect(again).toMatchObject({
      checkoutUrl: null,
      application: { state: 'in_review' },
    });
  });

  it('refuses to open a page once paid', async () => {
    const { sessionId } = await applyAndOpenCheckout();
    gateway.pay(sessionId);
    await onboarding.confirm(APPLICANT);
    expect(await codeOf(onboarding.checkout(APPLICANT))).toBe('not_allowed');
  });

  it('says payments are unavailable when Stripe cannot be reached', async () => {
    await onboarding.apply(APPLICANT, VALID_APPLICATION);
    gateway.failCalls = true;
    expect(await codeOf(onboarding.checkout(APPLICANT))).toBe(
      'payment_unavailable',
    );
  });

  it('says payments are unavailable when Stripe is not set up', async () => {
    const offline = new Onboarding(store, null);
    await offline.apply(APPLICANT, VALID_APPLICATION);
    expect(offline.activationFeeCents).toBeNull();
    expect(await codeOf(offline.checkout(APPLICANT))).toBe(
      'payment_unavailable',
    );
  });
});

describe('the Stripe webhook', () => {
  it('counts a completed checkout once, however often it is sent', async () => {
    const { sessionId, merchantId } = await applyAndOpenCheckout();
    gateway.pay(sessionId);
    const event = completedEvent(sessionId);
    await onboarding.handleEvent(event);
    await onboarding.handleEvent(event);
    expect(store.rows.get(merchantId)!.state).toBe('in_review');
    expect(store.events.get(event.id)).toBe(true);
    expect(gateway.refunds).toHaveLength(0);
  });

  it('agrees with the return page: the second to arrive changes nothing', async () => {
    const { sessionId, merchantId } = await applyAndOpenCheckout();
    gateway.pay(sessionId);
    await onboarding.confirm(APPLICANT);
    await onboarding.handleEvent(completedEvent(sessionId));
    expect(store.rows.get(merchantId)!.state).toBe('in_review');
    expect(gateway.refunds).toHaveLength(0);
  });

  it('ignores events that are not ours', async () => {
    await onboarding.handleEvent({
      id: 'evt_other',
      type: 'checkout.session.completed',
      object: { metadata: { purpose: 'something_else' } },
      raw: {},
    });
    expect(store.events.get('evt_other')).toBe(true);
    expect(gateway.refunds).toHaveLength(0);
  });

  it('refunds a payment for an application declined while its page was open', async () => {
    const { sessionId, merchantId } = await applyAndOpenCheckout();
    await onboarding.decline(merchantId, ADMIN, 'We do not deliver there yet.');
    gateway.pay(sessionId);
    await onboarding.handleEvent(completedEvent(sessionId));
    const row = store.rows.get(merchantId)!;
    expect(row).toMatchObject({ state: 'declined', refundStatus: 'succeeded' });
    expect(gateway.refunds).toEqual([
      expect.objectContaining({
        amountCents: FEE,
        idempotencyKey: `onboarding:refund:${row.paymentIntentId}`,
      }),
    ]);
  });

  it('refunds a payment of the wrong amount instead of counting it', async () => {
    const { sessionId, merchantId } = await applyAndOpenCheckout();
    gateway.pay(sessionId, { amountCents: 100 });
    await onboarding.handleEvent(completedEvent(sessionId));
    expect(store.rows.get(merchantId)!.state).toBe('awaiting_payment');
    expect(gateway.refunds).toEqual([
      expect.objectContaining({ amountCents: 100 }),
    ]);
  });

  it('refunds a payment in another currency', async () => {
    const { sessionId, merchantId } = await applyAndOpenCheckout();
    gateway.pay(sessionId, { currency: 'eur' });
    await onboarding.handleEvent(completedEvent(sessionId));
    expect(store.rows.get(merchantId)!.state).toBe('awaiting_payment');
    expect(gateway.refunds).toHaveLength(1);
  });

  it('processes an event again when it failed part-way', async () => {
    const { sessionId, merchantId } = await applyAndOpenCheckout();
    await onboarding.decline(merchantId, ADMIN, 'We do not deliver there yet.');
    gateway.pay(sessionId);
    gateway.failRefunds = true;
    const event = completedEvent(sessionId);
    await expect(onboarding.handleEvent(event)).rejects.toThrow();
    expect(store.events.get(event.id)).toBe(false);
    gateway.failRefunds = false;
    await onboarding.handleEvent(event); // Stripe's retry.
    expect(store.rows.get(merchantId)!.refundStatus).toBe('succeeded');
    expect(gateway.refunds).toHaveLength(1);
  });

  it('records refund updates for our refunds', async () => {
    const { sessionId, merchantId } = await applyAndOpenCheckout();
    gateway.pay(sessionId);
    await onboarding.confirm(APPLICANT);
    gateway.refundStatus = 'pending';
    await onboarding.decline(merchantId, ADMIN, 'We do not deliver there yet.');
    const refundId = store.rows.get(merchantId)!.refundId!;
    await onboarding.handleEvent({
      id: 'evt_refund',
      type: 'refund.updated',
      object: {
        id: refundId,
        status: 'succeeded',
        metadata: { purpose: ACTIVATION_PURPOSE, merchant_id: merchantId },
      },
      raw: {},
    });
    expect(store.rows.get(merchantId)!.refundStatus).toBe('succeeded');
  });
});

describe('review', () => {
  async function paid() {
    const { sessionId, merchantId } = await applyAndOpenCheckout();
    gateway.pay(sessionId);
    await onboarding.confirm(APPLICANT);
    return merchantId;
  }

  it('approval grants the restaurant panel', async () => {
    const merchantId = await paid();
    const application = await onboarding.approve(merchantId, ADMIN);
    expect(application.state).toBe('approved');
    expect(store.roles).toEqual([
      { userId: APPLICANT, storeId: store.rows.get(merchantId)!.storeId },
    ]);
  });

  it('only paid applications can be approved', async () => {
    const { merchantId } = await applyAndOpenCheckout();
    expect(await codeOf(onboarding.approve(merchantId, ADMIN))).toBe(
      'not_allowed',
    );
  });

  it('declining a paid application refunds the fee in full', async () => {
    const merchantId = await paid();
    const application = await onboarding.decline(
      merchantId,
      ADMIN,
      'We do not deliver there yet.',
    );
    expect(application).toMatchObject({
      state: 'declined',
      declineReason: 'We do not deliver there yet.',
      refundStatus: 'succeeded',
    });
    expect(gateway.refunds).toHaveLength(1);
    expect(gateway.refunds[0]!.amountCents).toBe(FEE);
  });

  it('declining an unpaid application refunds nothing', async () => {
    const { merchantId } = await applyAndOpenCheckout();
    const application = await onboarding.decline(
      merchantId,
      ADMIN,
      'Incomplete details.',
    );
    expect(application.refundStatus).toBeNull();
    expect(gateway.refunds).toHaveLength(0);
  });

  it('keeps a refund owed when Stripe fails, and it can be retried once', async () => {
    const merchantId = await paid();
    gateway.failRefunds = true;
    const declined = await onboarding.decline(
      merchantId,
      ADMIN,
      'We do not deliver there yet.',
    );
    expect(declined.refundStatus).toBe('pending');
    expect(gateway.refunds).toHaveLength(0);

    gateway.failRefunds = false;
    const retried = await onboarding.retryRefund(merchantId);
    expect(retried.refundStatus).toBe('succeeded');
    await onboarding.retryRefund(merchantId).catch(() => undefined);
    expect(gateway.refunds).toHaveLength(1);
  });

  it('a decided application cannot be decided again', async () => {
    const merchantId = await paid();
    await onboarding.approve(merchantId, ADMIN);
    expect(
      await codeOf(onboarding.decline(merchantId, ADMIN, 'Changed our mind.')),
    ).toBe('not_allowed');
    expect(await codeOf(onboarding.approve(merchantId, ADMIN))).toBe(
      'not_allowed',
    );
  });

  it('a declined restaurant may apply again', async () => {
    const merchantId = await paid();
    await onboarding.decline(merchantId, ADMIN, 'Incomplete details.');
    const again = await onboarding.apply(APPLICANT, VALID_APPLICATION);
    expect(again.state).toBe('awaiting_payment');
    expect((await onboarding.mine(APPLICANT))!.merchantId).toBe(
      again.merchantId,
    );
  });
});
