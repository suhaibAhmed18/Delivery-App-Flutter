import pg from 'pg';
import { PgAccountStore } from '../../src/account.js';
import { Database } from '../../src/db/database.js';
import type { ApplicationInput } from '../../src/modules/onboarding/application.js';
import {
  type ApplicationRecord,
  PgApplicationStore,
} from '../../src/modules/onboarding/application-store.js';
import {
  asClient,
  createTestDatabase,
  sqlState,
  type TestDatabase,
} from './harness.js';

const ID = {
  lucia: '00000000-0000-4000-8000-00000000a001',
  marco: '00000000-0000-4000-8000-00000000a002',
  nina: '00000000-0000-4000-8000-00000000a003',
  owen: '00000000-0000-4000-8000-00000000a004',
  pia: '00000000-0000-4000-8000-00000000a005',
  admin: '00000000-0000-4000-8000-00000000a0ad',
};

const INPUT: ApplicationInput = {
  restaurantName: 'Osteria Lucia',
  legalName: 'Lucia Hospitality LLC',
  contactName: 'Lucia Romano',
  phone: '+15125550142',
  cuisine: 'Italian',
  addressLine1: '100 Congress Ave',
  addressLine2: null,
  city: 'Austin',
  state: 'TX',
  postalCode: '78701',
  timeZone: 'America/Chicago',
};

let db: TestDatabase;
let admin: pg.Client;
let pool: pg.Pool;
let store: PgApplicationStore;

beforeAll(async () => {
  db = await createTestDatabase();
  admin = new pg.Client({ connectionString: db.url });
  await admin.connect();
  await admin.query(
    `insert into auth.users (id, email) values
       ($1, 'lucia@example.com'), ($2, 'marco@example.com'),
       ($3, 'nina@example.com'), ($4, 'owen@example.com'),
       ($5, 'pia@example.com'), ($6, 'ops@example.com')`,
    [ID.lucia, ID.marco, ID.nina, ID.owen, ID.pia, ID.admin],
  );
  // The service's own role, so its grants and policies are what is tested.
  pool = new pg.Pool({
    connectionString: db.url,
    options: '-c role=service_api',
    max: 4,
  });
  store = new PgApplicationStore(new Database(pool));
});

afterAll(async () => {
  await pool?.end();
  await admin?.end();
  await db?.drop();
});

const one = async <T extends pg.QueryResultRow>(
  sql: string,
  params: unknown[] = [],
) => (await admin.query<T>(sql, params)).rows[0];

/** The person's open application: a new one, or the one they have. */
async function applied(userId: string): Promise<ApplicationRecord> {
  const created = await store.create(userId, INPUT);
  if (created !== 'already_applied') return created;
  return (await store.forApplicant(userId))!;
}

async function paid(
  userId: string,
  suffix: string,
): Promise<ApplicationRecord> {
  const record = await applied(userId);
  expect(
    await store.setCheckout(record.merchantId, `cs_test_${suffix}`, 19_900),
  ).toBe(true);
  expect(
    await store.markPaid(record.merchantId, {
      checkoutSessionId: `cs_test_${suffix}`,
      paymentIntentId: `pi_${suffix}`,
      amountCents: 19_900,
    }),
  ).toBe('paid');
  return (await store.byMerchant(record.merchantId))!;
}

describe('restaurant applications (database)', () => {
  it('creates the merchant, a draft store and the application, and no role', async () => {
    const record = await applied(ID.lucia);
    expect(record).toMatchObject({
      state: 'awaiting_payment',
      restaurantName: 'Osteria Lucia',
      legalName: 'Lucia Hospitality LLC',
      address: {
        line1: '100 Congress Ave',
        line2: null,
        state: 'TX',
        postalCode: '78701',
      },
      timeZone: 'America/Chicago',
      feeCents: null,
    });
    expect(
      await one(`select status from public.merchants where id = $1`, [
        record.merchantId,
      ]),
    ).toEqual({ status: 'onboarding' });
    expect(
      await one(`select status, kind from public.stores where id = $1`, [
        record.storeId,
      ]),
    ).toEqual({ status: 'draft', kind: 'restaurant' });
    expect(
      await one(
        `select count(*)::int as n from public.role_assignments
          where user_id = $1 and role = 'merchant_owner'`,
        [ID.lucia],
      ),
    ).toEqual({ n: 0 });
  });

  it('allows one open application per person, even when two race', async () => {
    const results = await Promise.all([
      store.create(ID.marco, INPUT),
      store.create(ID.marco, INPUT),
    ]);
    expect(results.filter((r) => r === 'already_applied')).toHaveLength(1);
    expect(await store.create(ID.marco, INPUT)).toBe('already_applied');
  });

  it('counts the fee once, and only the fee it showed', async () => {
    const record = await applied(ID.nina);
    await store.setCheckout(record.merchantId, 'cs_test_nina1', 19_900);
    const proof = {
      checkoutSessionId: 'cs_test_nina1',
      paymentIntentId: 'pi_nina1',
      amountCents: 19_900,
    };
    expect(
      await store.markPaid(record.merchantId, { ...proof, amountCents: 100 }),
    ).toBe('unexpected');
    const [first, second] = await Promise.all([
      store.markPaid(record.merchantId, proof),
      store.markPaid(record.merchantId, proof),
    ]);
    expect([first, second].sort()).toEqual(['already_paid', 'paid']);
    expect(
      await store.markPaid(record.merchantId, {
        ...proof,
        paymentIntentId: 'pi_other',
      }),
    ).toBe('unexpected');
    const after = (await store.byMerchant(record.merchantId))!;
    expect(after).toMatchObject({
      state: 'in_review',
      paymentIntentId: 'pi_nina1',
    });
    // No new page once paid.
    expect(
      await store.setCheckout(record.merchantId, 'cs_test_nina2', 19_900),
    ).toBe(false);
  });

  it('approval activates the merchant, grants the panel and is audited', async () => {
    const record = await paid(ID.lucia, 'lucia1');
    expect(await store.approve(record.merchantId, ID.admin)).toBe('done');
    expect(await store.approve(record.merchantId, ID.admin)).toBe(
      'invalid_state',
    );
    expect(
      await one(`select status from public.merchants where id = $1`, [
        record.merchantId,
      ]),
    ).toEqual({ status: 'active' });
    expect(
      await one(
        `select store_id from public.role_assignments
          where user_id = $1 and role = 'merchant_owner'`,
        [ID.lucia],
      ),
    ).toEqual({ store_id: record.storeId });
    expect(
      await one(
        `select actor_id, action, after from private.audit_log
          where target_id = $1`,
        [record.merchantId],
      ),
    ).toEqual({
      actor_id: ID.admin,
      action: 'application.approve',
      after: { state: 'approved' },
    });
    // Approved counts as open: no second application.
    expect(await store.create(ID.lucia, INPUT)).toBe('already_applied');
  });

  it('declining a paid application leaves a refund owed, recorded in order', async () => {
    const record = await paid(ID.owen, 'owen1');
    expect(
      await store.decline(record.merchantId, ID.admin, 'Outside our area.'),
    ).toBe('done');
    let row = (await store.byMerchant(record.merchantId))!;
    expect(row).toMatchObject({
      state: 'declined',
      declineReason: 'Outside our area.',
      refundStatus: 'pending',
      refundId: null,
    });

    await store.recordRefund(record.merchantId, 're_owen1', 'pending');
    await store.recordRefund(record.merchantId, 're_other', 'succeeded');
    row = (await store.byMerchant(record.merchantId))!;
    expect(row).toMatchObject({
      refundId: 're_owen1',
      refundStatus: 'pending',
    });

    await store.recordRefund(record.merchantId, 're_owen1', 'succeeded');
    await store.recordRefund(record.merchantId, 're_owen1', 'pending');
    row = (await store.byMerchant(record.merchantId))!;
    expect(row.refundStatus).toBe('succeeded');

    // A declined restaurant may apply again.
    expect(await store.create(ID.owen, INPUT)).not.toBe('already_applied');
  });

  it('keeps a payment made after a decline as owed back', async () => {
    const record = await applied(ID.pia);
    await store.setCheckout(record.merchantId, 'cs_test_late1', 19_900);
    await store.decline(record.merchantId, ID.admin, 'Incomplete details.');
    expect(
      (await store.byMerchant(record.merchantId))!.refundStatus,
    ).toBeNull();
    expect(
      await store.markPaid(record.merchantId, {
        checkoutSessionId: 'cs_test_late1',
        paymentIntentId: 'pi_late1',
        amountCents: 19_900,
      }),
    ).toBe('refund_due');
    expect(await store.byMerchant(record.merchantId)).toMatchObject({
      state: 'declined',
      refundStatus: 'pending',
      paymentIntentId: 'pi_late1',
    });
  });

  it('lists by state, newest first', async () => {
    const inReview = await store.list('in_review', 50);
    expect(inReview.map((r) => r.state)).toEqual(
      inReview.map(() => 'in_review'),
    );
    const all = await store.list(null, 50);
    const times = all.map((r) => r.createdAt);
    expect(times).toEqual([...times].sort().reverse());
  });

  it('refuses rows that break the rules, whoever writes them', async () => {
    const { merchantId } = await applied(ID.nina);
    // In review without a payment.
    expect(
      await sqlState(
        admin.query(
          `update private.merchant_applications set state = 'in_review', paid_at = null, payment_intent_id = null
            where merchant_id = $1`,
          [merchantId],
        ),
      ),
    ).toBe('23514');
    // Not a US phone number.
    expect(
      await sqlState(
        admin.query(
          `update private.merchant_applications set phone = '+442079460958' where merchant_id = $1`,
          [merchantId],
        ),
      ),
    ).toBe('23514');
  });

  it('stores each webhook event once, and again only until processed', async () => {
    expect(
      await store.receiveWebhook('evt_db1', 'checkout.session.completed', {
        id: 'evt_db1',
      }),
    ).toBe(true);
    expect(
      await store.receiveWebhook('evt_db1', 'checkout.session.completed', {
        id: 'evt_db1',
      }),
    ).toBe(true);
    await store.webhookProcessed('evt_db1');
    expect(
      await store.receiveWebhook('evt_db1', 'checkout.session.completed', {
        id: 'evt_db1',
      }),
    ).toBe(false);
    expect(
      await one(
        `select count(*)::int as n from private.webhook_events where event_id = 'evt_db1'`,
      ),
    ).toEqual({ n: 1 });
    // The inbox itself is never edited.
    expect(
      await sqlState(
        pool.query(
          `update private.webhook_events set type = 'x' where event_id = 'evt_db1'`,
        ),
      ),
    ).not.toBeNull();
  });

  it('is invisible to the apps and the website', async () => {
    for (const role of ['anon', 'authenticated'] as const) {
      expect(
        await asClient(admin, role, ID.lucia, () =>
          sqlState(admin.query('select * from private.merchant_applications')),
        ),
      ).toBe('42501');
    }
  });

  it('refuses self-service deletion of an account that has applied', async () => {
    const accounts = new PgAccountStore(pool);
    expect(await accounts.deleteCustomer(ID.marco)).toBe('staff_account');
    expect(
      await one(`select count(*)::int as n from auth.users where id = $1`, [
        ID.marco,
      ]),
    ).toEqual({ n: 1 });
  });
});
