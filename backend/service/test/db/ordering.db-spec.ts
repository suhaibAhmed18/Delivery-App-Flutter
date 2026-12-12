import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  type JWK,
  SignJWT,
} from 'jose';
import pg from 'pg';
import Stripe from 'stripe';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import type { RoleGrant, RoleStore } from '../../src/auth/roles.js';
import { TokenVerifier } from '../../src/auth/token-verifier.js';
import { configureApp } from '../../src/bootstrap.js';
import { Database } from '../../src/db/database.js';
import { PgAddressStore } from '../../src/modules/addresses/pg-address-store.js';
import { PgMenuReader } from '../../src/modules/browse/pg-menu-reader.js';
import { PgApplicationStore } from '../../src/modules/onboarding/application-store.js';
import { Checkout } from '../../src/modules/ordering/checkout.js';
import { orderingHandlers } from '../../src/modules/ordering/outbox-handlers.js';
import { PgCheckoutStore } from '../../src/modules/ordering/pg-checkout-store.js';
import type { CardHolds } from '../../src/payments/card-holds.js';
import { StripeGateway } from '../../src/payments/gateway.js';
import { OutboxWorker } from '../../src/platform/outbox.js';
import { FakeCardHolds, FakePlaces } from '../ordering-fakes.js';
import { createTestDatabase, type TestDatabase } from './harness.js';

// Ordering over HTTP against the real schema, seed and grants, with Stripe
// and the address lookup replaced by fakes.

const SEED = join(import.meta.dirname, '../../../supabase/seed.sql');
const ISSUER = 'https://project.supabase.co/auth/v1';
const WEBHOOK_SECRET = 'whsec_testsecret123';

const seed = (n: number) =>
  `5eed0000-0000-4000-8000-000000000${String(n).padStart(3, '0')}`;
const STORE = seed(201);
const ITEM = {
  tagliatelle: seed(401),
  tiramisu: seed(406),
  water: seed(407),
  wine: seed(408),
};
const OPTION = { large: seed(602), burrata: seed(604) };

const customer = (n: number) =>
  `00000000-0000-4000-8000-0000000c${String(n).padStart(4, '0')}`;
const C = Object.fromEntries(
  [
    'addresses',
    'other',
    'pins',
    'quotes',
    'create',
    'keys',
    'confirm',
    'race',
    'routing',
    'cancel',
    'unpaid',
    'expire',
    'lost',
    'stale',
    'halfMade',
    'retry',
    'history',
    'noStripe',
  ].map((name, i) => [name, customer(i + 1)]),
) as Record<string, string>;

/** Two Tagliatelle, large with burrata, and a water: $56.50 of food. */
const CART = [
  {
    itemId: ITEM.tagliatelle,
    quantity: 2,
    optionIds: [OPTION.large, OPTION.burrata],
  },
  { itemId: ITEM.water, quantity: 1, optionIds: [] },
];

let db: TestDatabase;
let admin: pg.Client;
let pool: pg.Pool;
let database: Database;
let signingKey: CryptoKey;
let publicJwk: JWK;
let holds: FakeCardHolds;
let places: FakePlaces;
let app: NestExpressApplication | undefined;
const tokens = new Map<string, string>();

class Roles implements RoleStore {
  async rolesOf(): Promise<RoleGrant[]> {
    return [{ role: 'customer', storeId: null }];
  }
}

beforeAll(async () => {
  db = await createTestDatabase();
  admin = new pg.Client({ connectionString: db.url });
  await admin.connect();
  await admin.query(readFileSync(SEED, 'utf8'));
  await admin.query(
    `insert into auth.users (id, email)
     select id::uuid, 'customer' || n || '@example.com'
       from unnest($1::text[]) with ordinality as t(id, n)`,
    [Object.values(C)],
  );
  // The service's own role, so its grants and policies are what is tested.
  pool = new pg.Pool({
    connectionString: db.url,
    options: '-c role=service_api',
    max: 6,
  });
  database = new Database(pool);
  const pair = await generateKeyPair('ES256');
  signingKey = pair.privateKey;
  publicJwk = { ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'ES256' };
  for (const id of Object.values(C)) tokens.set(id, await bearer(id));
  // One Stripe for the file, so release messages left by one test find
  // their PaymentIntent when a later test runs the worker.
  holds = new FakeCardHolds();
});

afterAll(async () => {
  await pool?.end();
  await admin?.end();
  await db?.drop();
});

/** A fresh app per test, so the per-route rate limits start from zero. */
async function start(cardHolds: CardHolds | null) {
  places = new FakePlaces();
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
        applicationStore: new PgApplicationStore(database),
        onboardingPayments: {
          gateway: new StripeGateway('sk_test_notused', WEBHOOK_SECRET),
          activationFeeCents: 19_900,
          websiteUrl: new URL('http://127.0.0.1:3001'),
        },
        ordering: {
          menuReader: new PgMenuReader(pool),
          addressStore: new PgAddressStore(pool),
          places,
          checkoutStore: new PgCheckoutStore(database),
          cardHolds,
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

afterEach(async () => {
  holds.failCalls = false;
  await app?.close();
  app = undefined;
});

const http = () => request(app!.getHttpServer() as App);

const bearer = async (subject: string) =>
  `Bearer ${await new SignJWT({
    role: 'authenticated',
    aal: 'aal1',
    session_id: 's1',
  })
    .setProtectedHeader({ alg: 'ES256', kid: 'k1' })
    .setSubject(subject)
    .setIssuer(ISSUER)
    .setAudience('authenticated')
    .setIssuedAt()
    .setExpirationTime('30m')
    .sign(signingKey)}`;

/** The customer's Authorization header, signed once in beforeAll. */
const tokenOf = (who: string) => tokens.get(who)!;

const one = async <T extends pg.QueryResultRow>(
  sql: string,
  params: unknown[] = [],
) => (await admin.query<T>(sql, params)).rows[0];

async function addAddress(
  who: string,
  placeId = FakePlaces.CONGRESS.placeId,
): Promise<string> {
  const res = await http()
    .post('/v1/me/addresses')
    .set('Authorization', tokenOf(who))
    .send({ placeId, line2: 'Apt 4', dropoff: 'leave_at_door' })
    .expect(201);
  return res.body.id as string;
}

async function quoteFor(who: string, addressId: string, lines = CART) {
  const res = await http()
    .post('/v1/quotes')
    .set('Authorization', tokenOf(who))
    .send({ storeId: STORE, addressId, lines })
    .expect(201);
  return res.body as { id: string; money: { totalCents: number } };
}

function createOrder(who: string, quoteId: string, key: string) {
  return http()
    .post('/v1/orders')
    .set('Authorization', tokenOf(who))
    .set('Idempotency-Key', key)
    .send({ quoteId });
}

/** An order awaiting payment, with its PaymentIntent. */
async function unpaidOrder(who: string) {
  const addressId = await addAddress(who);
  const quote = await quoteFor(who, addressId);
  const res = await createOrder(who, quote.id, `key-${randomUUID()}`).expect(
    201,
  );
  const orderId = res.body.order.id as string;
  const { intent_id } = await one<{ intent_id: string }>(
    `select intent_id from private.payments where order_id = $1`,
    [orderId],
  );
  return { orderId, intentId: intent_id, quote };
}

function confirm(who: string, orderId: string) {
  return http()
    .post(`/v1/orders/${orderId}/payment-confirmed`)
    .set('Authorization', tokenOf(who));
}

function webhook(
  type: string,
  object: Record<string, unknown>,
  eventId = `evt_${randomUUID().replaceAll('-', '')}`,
) {
  const payload = JSON.stringify({
    id: eventId,
    object: 'event',
    type,
    data: { object: { object: 'payment_intent', ...object } },
  });
  return http()
    .post('/v1/webhooks/stripe')
    .set('Content-Type', 'application/json')
    .set(
      'Stripe-Signature',
      Stripe.webhooks.generateTestHeaderString({
        payload,
        secret: WEBHOOK_SECRET,
      }),
    )
    .send(payload);
}

/** Makes the order's timers due and runs the worker once, as deployed. */
async function runTimers(orderId: string) {
  await admin.query(
    `update private.outbox set available_at = now()
      where payload->>'orderId' = $1 and processed_at is null`,
    [orderId],
  );
  const worker = new OutboxWorker(
    database,
    orderingHandlers(new Checkout(new PgCheckoutStore(database), holds)),
    { batchSize: 50, leaseSeconds: 60, maxAttempts: 8, idleMs: 10 },
  );
  await worker.runOnce();
}

const stateOf = async (orderId: string) =>
  one<{ state: string; status: string }>(
    `select o.state, p.status from public.orders o
       join private.payments p on p.order_id = o.id where o.id = $1`,
    [orderId],
  );

const placedEvents = async (orderId: string) =>
  (
    await one<{ n: number }>(
      `select count(*)::int as n from public.order_events
        where order_id = $1 and to_state = 'placed'`,
      [orderId],
    )
  ).n;

describe('menus and search (database)', () => {
  beforeEach(() => start(holds));

  it('serves the seeded menu without a sign-in, leaving out restricted items', async () => {
    const res = await http().get(`/v1/stores/${STORE}/menu`).expect(200);
    expect(res.body.store).toMatchObject({
      id: STORE,
      name: 'Osteria Lucia',
      isOpen: true,
      acceptingOrders: true,
    });
    expect(res.body.categories.map((c: { name: string }) => c.name)).toEqual([
      'Pasta',
      'Mains',
      'Dessert',
      'Drinks',
    ]);
    type Item = { id: string; isAvailable: boolean; modifierGroups: unknown[] };
    const items = (res.body.categories as { items: Item[] }[]).flatMap(
      (c) => c.items,
    );
    const byId = new Map(items.map((i) => [i.id, i]));
    expect(byId.has(ITEM.wine)).toBe(false);
    expect(byId.get(ITEM.tiramisu)!.isAvailable).toBe(false);
    expect(byId.get(ITEM.tagliatelle)!.modifierGroups).toHaveLength(2);
  });

  it('answers 404 for a store it does not know', async () => {
    await http()
      .get(`/v1/stores/${randomUUID()}/menu`)
      .expect(404)
      .expect({ code: 'not_found' });
  });

  it('finds dishes by name near a point', async () => {
    const res = await http()
      .get('/v1/search')
      .query({ q: 'tagliatelle', lat: 30.27, lng: -97.74 })
      .expect(200);
    expect(res.body.items).toEqual([
      expect.objectContaining({
        storeId: STORE,
        storeName: 'Osteria Lucia',
        itemId: ITEM.tagliatelle,
      }),
    ]);
    await http()
      .get('/v1/search')
      .query({ q: 'x', lat: 30.27, lng: -97.74 })
      .expect(400)
      .expect({ code: 'bad_request', fields: ['q'] });
  });
});

describe('the address book (database)', () => {
  beforeEach(() => start(holds));

  it('adds a looked-up address, then lists, changes and deletes it', async () => {
    const auth = tokenOf(C.addresses);
    const created = await http()
      .post('/v1/me/addresses')
      .set('Authorization', auth)
      .send({
        placeId: FakePlaces.CONGRESS.placeId,
        line2: 'Apt 4',
        instructions: 'Gate code 1234',
        dropoff: 'leave_at_door',
      })
      .expect(201);
    expect(created.body).toMatchObject({
      label: null,
      address: { ...FakePlaces.CONGRESS.address, line2: 'Apt 4' },
      location: FakePlaces.CONGRESS.location,
      instructions: 'Gate code 1234',
      dropoff: 'leave_at_door',
    });
    const id = created.body.id as string;

    const listed = await http()
      .get('/v1/me/addresses')
      .set('Authorization', auth)
      .expect(200);
    expect(listed.body.addresses.map((a: { id: string }) => a.id)).toEqual([
      id,
    ]);

    // Someone else's address does not exist for them.
    await http()
      .patch(`/v1/me/addresses/${id}`)
      .set('Authorization', tokenOf(C.other))
      .send({ label: 'Mine now' })
      .expect(404);

    const changed = await http()
      .patch(`/v1/me/addresses/${id}`)
      .set('Authorization', auth)
      .send({ label: 'Home', dropoff: 'hand_to_me' })
      .expect(200);
    expect(changed.body).toMatchObject({
      label: 'Home',
      dropoff: 'hand_to_me',
    });

    await http()
      .delete(`/v1/me/addresses/${id}`)
      .set('Authorization', auth)
      .expect(204);
    await http()
      .get('/v1/me/addresses')
      .set('Authorization', auth)
      .expect(200)
      .expect({ addresses: [] });
  });

  it('refuses addresses it cannot deliver to or locate', async () => {
    const auth = tokenOf(C.pins);
    const add = (body: Record<string, unknown>) =>
      http().post('/v1/me/addresses').set('Authorization', auth).send(body);
    await add({ placeId: FakePlaces.DALLAS.placeId })
      .expect(422)
      .expect({ code: 'out_of_delivery_area' });
    await add({ placeId: 'census:city' })
      .expect(422)
      .expect({ code: 'address_incomplete' });
    const { lat, lng } = FakePlaces.CONGRESS.location;
    // About 330 m north of the place: too far to be the same building.
    await add({
      placeId: FakePlaces.CONGRESS.placeId,
      pin: { lat: lat + 0.003, lng },
    })
      .expect(400)
      .expect({ code: 'bad_request', fields: ['pin'] });
    // About 30 m: the courier's pin moves, the postal address stays.
    const moved = await add({
      placeId: FakePlaces.CONGRESS.placeId,
      pin: { lat: lat + 0.0003, lng },
    }).expect(201);
    expect(moved.body.location).toEqual({ lat: lat + 0.0003, lng });
  });

  it('looks addresses up, and says so when the lookup is down', async () => {
    const auth = tokenOf(C.pins);
    const sessionToken = randomUUID();
    const found = await http()
      .get('/v1/places/autocomplete')
      .set('Authorization', auth)
      .query({ input: '1100 Congress', sessionToken })
      .expect(200);
    expect(found.body.suggestions).toEqual([
      {
        placeId: 'census:congress',
        primaryText: '1100 Congress Ave',
        secondaryText: 'Austin, TX 78701',
      },
    ]);
    await http()
      .get('/v1/places/census:congress')
      .set('Authorization', auth)
      .query({ sessionToken })
      .expect(200)
      .expect(FakePlaces.CONGRESS);
    places.down = true;
    await http()
      .get('/v1/places/autocomplete')
      .set('Authorization', auth)
      .query({ input: '1100 Congress', sessionToken })
      .expect(503);
  });
});

describe('quotes (database)', () => {
  beforeEach(() => start(holds));

  it('prices the cart from the database, with the zone fees and tax', async () => {
    const addressId = await addAddress(C.quotes);
    const before = Date.now();
    const res = await http()
      .post('/v1/quotes')
      .set('Authorization', tokenOf(C.quotes))
      .send({ storeId: STORE, addressId, lines: CART })
      .expect(201);
    // $53 of pasta and $3.50 of water; 10% service; 8.25% tax on the food.
    expect(res.body.money).toEqual({
      currency: 'USD',
      subtotalCents: 5650,
      deliveryFeeCents: 299,
      serviceFeeCents: 565,
      smallOrderFeeCents: 0,
      taxCents: 466,
      tipCents: 0,
      totalCents: 6980,
    });
    expect(res.body.lines[0]).toMatchObject({
      name: 'Tagliatelle al ragù',
      quantity: 2,
      lineTotalCents: 5300,
    });
    expect(res.body.lines[0].options).toHaveLength(2);
    const expiresIn = Date.parse(res.body.expiresAt) - before;
    expect(expiresIn).toBeGreaterThan(9 * 60_000);
    expect(expiresIn).toBeLessThanOrEqual(10 * 60_000 + 5_000);
  });

  it('adds the small-order fee and the service-fee floor to a small cart', async () => {
    const addressId = await addAddress(C.quotes);
    const quote = await quoteFor(C.quotes, addressId, [
      { itemId: ITEM.water, quantity: 1, optionIds: [] },
    ]);
    expect(quote.money).toEqual({
      currency: 'USD',
      subtotalCents: 350,
      deliveryFeeCents: 299,
      serviceFeeCents: 199,
      smallOrderFeeCents: 200,
      taxCents: 29,
      tipCents: 0,
      totalCents: 1077,
    });
  });

  it('names the line it cannot sell', async () => {
    const addressId = await addAddress(C.quotes);
    const auth = tokenOf(C.quotes);
    const send = (lines: unknown[]) =>
      http()
        .post('/v1/quotes')
        .set('Authorization', auth)
        .send({ storeId: STORE, addressId, lines });
    // Wine needs an ID check, which delivery does not do yet.
    await send([CART[0], { itemId: ITEM.wine, quantity: 1, optionIds: [] }])
      .expect(422)
      .expect({ code: 'item_unavailable', fields: ['lines.1'] });
    await send([{ itemId: ITEM.tiramisu, quantity: 1, optionIds: [] }])
      .expect(422)
      .expect({ code: 'item_unavailable', fields: ['lines.0'] });
    // A size is required.
    await send([{ itemId: ITEM.tagliatelle, quantity: 1, optionIds: [] }])
      .expect(422)
      .expect({ code: 'item_unavailable', fields: ['lines.0'] });
  });

  it('refuses an address outside the store radius, or someone else’s', async () => {
    const edge = await addAddress(C.quotes, FakePlaces.ROUND_ROCK_EDGE.placeId);
    const auth = tokenOf(C.quotes);
    await http()
      .post('/v1/quotes')
      .set('Authorization', auth)
      .send({ storeId: STORE, addressId: edge, lines: CART })
      .expect(422)
      .expect({ code: 'out_of_delivery_area' });
    await http()
      .post('/v1/quotes')
      .set('Authorization', tokenOf(C.other))
      .send({ storeId: STORE, addressId: edge, lines: CART })
      .expect(404);
  });

  it('refuses while the store is not taking orders', async () => {
    const addressId = await addAddress(C.quotes);
    await admin.query(
      `update public.stores set accepting_orders = false where id = $1`,
      [STORE],
    );
    try {
      await http()
        .post('/v1/quotes')
        .set('Authorization', tokenOf(C.quotes))
        .send({ storeId: STORE, addressId, lines: CART })
        .expect(422)
        .expect({ code: 'store_unavailable' });
    } finally {
      await admin.query(
        `update public.stores set accepting_orders = true where id = $1`,
        [STORE],
      );
    }
  });
});

describe('creating an order (database)', () => {
  beforeEach(() => start(holds));

  it('writes the order, one PaymentIntent and the payment timer; a retry returns the same', async () => {
    const addressId = await addAddress(C.create);
    const quote = await quoteFor(C.create, addressId);
    const key = `key-${randomUUID()}`;
    const first = await createOrder(C.create, quote.id, key).expect(201);
    expect(first.body.order).toMatchObject({
      state: 'pending_payment',
      stateVersion: 0,
      store: { id: STORE, name: 'Osteria Lucia' },
      money: { totalCents: 6980 },
      dropoff: { dropoff: 'leave_at_door' },
    });
    expect(first.body.paymentClientSecret).toMatch(/^pi_test\d+_secret_/);
    const orderId = first.body.order.id as string;

    const again = await createOrder(C.create, quote.id, key).expect(201);
    expect(again.body.order.id).toBe(orderId);
    expect(again.body.paymentClientSecret).toBe(first.body.paymentClientSecret);

    const made = holds.created.filter((r) => r.metadata.order_id === orderId);
    expect(made).toEqual([
      {
        amountCents: 6980,
        description: 'Order from Osteria Lucia',
        metadata: { purpose: 'order', order_id: orderId },
        idempotencyKey: `order:${orderId}:pi`,
      },
    ]);
    expect(await stateOf(orderId)).toEqual({
      state: 'pending_payment',
      status: 'requires_payment',
    });
    const timer = await one<{ due_in: number }>(
      `select extract(epoch from (available_at - now()))::int as due_in
         from private.outbox
        where topic = 'order.payment_timeout' and payload->>'orderId' = $1`,
      [orderId],
    );
    expect(timer.due_in).toBeGreaterThan(14 * 60);
    expect(timer.due_in).toBeLessThanOrEqual(15 * 60);
  });

  it('refuses a reused key, a used quote and an expired one', async () => {
    const addressId = await addAddress(C.keys);
    const key = `key-${randomUUID()}`;
    const used = await quoteFor(C.keys, addressId);
    await createOrder(C.keys, used.id, key).expect(201);

    const other = await quoteFor(C.keys, addressId);
    await createOrder(C.keys, other.id, key)
      .expect(422)
      .expect({ code: 'idempotency_key_reused' });
    await createOrder(C.keys, used.id, `key-${randomUUID()}`)
      .expect(422)
      .expect({ code: 'quote_expired' });

    const stale = await quoteFor(C.keys, addressId);
    await admin.query(
      `update private.order_quotes
          set created_at = now() - interval '11 minutes',
              expires_at = now() - interval '1 minute'
        where id = $1`,
      [stale.id],
    );
    await createOrder(C.keys, stale.id, `key-${randomUUID()}`)
      .expect(422)
      .expect({ code: 'quote_expired' });
    // Someone else's quote is not theirs to order.
    const fresh = await quoteFor(C.keys, addressId);
    await createOrder(C.other, fresh.id, `key-${randomUUID()}`).expect(404);
    await createOrder(C.keys, fresh.id, 'short')
      .expect(400)
      .expect({ code: 'bad_request', fields: ['Idempotency-Key'] });
  });

  it('makes one order from a quote when two keys race for it', async () => {
    const addressId = await addAddress(C.keys);
    const quote = await quoteFor(C.keys, addressId);
    const results = await Promise.all([
      createOrder(C.keys, quote.id, `key-${randomUUID()}`),
      createOrder(C.keys, quote.id, `key-${randomUUID()}`),
    ]);
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      201, 422,
    ]);
    expect(results.find((r) => r.status === 422)!.body).toEqual({
      code: 'quote_expired',
    });
    expect(
      await one(
        `select count(*)::int as n from public.orders where quote_id = $1`,
        [quote.id],
      ),
    ).toEqual({ n: 1 });
  });

  it('refuses before writing anything when card payments are not set up', async () => {
    await app!.close();
    await start(null);
    const addressId = await addAddress(C.noStripe);
    const quote = await quoteFor(C.noStripe, addressId);
    await createOrder(C.noStripe, quote.id, `key-${randomUUID()}`)
      .expect(503)
      .expect({ code: 'payment_unavailable' });
    expect(
      await one(
        `select count(*)::int as n from public.orders where customer_id = $1`,
        [C.noStripe],
      ),
    ).toEqual({ n: 0 });
  });

  it('finishes the same order on a retry after Stripe failed', async () => {
    const addressId = await addAddress(C.retry);
    const quote = await quoteFor(C.retry, addressId);
    const key = `key-${randomUUID()}`;
    holds.failCalls = true;
    await createOrder(C.retry, quote.id, key)
      .expect(503)
      .expect({ code: 'payment_unavailable' });
    holds.failCalls = false;
    const res = await createOrder(C.retry, quote.id, key).expect(201);
    expect(await stateOf(res.body.order.id)).toEqual({
      state: 'pending_payment',
      status: 'requires_payment',
    });
    expect(
      await one(
        `select count(*)::int as n from public.orders where customer_id = $1`,
        [C.retry],
      ),
    ).toEqual({ n: 1 });
  });
});

describe('paying for an order (database)', () => {
  beforeEach(() => start(holds));

  it('places the order only once Stripe holds the full amount', async () => {
    const { orderId, intentId } = await unpaidOrder(C.confirm);
    await confirm(C.confirm, orderId)
      .expect(409)
      .expect({ code: 'payment_not_confirmed' });

    // A hold for less than the order is not payment.
    holds.authorize(intentId, { amountCapturableCents: 100 });
    await confirm(C.confirm, orderId).expect(409);
    expect((await stateOf(orderId)).state).toBe('pending_payment');

    holds.authorize(intentId);
    const res = await confirm(C.confirm, orderId).expect(200);
    expect(res.body).toMatchObject({ state: 'placed', stateVersion: 1 });
    expect(res.body.timeline.map((t: { state: string }) => t.state)).toEqual([
      'pending_payment',
      'placed',
    ]);
    expect(
      await one(
        `select status, capture_before is not null as has_deadline
           from private.payments where order_id = $1`,
        [orderId],
      ),
    ).toEqual({ status: 'authorized', has_deadline: true });
    // Confirming again changes nothing.
    await confirm(C.confirm, orderId).expect(200);
    expect(await placedEvents(orderId)).toBe(1);

    // Nobody else can see or confirm it.
    await http()
      .get(`/v1/orders/${orderId}`)
      .set('Authorization', tokenOf(C.other))
      .expect(404);
    await confirm(C.other, orderId).expect(404);
  });

  it('places once when the app and the webhook arrive together, and ignores a replay', async () => {
    const { orderId, intentId } = await unpaidOrder(C.race);
    holds.authorize(intentId);
    const eventId = `evt_${randomUUID().replaceAll('-', '')}`;
    const event = () =>
      webhook(
        'payment_intent.amount_capturable_updated',
        {
          id: intentId,
          metadata: { purpose: 'order', order_id: orderId },
        },
        eventId,
      );
    const [fromApp, fromStripe] = await Promise.all([
      confirm(C.race, orderId),
      event(),
    ]);
    expect(fromApp.status).toBe(200);
    expect(fromStripe.status).toBe(200);
    await event().expect(200);
    expect(await placedEvents(orderId)).toBe(1);
    expect(
      await one(
        `select count(*)::int as n from private.webhook_events where event_id = $1`,
        [eventId],
      ),
    ).toEqual({ n: 1 });
  });

  it('leaves payment events without the order mark to onboarding', async () => {
    const { orderId, intentId } = await unpaidOrder(C.routing);
    holds.authorize(intentId);
    // The order id alone is not enough: anyone can put metadata on an event
    // shape, and only our own PaymentIntents carry the purpose.
    await webhook('payment_intent.amount_capturable_updated', {
      id: intentId,
      metadata: { order_id: orderId },
    }).expect(200);
    expect((await stateOf(orderId)).state).toBe('pending_payment');
    // The real event places it.
    await webhook('payment_intent.amount_capturable_updated', {
      id: intentId,
      metadata: { purpose: 'order', order_id: orderId },
    }).expect(200);
    expect(await stateOf(orderId)).toEqual({
      state: 'placed',
      status: 'authorized',
    });
  });
});

describe('cancelling an order (database)', () => {
  beforeEach(() => start(holds));

  it('cancels before the restaurant accepts and releases the hold', async () => {
    const { orderId, intentId } = await unpaidOrder(C.cancel);
    holds.authorize(intentId);
    await confirm(C.cancel, orderId).expect(200);
    const auth = tokenOf(C.cancel);
    const cancel = (stateVersion: unknown) =>
      http()
        .post(`/v1/orders/${orderId}/cancel`)
        .set('Authorization', auth)
        .send({ stateVersion });

    await cancel(0).expect(409).expect({ code: 'stale_version' });
    await cancel('1')
      .expect(400)
      .expect({ code: 'bad_request', fields: ['stateVersion'] });
    const res = await cancel(1).expect(200);
    expect(res.body).toMatchObject({ state: 'cancelled', stateVersion: 2 });
    expect(holds.released).toContain(intentId);
    expect(holds.holds.get(intentId)!.status).toBe('canceled');
    expect(await stateOf(orderId)).toEqual({
      state: 'cancelled',
      status: 'canceled',
    });
    await cancel(2).expect(409).expect({ code: 'terminal_state' });
    // The worker's copy of the release finds nothing left to do.
    await runTimers(orderId);
    expect(holds.released.filter((id) => id === intentId)).toHaveLength(1);
  });

  it('does not cancel an unpaid order: it expires instead', async () => {
    const { orderId } = await unpaidOrder(C.unpaid);
    await http()
      .post(`/v1/orders/${orderId}/cancel`)
      .set('Authorization', tokenOf(C.unpaid))
      .send({ stateVersion: 0 })
      .expect(409)
      .expect({ code: 'not_allowed' });
    await http()
      .post(`/v1/orders/${orderId}/cancel`)
      .set('Authorization', tokenOf(C.other))
      .send({ stateVersion: 0 })
      .expect(404);
  });
});

describe('the payment timer (database)', () => {
  beforeEach(() => start(holds));

  it('expires an unpaid order and releases its PaymentIntent', async () => {
    const { orderId, intentId } = await unpaidOrder(C.expire);
    await runTimers(orderId);
    expect(await stateOf(orderId)).toEqual({
      state: 'expired',
      status: 'canceled',
    });
    expect(holds.holds.get(intentId)!.status).toBe('canceled');
    await confirm(C.expire, orderId)
      .expect(409)
      .expect({ code: 'terminal_state' });
  });

  it('places an order whose confirmation never arrived', async () => {
    const { orderId, intentId } = await unpaidOrder(C.lost);
    holds.authorize(intentId);
    await runTimers(orderId);
    expect(await stateOf(orderId)).toEqual({
      state: 'placed',
      status: 'authorized',
    });
    expect(holds.released).not.toContain(intentId);
  });

  it('does nothing once the order is placed', async () => {
    const { orderId, intentId } = await unpaidOrder(C.stale);
    holds.authorize(intentId);
    await confirm(C.stale, orderId).expect(200);
    await runTimers(orderId);
    expect(await stateOf(orderId)).toEqual({
      state: 'placed',
      status: 'authorized',
    });
    expect(holds.released).not.toContain(intentId);
  });

  it('finishes an order whose PaymentIntent was never recorded', async () => {
    const addressId = await addAddress(C.halfMade);
    const quote = await quoteFor(C.halfMade, addressId);
    holds.failCalls = true;
    await createOrder(C.halfMade, quote.id, `key-${randomUUID()}`).expect(503);
    holds.failCalls = false;
    const { id: orderId } = await one<{ id: string }>(
      `select id from public.orders where customer_id = $1`,
      [C.halfMade],
    );
    expect(await stateOf(orderId)).toEqual({
      state: 'pending_payment',
      status: 'creating',
    });
    await runTimers(orderId);
    // It asked Stripe under the order's own key, found no payment, and let go.
    expect(
      holds.created.filter((r) => r.metadata.order_id === orderId),
    ).toHaveLength(1);
    expect(await stateOf(orderId)).toEqual({
      state: 'expired',
      status: 'canceled',
    });
  });
});

describe('order history (database)', () => {
  beforeEach(() => start(holds));

  it('lists paid orders newest first, a page at a time, without unpaid ones', async () => {
    const first = await unpaidOrder(C.history);
    holds.authorize(first.intentId);
    await confirm(C.history, first.orderId).expect(200);
    const second = await unpaidOrder(C.history);
    holds.authorize(second.intentId);
    await confirm(C.history, second.orderId).expect(200);
    await unpaidOrder(C.history);

    const auth = tokenOf(C.history);
    const page1 = await http()
      .get('/v1/orders')
      .set('Authorization', auth)
      .query({ limit: 1 })
      .expect(200);
    expect(page1.body.orders).toEqual([
      expect.objectContaining({
        id: second.orderId,
        storeName: 'Osteria Lucia',
        state: 'placed',
        itemCount: 3,
        totalCents: 6980,
        currency: 'USD',
      }),
    ]);
    expect(page1.body.nextCursor).toEqual(expect.any(String));
    const page2 = await http()
      .get('/v1/orders')
      .set('Authorization', auth)
      .query({ limit: 1, cursor: page1.body.nextCursor })
      .expect(200);
    expect(page2.body.orders.map((o: { id: string }) => o.id)).toEqual([
      first.orderId,
    ]);
    // The last page says so, rather than leading to an empty one.
    expect(page2.body.nextCursor).toBeNull();
    await http()
      .get('/v1/orders')
      .set('Authorization', auth)
      .query({ cursor: 'nonsense' })
      .expect(400)
      .expect({ code: 'bad_request', fields: ['cursor'] });
  });
});
