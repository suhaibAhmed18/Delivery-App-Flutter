import pg from 'pg';
import { Database } from '../../src/db/database.js';
import {
  lockJob,
  lockOrder,
  moveJob,
  moveOrder,
  type OrderMove,
} from '../../src/modules/ordering/order-engine.js';
import { postEntry } from '../../src/modules/payments-ledger/ledger-store.js';
import { createTestDatabase, type TestDatabase } from './harness.js';

const ID = {
  alice: '00000000-0000-4000-8000-00000000000a',
  owner: '00000000-0000-4000-8000-00000000000f',
  courier: '00000000-0000-4000-8000-00000000000d',
  courier2: '00000000-0000-4000-8000-00000000000e',
  merchant: '10000000-0000-4000-8000-000000000001',
  store: '20000000-0000-4000-8000-000000000001',
};

let testDb: TestDatabase;
let admin: pg.Client;
let pool: pg.Pool;
let db: Database;

beforeAll(async () => {
  testDb = await createTestDatabase();
  admin = new pg.Client({ connectionString: testDb.url });
  await admin.connect();
  await admin.query(`
    insert into auth.users (id, email) values
      ('${ID.alice}', 'alice@example.com'), ('${ID.owner}', 'owner@example.com'),
      ('${ID.courier}', 'courier@example.com'), ('${ID.courier2}', 'courier2@example.com');
    insert into public.merchants (id, legal_name, status, commission_bps)
      values ('${ID.merchant}', 'Test Kitchen LLC', 'active', 1500);
    insert into public.stores (id, merchant_id, kind, name, timezone, status)
      values ('${ID.store}', '${ID.merchant}', 'restaurant', 'Osteria Lucia', 'America/Chicago', 'draft');
  `);
  // The service's own role, with its grants and policies, on every connection.
  pool = new pg.Pool({
    connectionString: testDb.url,
    options: '-c role=service_api',
    max: 4,
  });
  db = new Database(pool);
});

afterAll(async () => {
  await pool?.end();
  await admin?.end();
  await testDb?.drop();
});

async function newOrder(state = 'placed', version = 1): Promise<string> {
  const { rows } = await admin.query<{ id: string }>(
    `insert into public.orders (kind, fulfilment, customer_id, store_id, dropoff_address, dropoff_point,
       subtotal_cents, total_cents, state, state_version)
     values ('restaurant', 'delivery', $1, $2, '{"line1": "1 Main St"}', 'POINT(-97.75 30.28)', 1600, 1600, $3, $4)
     returning id`,
    [ID.alice, ID.store, state, version],
  );
  return rows[0].id;
}

async function orderRow(id: string) {
  const { rows } = await admin.query<{ state: string; state_version: number }>(
    'select state, state_version from public.orders where id = $1',
    [id],
  );
  return rows[0];
}

async function eventsOf(id: string) {
  const { rows } = await admin.query(
    `select from_state, to_state, actor_role, actor_id, state_version
       from public.order_events where order_id = $1 order by id`,
    [id],
  );
  return rows;
}

async function hintsFor(orderId: string) {
  const { rows } = await admin.query<{
    topic: string;
    event: string;
    payload: unknown;
  }>(
    `select topic, event, payload from realtime.messages
      where payload ->> 'orderId' = $1 order by inserted_at, topic`,
    [orderId],
  );
  return rows;
}

/** Locks and moves an order in its own transaction. */
const move = (orderId: string, step: OrderMove, holdMs = 0) =>
  db.transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (!order) throw new Error('No such order');
    const result = await moveOrder(tx, order, step);
    // Keeps the lock a moment, so a racing transaction has to wait for it.
    if (holdMs) await tx.query('select pg_sleep($1)', [holdMs / 1000]);
    return result;
  });

const accept = (expectedVersion: number): OrderMove => ({
  to: 'accepted',
  actor: 'merchant',
  actorId: ID.owner,
  expectedVersion,
});

describe('moving an order', () => {
  it('records the step, its history and hints together', async () => {
    const id = await newOrder();
    const result = await move(id, accept(1));
    expect(result).toMatchObject({
      ok: true,
      order: { id, state: 'accepted', version: 2 },
    });
    expect(await orderRow(id)).toEqual({ state: 'accepted', state_version: 2 });
    expect(await eventsOf(id)).toEqual([
      {
        from_state: 'placed',
        to_state: 'accepted',
        actor_role: 'merchant',
        actor_id: ID.owner,
        state_version: 2,
      },
    ]);
    const payload = { orderId: id, state: 'accepted', version: 2 };
    expect(await hintsFor(id)).toEqual([
      { topic: `order:${id}`, event: 'order.updated', payload },
      { topic: `store:${ID.store}`, event: 'order.updated', payload },
    ]);
  });

  it('refuses a step the rules do not allow, and writes nothing', async () => {
    const id = await newOrder();
    const attempts: Array<[OrderMove, string]> = [
      [
        {
          to: 'delivered',
          actor: 'system',
          actorId: null,
          expectedVersion: 1,
        },
        'not_allowed',
      ],
      [{ ...accept(1), actor: 'customer' }, 'actor_not_permitted'],
      [accept(0), 'stale_version'],
    ];
    for (const [step, error] of attempts) {
      expect(await move(id, step)).toEqual({ ok: false, error });
    }
    expect(await orderRow(id)).toEqual({ state: 'placed', state_version: 1 });
    expect(await eventsOf(id)).toEqual([]);
    expect(await hintsFor(id)).toEqual([]);
  });

  it('lets exactly one of two racing accepts win', async () => {
    const id = await newOrder();
    const results = await Promise.all([
      move(id, accept(1), 200),
      move(id, accept(1), 200),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual([
      { ok: false, error: 'stale_version' },
    ]);
    expect(await orderRow(id)).toEqual({ state: 'accepted', state_version: 2 });
    expect(await eventsOf(id)).toHaveLength(1);
  });

  it('keeps one of an accept and a cancel that race', async () => {
    const id = await newOrder();
    const cancel: OrderMove = {
      to: 'cancelled',
      actor: 'customer',
      actorId: ID.alice,
      expectedVersion: 1,
    };
    const results = await Promise.all([
      move(id, accept(1), 200),
      move(id, cancel, 200),
    ]);
    const winners = results.flatMap((r) => (r.ok ? [r.order.state] : []));
    expect(winners).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual([
      { ok: false, error: 'stale_version' },
    ]);
    expect((await orderRow(id)).state).toBe(winners[0]);
    expect(await eventsOf(id)).toHaveLength(1);
  });

  it('ignores a timer set before the order moved on', async () => {
    const id = await newOrder();
    await move(id, accept(1));
    // The accept timer was set when the order was placed, at version 1.
    const timer: OrderMove = {
      to: 'cancelled',
      actor: 'system',
      actorId: null,
      expectedVersion: 1,
    };
    expect(await move(id, timer)).toEqual({
      ok: false,
      error: 'stale_version',
    });
    expect(await orderRow(id)).toEqual({ state: 'accepted', state_version: 2 });
  });

  it('drops the step and its hints when the transaction fails', async () => {
    const id = await newOrder();
    await expect(
      db.transaction(async (tx) => {
        const order = await lockOrder(tx, id);
        await moveOrder(tx, order!, accept(1));
        throw new Error('The capture could not be queued');
      }),
    ).rejects.toThrow('The capture could not be queued');
    expect(await orderRow(id)).toEqual({ state: 'placed', state_version: 1 });
    expect(await eventsOf(id)).toEqual([]);
    expect(await hintsFor(id)).toEqual([]);
  });
});

describe('moving a delivery job', () => {
  async function newJob(orderId: string, state = 'offered', version = 1) {
    const { rows } = await admin.query<{ id: string }>(
      `insert into public.delivery_jobs (order_id, state, state_version)
       values ($1, $2, $3) returning id`,
      [orderId, state, version],
    );
    return rows[0].id;
  }

  it('finds a job only through its own order', async () => {
    const jobId = await newJob(await newOrder('accepted', 2));
    const other = await newOrder();
    const found = await db.transaction(async (tx) =>
      lockJob(tx, (await lockOrder(tx, other))!, jobId),
    );
    expect(found).toBeNull();
  });

  it('assigns a courier, and takes the job back when they drop it', async () => {
    const orderId = await newOrder('accepted', 2);
    const jobId = await newJob(orderId);
    const step = (to: 'assigned' | 'unassigned', version: number) =>
      db.transaction(async (tx) => {
        const order = await lockOrder(tx, orderId);
        const job = await lockJob(tx, order!, jobId);
        return moveJob(tx, job!, {
          to,
          actor: 'courier',
          expectedVersion: version,
          courierId: ID.courier,
        });
      });

    expect(await step('assigned', 1)).toMatchObject({
      ok: true,
      job: { state: 'assigned', version: 2, courierId: ID.courier },
    });
    expect(await step('unassigned', 2)).toMatchObject({
      ok: true,
      job: { state: 'unassigned', version: 3, courierId: null },
    });
    const { rows } = await admin.query(
      'select state, courier_id from public.delivery_jobs where id = $1',
      [jobId],
    );
    expect(rows).toEqual([{ state: 'unassigned', courier_id: null }]);
    // The courier heard both: getting the job and losing it.
    const heard = (await hintsFor(orderId)).filter(
      (h) => h.topic === `courier:${ID.courier}`,
    );
    expect(heard.map((h) => h.payload)).toEqual([
      { orderId, jobId, state: 'assigned', version: 2 },
      { orderId, jobId, state: 'unassigned', version: 3 },
    ]);
  });
});

describe('posting to the ledger', () => {
  const capture = (orderId: string) => ({
    orderId,
    kind: 'capture',
    idempotencyKey: `order:${orderId}:capture`,
    lines: [
      { account: 'stripe_balance', amountCents: 1600, currency: 'USD' },
      { account: 'order_clearing', amountCents: -1600, currency: 'USD' },
    ],
  });

  it('posts a balanced entry once for each key', async () => {
    const id = await newOrder();
    expect(await db.transaction((tx) => postEntry(tx, capture(id)))).toBe(true);
    expect(await db.transaction((tx) => postEntry(tx, capture(id)))).toBe(
      false,
    );
    const { rows } = await admin.query(
      `select l.account_code, l.amount_cents::int as amount
         from private.ledger_lines l
         join private.ledger_entries e on e.id = l.entry_id
        where e.order_id = $1 order by l.id`,
      [id],
    );
    expect(rows).toEqual([
      { account_code: 'stripe_balance', amount: 1600 },
      { account_code: 'order_clearing', amount: -1600 },
    ]);
  });

  it('refuses an unbalanced entry before it reaches the database', async () => {
    const id = await newOrder();
    const entry = capture(id);
    await expect(
      db.transaction((tx) =>
        postEntry(tx, {
          ...entry,
          lines: [entry.lines[0], { ...entry.lines[1], amountCents: -1500 }],
        }),
      ),
    ).rejects.toThrow('Ledger entry capture refused: unbalanced');
  });
});
