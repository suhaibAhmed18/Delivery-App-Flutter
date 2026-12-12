import pg from 'pg';
import { Database } from '../../src/db/database.js';
import {
  type ClaimedMessage,
  enqueue,
  type OutboxHandler,
  OutboxWorker,
  type OutboxWorkerOptions,
} from '../../src/platform/outbox.js';
import { createTestDatabase, type TestDatabase } from './harness.js';

const OPTIONS: OutboxWorkerOptions = {
  batchSize: 10,
  leaseSeconds: 60,
  maxAttempts: 3,
  idleMs: 10,
};

let testDb: TestDatabase;
let admin: pg.Client;
let pool: pg.Pool;
let db: Database;

beforeAll(async () => {
  testDb = await createTestDatabase();
  admin = new pg.Client({ connectionString: testDb.url });
  await admin.connect();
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

// Each test uses its own topics, so leftovers from another test are never due.
let run = 0;
beforeEach(() => {
  run += 1;
});
const topic = (name: string) => `test.${run}.${name}`;

async function send(name: string, payload = {}, delayMs?: number) {
  await db.transaction((tx) =>
    enqueue(tx, { topic: topic(name), payload, delayMs }),
  );
}

function worker(
  handlers: Record<string, OutboxHandler>,
  options: Partial<OutboxWorkerOptions> = {},
) {
  const map = new Map(
    Object.entries(handlers).map(([name, h]) => [topic(name), h]),
  );
  return new OutboxWorker(db, map, { ...OPTIONS, ...options });
}

async function rowsOf(name: string) {
  const { rows } = await admin.query<{
    attempts: number;
    processed: boolean;
    dead: boolean;
    leased: boolean;
    last_error: string | null;
    retry_in_s: number;
  }>(
    `select attempts, processed_at is not null as processed, dead_at is not null as dead,
            locked_until is not null as leased, last_error,
            round(extract(epoch from available_at - now()))::int as retry_in_s
       from private.outbox where topic = $1 order by id`,
    [topic(name)],
  );
  return rows;
}

/** Makes every waiting row due now, as if its backoff had passed. */
const makeDue = (name: string) =>
  admin.query(
    `update private.outbox set available_at = now() where topic = $1`,
    [topic(name)],
  );

describe('the outbox worker', () => {
  it('hands each due message to its handler once and marks it done', async () => {
    await send('ok', { n: 1 });
    await send('ok', { n: 2 });
    const seen: ClaimedMessage[] = [];
    const w = worker({ ok: async (m) => void seen.push(m) });

    expect(await w.runOnce()).toBe(2);
    expect(await w.runOnce()).toBe(0);
    expect(seen.map((m) => [m.payload, m.attempt])).toEqual([
      [{ n: 1 }, 1],
      [{ n: 2 }, 1],
    ]);
    expect(await rowsOf('ok')).toMatchObject([
      { attempts: 1, processed: true, leased: false, last_error: null },
      { attempts: 1, processed: true, leased: false, last_error: null },
    ]);
  });

  it('keeps a timer until it is due', async () => {
    await send('timer', {}, 60_000);
    const handler = vi.fn(async () => {});
    expect(await worker({ timer: handler }).runOnce()).toBe(0);
    expect(handler).not.toHaveBeenCalled();
  });

  it('retries a failed message later, and sets it aside after the last try', async () => {
    await send('flaky');
    const w = worker({
      flaky: async () => {
        throw new Error('Stripe is down');
      },
    });

    expect(await w.runOnce()).toBe(1);
    const [first] = await rowsOf('flaky');
    expect(first).toMatchObject({
      attempts: 1,
      processed: false,
      dead: false,
      leased: false,
      last_error: 'Error: Stripe is down',
    });
    expect(first.retry_in_s).toBeGreaterThanOrEqual(4);
    // Not due again until its backoff has passed.
    expect(await w.runOnce()).toBe(0);

    await makeDue('flaky');
    expect(await w.runOnce()).toBe(1);
    await makeDue('flaky');
    expect(await w.runOnce()).toBe(1);
    expect(await rowsOf('flaky')).toMatchObject([
      { attempts: 3, processed: false, dead: true },
    ]);
    // A row set aside is never claimed again.
    await makeDue('flaky');
    expect(await w.runOnce()).toBe(0);
  });

  it('fails a message that nothing handles', async () => {
    await send('orphan');
    expect(await worker({}).runOnce()).toBe(1);
    expect(await rowsOf('orphan')).toMatchObject([
      {
        processed: false,
        last_error: `Error: No handler for ${topic('orphan')}`,
      },
    ]);
  });

  it('never gives one message to two workers at once', async () => {
    for (let n = 0; n < 5; n++) await send('shared', { n });
    const seen: number[] = [];
    const handler: OutboxHandler = async (m) => {
      seen.push(m.payload.n as number);
    };
    const a = worker({ shared: handler }, { batchSize: 3 });
    const b = worker({ shared: handler }, { batchSize: 3 });

    const [byA, byB] = await Promise.all([a.runOnce(), b.runOnce()]);
    expect(byA + byB).toBe(5);
    expect(seen.toSorted((x, y) => x - y)).toEqual([0, 1, 2, 3, 4]);
  });

  it('takes back a message whose worker went quiet', async () => {
    await send('stuck');
    // Claimed by a worker that then died, holding a lease.
    await admin.query(
      `update private.outbox set attempts = 1, locked_until = now() + interval '1 hour'
        where topic = $1`,
      [topic('stuck')],
    );
    const seen: number[] = [];
    const w = worker({ stuck: async (m) => void seen.push(m.attempt) });
    expect(await w.runOnce()).toBe(0);

    await admin.query(
      `update private.outbox set locked_until = now() - interval '1 second'
        where topic = $1`,
      [topic('stuck')],
    );
    expect(await w.runOnce()).toBe(1);
    expect(seen).toEqual([2]);
  });
});
