import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  type JWK,
  SignJWT,
} from 'jose';
import Stripe from 'stripe';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import type { RoleGrant, RoleStore } from '../src/auth/roles.js';
import { TokenVerifier } from '../src/auth/token-verifier.js';
import { configureApp } from '../src/bootstrap.js';
import type { ApplicationRecord } from '../src/modules/onboarding/application-store.js';
import { ACTIVATION_PURPOSE } from '../src/modules/onboarding/onboarding.js';
import {
  type PaymentsGateway,
  StripeGateway,
} from '../src/payments/gateway.js';
import {
  FakeApplicationStore,
  FakeGateway,
  VALID_APPLICATION,
} from './onboarding-fakes.js';

const ISSUER = 'https://project.supabase.co/auth/v1';
const APPLICANT = '0f8fad5b-d9cb-469f-a165-70867728950e';
const ADMIN = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const WEBHOOK_SECRET = 'whsec_testsecret123';

let signingKey: CryptoKey;
let publicJwk: JWK;

beforeAll(async () => {
  const pair = await generateKeyPair('ES256');
  signingKey = pair.privateKey;
  publicJwk = { ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'ES256' };
});

const bearer = async (subject: string, aal: 'aal1' | 'aal2' = 'aal1') =>
  `Bearer ${await new SignJWT({ role: 'authenticated', aal, session_id: 's1' })
    .setProtectedHeader({ alg: 'ES256', kid: 'k1' })
    .setSubject(subject)
    .setIssuer(ISSUER)
    .setAudience('authenticated')
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(signingKey)}`;

class Roles implements RoleStore {
  readonly byUser = new Map<string, RoleGrant[]>([
    [ADMIN, [{ role: 'admin', storeId: null }]],
  ]);
  async rolesOf(userId: string): Promise<RoleGrant[]> {
    return this.byUser.get(userId) ?? [{ role: 'customer', storeId: null }];
  }
}

let app: NestExpressApplication;
let store: FakeApplicationStore;
let gateway: FakeGateway;
const http = () => request(app.getHttpServer() as App);

async function start(payments: PaymentsGateway | null) {
  const moduleRef = await Test.createTestingModule({
    imports: [
      AppModule.register({
        tokenVerifier: new TokenVerifier(
          createLocalJWKSet({ keys: [publicJwk] }),
          ISSUER,
        ),
        roleStore: new Roles(),
        homeReader: {
          home: async () => ({ deliverable: false, verticals: [], stores: [] }),
        },
        accountStore: { deleteCustomer: async () => 'deleted' },
        applicationStore: store,
        onboardingPayments: payments && {
          gateway: payments,
          activationFeeCents: 19_900,
          websiteUrl: new URL('http://127.0.0.1:3001'),
        },
      }),
    ],
  }).compile();
  app = moduleRef.createNestApplication<NestExpressApplication>({
    logger: false,
  });
  configureApp(app, { trustProxyHops: 0 });
  await app.init();
}

beforeEach(() => {
  store = new FakeApplicationStore();
  gateway = new FakeGateway();
});

afterEach(async () => {
  await app?.close();
});

describe('a restaurant applying (e2e)', () => {
  beforeEach(() => start(gateway));

  it('needs a sign-in', () =>
    http().get('/v1/merchant/application').expect(401));

  it('shows no application and the fee before applying', async () => {
    await http()
      .get('/v1/merchant/application')
      .set('Authorization', await bearer(APPLICANT))
      .expect(200)
      .expect({ application: null, activationFeeCents: 19_900 });
  });

  it('applies, pays and confirms', async () => {
    const auth = await bearer(APPLICANT);
    const created = await http()
      .post('/v1/merchant/application')
      .set('Authorization', auth)
      .send(VALID_APPLICATION)
      .expect(201);
    expect(created.body.application.state).toBe('awaiting_payment');

    const checkout = await http()
      .post('/v1/merchant/application/checkout')
      .set('Authorization', auth)
      .expect(200);
    expect(checkout.body.checkoutUrl).toMatch(
      /^https:\/\/checkout\.stripe\.com\//,
    );

    gateway.pay(
      store.rows.get(created.body.application.merchantId)!.checkoutSessionId!,
    );
    const confirmed = await http()
      .post('/v1/merchant/application/confirm')
      .set('Authorization', auth)
      .expect(200);
    expect(confirmed.body.application.state).toBe('in_review');
  });

  it('names the wrong fields and nothing else', async () => {
    const res = await http()
      .post('/v1/merchant/application')
      .set('Authorization', await bearer(APPLICANT))
      .send({ ...VALID_APPLICATION, postalCode: 'ABCDE' })
      .expect(400);
    expect(res.body).toEqual({ code: 'bad_request', fields: ['postalCode'] });
  });

  it('refuses a second open application', async () => {
    const auth = await bearer(APPLICANT);
    await http()
      .post('/v1/merchant/application')
      .set('Authorization', auth)
      .send(VALID_APPLICATION)
      .expect(201);
    await http()
      .post('/v1/merchant/application')
      .set('Authorization', auth)
      .send(VALID_APPLICATION)
      .expect(409)
      .expect({ code: 'already_applied' });
  });

  it('has nothing to pay for without an application', async () =>
    http()
      .post('/v1/merchant/application/checkout')
      .set('Authorization', await bearer(APPLICANT))
      .expect(404)
      .expect({ code: 'not_found' }));
});

describe('payments not set up (e2e)', () => {
  beforeEach(() => start(null));

  it('still takes applications, and says payment is unavailable', async () => {
    const auth = await bearer(APPLICANT);
    await http()
      .get('/v1/merchant/application')
      .set('Authorization', auth)
      .expect(200)
      .expect({ application: null, activationFeeCents: null });
    await http()
      .post('/v1/merchant/application')
      .set('Authorization', auth)
      .send(VALID_APPLICATION)
      .expect(201);
    await http()
      .post('/v1/merchant/application/checkout')
      .set('Authorization', auth)
      .expect(503)
      .expect({ code: 'payment_unavailable' });
  });
});

describe('the operations team reviewing (e2e)', () => {
  beforeEach(() => start(gateway));

  async function paidApplication(): Promise<string> {
    const auth = await bearer(APPLICANT);
    const res = await http()
      .post('/v1/merchant/application')
      .set('Authorization', auth)
      .send(VALID_APPLICATION);
    const merchantId = res.body.application.merchantId as string;
    await http()
      .post('/v1/merchant/application/checkout')
      .set('Authorization', auth);
    gateway.pay(store.rows.get(merchantId)!.checkoutSessionId!);
    await http()
      .post('/v1/merchant/application/confirm')
      .set('Authorization', auth);
    return merchantId;
  }

  it('keeps restaurants and customers out', async () => {
    const merchantId = await paidApplication();
    await http()
      .get('/v1/admin/applications')
      .set('Authorization', await bearer(APPLICANT))
      .expect(403)
      .expect({ code: 'forbidden' });
    await http()
      .post(`/v1/admin/applications/${merchantId}/approve`)
      .set('Authorization', await bearer(APPLICANT))
      .expect(403);
    expect(store.rows.get(merchantId)!.state).toBe('in_review');
  });

  it('asks an admin for the second factor', async () =>
    http()
      .get('/v1/admin/applications')
      .set('Authorization', await bearer(ADMIN, 'aal1'))
      .expect(403)
      .expect({ code: 'mfa_required' }));

  it('lists by state and approves', async () => {
    const merchantId = await paidApplication();
    const auth = await bearer(ADMIN, 'aal2');
    const list = await http()
      .get('/v1/admin/applications?state=in_review')
      .set('Authorization', auth)
      .expect(200);
    expect(
      list.body.applications.map((a: { merchantId: string }) => a.merchantId),
    ).toEqual([merchantId]);
    await http()
      .get('/v1/admin/applications?state=bogus')
      .set('Authorization', auth)
      .expect(400);

    const approved = await http()
      .post(`/v1/admin/applications/${merchantId}/approve`)
      .set('Authorization', auth)
      .expect(200);
    expect(approved.body.application.state).toBe('approved');
    expect(store.roles).toHaveLength(1);
  });

  it('declines with a reason and refunds', async () => {
    const merchantId = await paidApplication();
    const auth = await bearer(ADMIN, 'aal2');
    await http()
      .post(`/v1/admin/applications/${merchantId}/decline`)
      .set('Authorization', auth)
      .send({ reason: 'x' })
      .expect(400)
      .expect({ code: 'bad_request', fields: ['reason'] });
    const declined = await http()
      .post(`/v1/admin/applications/${merchantId}/decline`)
      .set('Authorization', auth)
      .send({ reason: 'We do not deliver to your area yet.' })
      .expect(200);
    expect(declined.body.application).toMatchObject({
      state: 'declined',
      refundStatus: 'succeeded',
    });
    expect(gateway.refunds).toHaveLength(1);
  });

  it('refuses ids that are not ids', async () =>
    http()
      .post('/v1/admin/applications/1%20or%201=1/approve')
      .set('Authorization', await bearer(ADMIN, 'aal2'))
      .expect(400));
});

describe('the Stripe webhook (e2e)', () => {
  const stripeGateway = new StripeGateway('sk_test_notused', WEBHOOK_SECRET);

  beforeEach(() => start(stripeGateway));

  const send = (payload: string, signature?: string) => {
    const req = http()
      .post('/v1/webhooks/stripe')
      .set('Content-Type', 'application/json');
    if (signature !== undefined) req.set('Stripe-Signature', signature);
    return req.send(payload);
  };

  const signed = (payload: string, secret = WEBHOOK_SECRET) =>
    Stripe.webhooks.generateTestHeaderString({ payload, secret });

  it('takes a correctly signed event without a sign-in', async () => {
    const payload = JSON.stringify({
      id: 'evt_1',
      object: 'event',
      type: 'customer.created',
      data: { object: { id: 'cus_1', metadata: {} } },
    });
    await send(payload, signed(payload)).expect(200).expect({ received: true });
    expect(store.events.get('evt_1')).toBe(true);
  });

  it('counts a signed checkout completion', async () => {
    const created = (await store.create(APPLICANT, {
      ...VALID_APPLICATION,
      phone: '+15125550142',
      cuisine: 'Italian',
      state: 'TX',
      timeZone: 'America/Chicago',
    })) as ApplicationRecord;
    await store.setCheckout(created.merchantId, 'cs_test_abc', 19_900);
    const payload = JSON.stringify({
      id: 'evt_2',
      object: 'event',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_abc',
          object: 'checkout.session',
          status: 'complete',
          payment_status: 'paid',
          payment_intent: 'pi_abc',
          amount_total: 19_900,
          currency: 'usd',
          metadata: {
            purpose: ACTIVATION_PURPOSE,
            merchant_id: created.merchantId,
          },
        },
      },
    });
    await send(payload, signed(payload)).expect(200);
    expect(store.rows.get(created.merchantId)!.state).toBe('in_review');
  });

  it.each<[string, (payload: string) => string | undefined]>([
    ['no signature', () => undefined],
    ['a signature made with another secret', (p) => signed(p, 'whsec_wrong')],
    ['a signature for other bytes', (p) => signed(`${p} `)],
    ['a malformed signature', () => 't=1,v1=zz'],
  ])('refuses an event with %s', async (_, sign) => {
    const payload = JSON.stringify({
      id: 'evt_x',
      type: 'checkout.session.completed',
      data: { object: {} },
    });
    await send(payload, sign(payload))
      .expect(400)
      .expect({ code: 'bad_request' });
    expect(store.events.size).toBe(0);
  });

  it('refuses an old event, so a captured one cannot be replayed', async () => {
    const payload = JSON.stringify({
      id: 'evt_old',
      type: 'customer.created',
      data: { object: {} },
    });
    const old = Stripe.webhooks.generateTestHeaderString({
      payload,
      secret: WEBHOOK_SECRET,
      timestamp: Math.floor(Date.now() / 1000) - 3600,
    });
    await send(payload, old).expect(400);
  });

  it('refuses an oversized body', async () => {
    const payload = JSON.stringify({ pad: 'x'.repeat(300 * 1024) });
    await send(payload, signed(payload)).expect(413);
  });

  it('is not slowed by the rate limit', async () => {
    const payload = JSON.stringify({
      id: 'evt_rl',
      type: 'customer.created',
      data: { object: {} },
    });
    const res = await send(payload, signed(payload));
    expect(res.headers['x-ratelimit-limit']).toBeUndefined();
  });
});

describe('the Stripe webhook without payments (e2e)', () => {
  beforeEach(() => start(null));

  it('asks Stripe to retry later', () =>
    http()
      .post('/v1/webhooks/stripe')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', 't=1,v1=abc')
      .send('{}')
      .expect(503));
});
