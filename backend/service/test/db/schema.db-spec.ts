import pg from 'pg';
import { LEDGER_ACCOUNTS } from '../../src/modules/payments-ledger/ledger.js';
import {
  ACTOR_ROLES,
  FULFILMENTS,
  ORDER_KINDS,
  ORDER_STATES,
} from '../../src/modules/ordering/order-state-machine.js';
import {
  DELIVERY_JOB_STATES,
  DELIVERY_PROVIDERS,
} from '../../src/modules/fulfilment/delivery-job-state-machine.js';
import {
  asClient,
  createTestDatabase,
  sqlState,
  type TestDatabase,
} from './harness.js';

const ID = {
  alice: '00000000-0000-4000-8000-00000000000a',
  bob: '00000000-0000-4000-8000-00000000000b',
  staff: '00000000-0000-4000-8000-00000000000c',
  courier: '00000000-0000-4000-8000-00000000000d',
  merchant: '10000000-0000-4000-8000-000000000001',
  activeStore: '20000000-0000-4000-8000-000000000001',
  draftStore: '20000000-0000-4000-8000-000000000002',
  aliceOrder: '30000000-0000-4000-8000-000000000001',
  bobOrder: '30000000-0000-4000-8000-000000000002',
  aliceParcel: '30000000-0000-4000-8000-000000000003',
};

let db: TestDatabase;
let client: pg.Client;

async function seed(c: pg.Client): Promise<void> {
  await c.query(`
    insert into auth.users (id) values ('${ID.alice}'), ('${ID.bob}'), ('${ID.staff}'), ('${ID.courier}');
    insert into public.profiles (id) values ('${ID.alice}'), ('${ID.bob}'), ('${ID.staff}'), ('${ID.courier}');
    insert into public.merchants (id, legal_name, status) values ('${ID.merchant}', 'Test Kitchen LLC', 'active');
    insert into public.stores (id, merchant_id, kind, name, timezone, status) values
      ('${ID.activeStore}', '${ID.merchant}', 'restaurant', 'Open Kitchen', 'America/Chicago', 'active'),
      ('${ID.draftStore}', '${ID.merchant}', 'restaurant', 'Draft Kitchen', 'America/Chicago', 'draft');
    insert into public.role_assignments (user_id, role, store_id) values
      ('${ID.staff}', 'merchant_staff', '${ID.draftStore}'),
      ('${ID.courier}', 'courier', null);
    insert into public.orders (id, kind, fulfilment, customer_id, store_id) values
      ('${ID.aliceOrder}', 'restaurant', 'delivery', '${ID.alice}', '${ID.activeStore}'),
      ('${ID.bobOrder}', 'restaurant', 'delivery', '${ID.bob}', '${ID.draftStore}'),
      ('${ID.aliceParcel}', 'parcel', 'delivery', '${ID.alice}', null);
    insert into public.delivery_jobs (order_id, courier_id, state) values
      ('${ID.bobOrder}', '${ID.courier}', 'assigned');
  `);
}

/** The values allowed by a domain's CHECK constraint. */
async function domainValues(domain: string): Promise<string[]> {
  const { rows } = await client.query<{ def: string }>(
    `select pg_get_constraintdef(c.oid) as def
       from pg_constraint c
      where c.contypid = $1::regtype`,
    [domain],
  );
  expect(rows).toHaveLength(1);
  return [...rows[0].def.matchAll(/'([^']+)'::text/g)].map((m) => m[1]);
}

async function postEntry(
  key: string,
  lines: Array<[string, number, string?]>,
): Promise<void> {
  await client.query('begin');
  try {
    const {
      rows: [entry],
    } = await client.query<{ id: string }>(
      `insert into private.ledger_entries (kind, idempotency_key) values ('test', $1) returning id`,
      [key],
    );
    for (const [account, cents, currency = 'USD'] of lines) {
      await client.query(
        `insert into private.ledger_lines (entry_id, account_code, amount_cents, currency) values ($1, $2, $3, $4)`,
        [entry.id, account, cents, currency],
      );
    }
    await client.query('commit');
  } catch (error) {
    await client.query('rollback');
    throw error;
  }
}

beforeAll(async () => {
  db = await createTestDatabase();
  client = new pg.Client({ connectionString: db.url });
  await client.connect();
  await seed(client);
});

afterAll(async () => {
  await client?.end();
  await db?.drop();
});

describe('schema matches the service code', () => {
  it('order, job and actor values', async () => {
    expect(await domainValues('public.order_state')).toEqual([...ORDER_STATES]);
    expect(await domainValues('public.order_kind')).toEqual([...ORDER_KINDS]);
    expect(await domainValues('public.fulfilment')).toEqual([...FULFILMENTS]);
    expect(await domainValues('public.actor_role')).toEqual([...ACTOR_ROLES]);
    expect(await domainValues('public.delivery_job_state')).toEqual([
      ...DELIVERY_JOB_STATES,
    ]);
    expect(await domainValues('public.delivery_provider')).toEqual([
      ...DELIVERY_PROVIDERS,
    ]);
  });

  it('ledger accounts', async () => {
    const { rows } = await client.query<{ code: string; type: string }>(
      'select code, type from private.ledger_accounts order by code',
    );
    const expected = Object.entries(LEDGER_ACCOUNTS)
      .map(([code, type]) => ({ code, type }))
      .sort((a, b) => a.code.localeCompare(b.code));
    expect(rows).toEqual(expected);
  });
});

describe('ledger', () => {
  it('commits a balanced entry', async () => {
    await postEntry('balanced-0001', [
      ['stripe_balance', 3_900],
      ['order_clearing', -3_900],
    ]);
    const { rows } = await client.query(
      `select sum(amount_cents)::int as total from private.ledger_lines`,
    );
    expect(rows[0].total).toBe(0);
  });

  it('refuses an unbalanced entry at commit', async () => {
    expect(
      await sqlState(
        postEntry('unbalanced-01', [
          ['stripe_balance', 1_000],
          ['order_clearing', -999],
        ]),
      ),
    ).toBe('23514');
  });

  it('refuses a one-line entry, an entry with no lines, and mixed currencies', async () => {
    expect(
      await sqlState(postEntry('one-line-001', [['stripe_balance', 1_000]])),
    ).toBe('23514');
    expect(await sqlState(postEntry('no-lines-001', []))).toBe('23514');
    expect(
      await sqlState(
        postEntry('mixed-ccy-01', [
          ['stripe_balance', 500, 'USD'],
          ['order_clearing', -500, 'CAD'],
        ]),
      ),
    ).toBe('23514');
  });

  it('refuses a line added later that unbalances a committed entry', async () => {
    await postEntry('later-line-1', [
      ['stripe_balance', 100],
      ['order_clearing', -100],
    ]);
    const {
      rows: [entry],
    } = await client.query<{ id: string }>(
      `select id from private.ledger_entries where idempotency_key = 'later-line-1'`,
    );
    const attempt = (async () => {
      await client.query('begin');
      try {
        await client.query(
          `insert into private.ledger_lines (entry_id, account_code, amount_cents, currency) values ($1, 'stripe_balance', 1, 'USD')`,
          [entry.id],
        );
        await client.query('commit');
      } catch (error) {
        await client.query('rollback');
        throw error;
      }
    })();
    expect(await sqlState(attempt)).toBe('23514');
  });

  it('refuses the same idempotency key twice', async () => {
    expect(
      await sqlState(
        postEntry('balanced-0001', [
          ['stripe_balance', 1],
          ['order_clearing', -1],
        ]),
      ),
    ).toBe('23505');
  });

  it('is append-only: no update, delete or truncate', async () => {
    expect(
      await sqlState(
        client.query(`update private.ledger_lines set amount_cents = 1`),
      ),
    ).toBe('55000');
    expect(
      await sqlState(client.query(`delete from private.ledger_entries`)),
    ).toBe('55000');
    expect(
      await sqlState(client.query(`truncate private.ledger_lines cascade`)),
    ).toBe('55000');
  });

  it('refuses unknown accounts and zero amounts', async () => {
    expect(
      await sqlState(
        postEntry('unknown-acct', [
          ['stripe_balance', 1],
          ['petty_cash', -1],
        ]),
      ),
    ).toBe('23503');
    expect(
      await sqlState(
        postEntry('zero-amount1', [
          ['stripe_balance', 0],
          ['order_clearing', 0],
        ]),
      ),
    ).toBe('23514');
  });
});

describe('orders', () => {
  it('moves only from the version the writer read', async () => {
    const move = (from: number) =>
      client.query(
        `update public.orders
            set state = 'placed', state_version = $2 + 1
          where id = $1 and state_version = $2`,
        [ID.aliceParcel, from],
      );
    expect((await move(0)).rowCount).toBe(1);
    expect((await move(0)).rowCount).toBe(0);
  });

  it('allows one history row per version, and history is append-only', async () => {
    const insert = () =>
      client.query(
        `insert into public.order_events (order_id, from_state, to_state, actor_role, state_version)
         values ($1, 'pending_payment', 'placed', 'system', 1)`,
        [ID.aliceParcel],
      );
    await insert();
    expect(await sqlState(insert())).toBe('23505');
    expect(
      await sqlState(client.query(`delete from public.order_events`)),
    ).toBe('55000');
  });

  it('enforces kind, store and fulfilment rules, and valid states', async () => {
    const insert = (
      kind: string,
      fulfilment: string,
      store: string | null,
      state = 'pending_payment',
    ) =>
      client.query(
        `insert into public.orders (kind, fulfilment, customer_id, store_id, state) values ($1, $2, $3, $4, $5)`,
        [kind, fulfilment, ID.alice, store, state],
      );
    expect(await sqlState(insert('parcel', 'delivery', ID.activeStore))).toBe(
      '23514',
    );
    expect(await sqlState(insert('restaurant', 'delivery', null))).toBe(
      '23514',
    );
    expect(await sqlState(insert('parcel', 'pickup', null))).toBe('23514');
    expect(
      await sqlState(
        insert('restaurant', 'delivery', ID.activeStore, 'teleported'),
      ),
    ).toBe('23514');
  });

  it('needs a courier on an own-fleet job once assigned, and one active job per direction', async () => {
    expect(
      await sqlState(
        client.query(
          `insert into public.delivery_jobs (order_id, state) values ($1, 'assigned')`,
          [ID.aliceOrder],
        ),
      ),
    ).toBe('23514');
    await client.query(
      `insert into public.delivery_jobs (order_id) values ($1)`,
      [ID.aliceOrder],
    );
    expect(
      await sqlState(
        client.query(
          `insert into public.delivery_jobs (order_id) values ($1)`,
          [ID.aliceOrder],
        ),
      ),
    ).toBe('23505');
  });
});

describe('row-level security', () => {
  const visibleOrders = async () =>
    (
      await client.query<{ id: string }>(
        'select id from public.orders order by id',
      )
    ).rows.map((r) => r.id);

  it('shows a customer only their own orders', async () => {
    await asClient(client, 'authenticated', ID.alice, async () => {
      expect(await visibleOrders()).toEqual([ID.aliceOrder, ID.aliceParcel]);
    });
    await asClient(client, 'authenticated', ID.bob, async () => {
      expect(await visibleOrders()).toEqual([ID.bobOrder]);
    });
  });

  it('shows store staff their store, and couriers the orders they carry', async () => {
    await asClient(client, 'authenticated', ID.staff, async () => {
      expect(await visibleOrders()).toEqual([ID.bobOrder]);
    });
    await asClient(client, 'authenticated', ID.courier, async () => {
      expect(await visibleOrders()).toEqual([ID.bobOrder]);
      const { rows } = await client.query(
        'select order_id from public.delivery_jobs',
      );
      expect(rows).toEqual([{ order_id: ID.bobOrder }]);
    });
  });

  it('shows signed-out visitors active stores only, and no orders', async () => {
    await asClient(client, 'anon', null, async () => {
      expect(await visibleOrders()).toEqual([]);
      const { rows } = await client.query('select id from public.stores');
      expect(rows).toEqual([{ id: ID.activeStore }]);
      const merchants = await client.query('select id from public.merchants');
      expect(merchants.rows).toEqual([]);
    });
  });

  it('lets staff see their own draft store and merchant', async () => {
    await asClient(client, 'authenticated', ID.staff, async () => {
      const stores = await client.query(
        'select id from public.stores order by id',
      );
      expect(stores.rows).toEqual([
        { id: ID.activeStore },
        { id: ID.draftStore },
      ]);
      const merchants = await client.query('select id from public.merchants');
      expect(merchants.rows).toEqual([{ id: ID.merchant }]);
    });
  });

  it('refuses client writes to orders', async () => {
    await asClient(client, 'authenticated', ID.alice, async () => {
      const state = await sqlState(
        client.query(
          `insert into public.orders (kind, fulfilment, customer_id) values ('parcel', 'delivery', $1)`,
          [ID.alice],
        ),
      );
      expect(state).toBe('42501');
    });
    await asClient(client, 'authenticated', ID.alice, async () => {
      const result = await client.query(
        `update public.orders set state = 'completed' where id = $1`,
        [ID.aliceOrder],
      );
      expect(result.rowCount).toBe(0);
    });
  });

  it('keeps the private schema out of reach of client roles', async () => {
    for (const role of ['anon', 'authenticated'] as const) {
      await asClient(
        client,
        role,
        role === 'anon' ? null : ID.alice,
        async () => {
          expect(
            await sqlState(client.query('select * from private.ledger_lines')),
          ).toBe('42501');
        },
      );
    }
  });
});
