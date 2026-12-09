import pg from 'pg';
import {
  asClient,
  createTestDatabase,
  sqlState,
  type TestDatabase,
} from './harness.js';

const ID = {
  alice: '00000000-0000-4000-8000-00000000000a',
  bob: '00000000-0000-4000-8000-00000000000b',
  draftStaff: '00000000-0000-4000-8000-00000000000c',
  courier: '00000000-0000-4000-8000-00000000000d',
  courier2: '00000000-0000-4000-8000-00000000000e',
  owner: '00000000-0000-4000-8000-00000000000f',
  merchant: '10000000-0000-4000-8000-000000000001',
  zone: '40000000-0000-4000-8000-000000000001',
  activeStore: '20000000-0000-4000-8000-000000000001',
  draftStore: '20000000-0000-4000-8000-000000000002',
  activeCategory: '50000000-0000-4000-8000-000000000001',
  draftCategory: '50000000-0000-4000-8000-000000000002',
  activeItem: '60000000-0000-4000-8000-000000000001',
  draftItem: '60000000-0000-4000-8000-000000000002',
  activeGroup: '70000000-0000-4000-8000-000000000001',
  draftGroup: '70000000-0000-4000-8000-000000000002',
  aliceOrder: '30000000-0000-4000-8000-000000000001',
  doneOrder: '30000000-0000-4000-8000-000000000002',
  bobOrder: '30000000-0000-4000-8000-000000000003',
  activeJob: '80000000-0000-4000-8000-000000000001',
  doneJob: '80000000-0000-4000-8000-000000000002',
  openJob: '80000000-0000-4000-8000-000000000003',
  openOffer: '90000000-0000-4000-8000-000000000001',
};

// A square around downtown Austin, a store inside it, and an address nearby.
const ZONE_AREA =
  'MULTIPOLYGON(((-97.8 30.2, -97.6 30.2, -97.6 30.4, -97.8 30.4, -97.8 30.2)))';
const STORE_POINT = 'POINT(-97.74 30.27)';
const HOME = `'{"line1": "1 Main St", "city": "Austin"}', 'POINT(-97.75 30.28)'`;

let db: TestDatabase;
let client: pg.Client;

async function seed(c: pg.Client): Promise<void> {
  await c.query(`
    insert into auth.users (id, email) values
      ('${ID.alice}', 'alice@example.com'), ('${ID.bob}', 'bob@example.com'),
      ('${ID.draftStaff}', 'staff@example.com'), ('${ID.courier}', 'courier@example.com'),
      ('${ID.courier2}', 'courier2@example.com'), ('${ID.owner}', 'owner@example.com');
    insert into public.merchants (id, legal_name, status, commission_bps)
      values ('${ID.merchant}', 'Test Kitchen LLC', 'active', 1500);
    insert into public.zones (id, name, area, delivery_fee_cents, service_fee_bps, service_fee_max_cents, courier_base_pay_cents, courier_pay_per_mile_cents)
      values ('${ID.zone}', 'Test zone', '${ZONE_AREA}', 299, 1000, 800, 400, 100);
    insert into public.stores (id, merchant_id, kind, name, timezone, status, zone_id, location, address_line1, city, region, postal_code)
      values ('${ID.activeStore}', '${ID.merchant}', 'restaurant', 'Osteria Lucia', 'America/Chicago', 'active', '${ID.zone}', '${STORE_POINT}', '100 Congress Ave', 'Austin', 'TX', '78701');
    insert into public.stores (id, merchant_id, kind, name, timezone, status)
      values ('${ID.draftStore}', '${ID.merchant}', 'restaurant', 'Draft Kitchen', 'America/Chicago', 'draft');
    insert into public.role_assignments (user_id, role, store_id) values
      ('${ID.draftStaff}', 'merchant_staff', '${ID.draftStore}'),
      ('${ID.owner}', 'merchant_owner', '${ID.activeStore}'),
      ('${ID.courier}', 'courier', null),
      ('${ID.courier2}', 'courier', null);
    insert into public.menu_categories (id, store_id, name) values
      ('${ID.activeCategory}', '${ID.activeStore}', 'Pasta'),
      ('${ID.draftCategory}', '${ID.draftStore}', 'Coming soon');
    insert into public.store_items (id, store_id, category_id, name, price_cents) values
      ('${ID.activeItem}', '${ID.activeStore}', '${ID.activeCategory}', 'Cacio e pepe', 1600),
      ('${ID.draftItem}', '${ID.draftStore}', '${ID.draftCategory}', 'Secret dish', 900);
    insert into public.modifier_groups (id, store_id, name, min_choices, max_choices) values
      ('${ID.activeGroup}', '${ID.activeStore}', 'Size', 1, 1),
      ('${ID.draftGroup}', '${ID.draftStore}', 'Spice', 0, 1);
    insert into public.modifier_options (group_id, store_id, name, price_cents)
      values ('${ID.activeGroup}', '${ID.activeStore}', 'Large', 300);
    insert into public.item_modifier_groups (item_id, group_id, store_id)
      values ('${ID.activeItem}', '${ID.activeGroup}', '${ID.activeStore}');
    insert into public.customer_addresses (customer_id, line1, city, region, postal_code, location) values
      ('${ID.alice}', '1 Main St', 'Austin', 'TX', '78701', 'POINT(-97.75 30.28)'),
      ('${ID.bob}', '2 Main St', 'Austin', 'TX', '78701', 'POINT(-97.76 30.29)');
    insert into public.device_tokens (token, user_id, app, platform)
      values ('alice-device-token-0001', '${ID.alice}', 'customer', 'android');
    insert into public.orders (id, kind, fulfilment, customer_id, store_id, dropoff_address, dropoff_point, subtotal_cents, total_cents) values
      ('${ID.aliceOrder}', 'restaurant', 'delivery', '${ID.alice}', '${ID.activeStore}', ${HOME}, 1600, 1600),
      ('${ID.doneOrder}', 'restaurant', 'delivery', '${ID.alice}', '${ID.activeStore}', ${HOME}, 1600, 1600),
      ('${ID.bobOrder}', 'restaurant', 'delivery', '${ID.bob}', '${ID.activeStore}', ${HOME}, 1600, 1600);
    insert into public.order_lines (order_id, name, unit_price_cents, quantity, line_total_cents)
      values ('${ID.aliceOrder}', 'Cacio e pepe', 1600, 1, 1600);
    insert into public.delivery_jobs (id, order_id, courier_id, state) values
      ('${ID.activeJob}', '${ID.aliceOrder}', '${ID.courier}', 'picked_up'),
      ('${ID.doneJob}', '${ID.doneOrder}', '${ID.courier}', 'delivered'),
      ('${ID.openJob}', '${ID.bobOrder}', null, 'offered');
    insert into public.delivery_offers (id, job_id, courier_id, store_name, pickup_address, dropoff_area, pay_cents, distance_m, pickup_distance_m, expires_at)
      values ('${ID.openOffer}', '${ID.openJob}', '${ID.courier2}', 'Osteria Lucia', '100 Congress Ave', 'Austin 78701', 650, 1500, 800, now() + interval '1 minute');
  `);
}

/** Runs `fn` in a transaction as the service's role, then rolls back. */
async function asService<T>(fn: () => Promise<T>): Promise<T> {
  await client.query('begin');
  try {
    await client.query('set local role service_api');
    return await fn();
  } finally {
    await client.query('rollback');
  }
}

/** Runs one statement inside the current transaction; a failure is undone. */
async function attempt(sql: string, params: unknown[] = []) {
  await client.query('savepoint attempt');
  const state = await sqlState(client.query(sql, params));
  await client.query(
    state ? 'rollback to savepoint attempt' : 'release savepoint attempt',
  );
  return state;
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

describe('stores and menus', () => {
  const visibleItems = async () =>
    (
      await client.query<{ id: string }>(
        'select id from public.store_items order by id',
      )
    ).rows.map((r) => r.id);

  it('shows active menus to everyone, and a draft menu only to its staff', async () => {
    await asClient(client, 'anon', null, async () => {
      expect(await visibleItems()).toEqual([ID.activeItem]);
      const options = await client.query(
        'select name from public.modifier_options',
      );
      expect(options.rows).toEqual([{ name: 'Large' }]);
    });
    await asClient(client, 'authenticated', ID.alice, async () => {
      expect(await visibleItems()).toEqual([ID.activeItem]);
    });
    await asClient(client, 'authenticated', ID.draftStaff, async () => {
      expect(await visibleItems()).toEqual([ID.activeItem, ID.draftItem]);
    });
  });

  it('keeps zone pricing away from clients', async () => {
    for (const [role, user] of [
      ['anon', null],
      ['authenticated', ID.alice],
    ] as const) {
      await asClient(client, role, user, async () => {
        expect(
          await sqlState(client.query('select id from public.zones')),
        ).toBe('42501');
      });
    }
  });

  it('needs a zone, location and address before a store goes live', async () => {
    expect(
      await sqlState(
        client.query(
          `update public.stores set status = 'active' where id = $1`,
          [ID.draftStore],
        ),
      ),
    ).toBe('23514');
  });

  it('keeps categories and modifier groups within their own store', async () => {
    expect(
      await sqlState(
        client.query(
          `insert into public.store_items (store_id, category_id, name, price_cents) values ($1, $2, 'x', 100)`,
          [ID.activeStore, ID.draftCategory],
        ),
      ),
    ).toBe('23503');
    expect(
      await sqlState(
        client.query(
          `insert into public.item_modifier_groups (item_id, group_id, store_id) values ($1, $2, $3)`,
          [ID.activeItem, ID.draftGroup, ID.activeStore],
        ),
      ),
    ).toBe('23503');
  });
});

describe('orders and money', () => {
  it('refuses order and quote totals that do not add up', async () => {
    expect(
      await sqlState(
        client.query(
          `insert into public.orders (kind, fulfilment, customer_id, store_id, dropoff_address, dropoff_point, subtotal_cents, delivery_fee_cents, total_cents)
           values ('restaurant', 'delivery', $1, $2, ${HOME}, 1600, 299, 1600)`,
          [ID.alice, ID.activeStore],
        ),
      ),
    ).toBe('23514');
    const quote = (subtotal: number, total: number) =>
      client.query(
        `insert into private.order_quotes (customer_id, store_id, zone_id, lines, dropoff_address, dropoff_point, pricing,
           subtotal_cents, delivery_fee_cents, service_fee_cents, small_order_fee_cents, tax_cents, total_cents, expires_at)
         values ($1, $2, $3, '[{}]', '{}', 'POINT(-97.75 30.28)', '{}', $4, 0, 0, 0, 0, $5, now())`,
        [ID.alice, ID.activeStore, ID.zone, subtotal, total],
      );
    expect(await sqlState(quote(1600, 1599))).toBe('23514');
    // Stripe's minimum charge.
    expect(await sqlState(quote(49, 49))).toBe('23514');
    expect(await sqlState(quote(50, 50))).toBeNull();
  });

  it('refuses a delivery order without a drop-off', async () => {
    expect(
      await sqlState(
        client.query(
          `insert into public.orders (kind, fulfilment, customer_id, store_id) values ('restaurant', 'delivery', $1, $2)`,
          [ID.alice, ID.activeStore],
        ),
      ),
    ).toBe('23514');
  });

  it('keeps order lines as they were bought', async () => {
    expect(
      await sqlState(
        client.query('update public.order_lines set quantity = 2'),
      ),
    ).toBe('55000');
    expect(await sqlState(client.query('delete from public.order_lines'))).toBe(
      '55000',
    );
  });

  it('never captures more than the hold, or refunds more than the capture', async () => {
    const payment = (captured: number, refunded: number) =>
      client.query(
        `insert into private.payments (order_id, intent_id, status, amount_cents, captured_cents, refunded_cents)
         values ($1, 'pi_test1', 'captured', 1600, $2, $3)`,
        [ID.bobOrder, captured, refunded],
      );
    expect(await sqlState(payment(1601, 0))).toBe('23514');
    expect(await sqlState(payment(1600, 1601))).toBe('23514');
    expect(
      await sqlState(
        client.query(
          `insert into private.payments (order_id, status, amount_cents) values ($1, 'authorized', 1600)`,
          [ID.bobOrder],
        ),
      ),
    ).toBe('23514');
  });
});

describe('client access', () => {
  it('shows customers their own addresses and devices, and lets no client write them', async () => {
    await asClient(client, 'authenticated', ID.alice, async () => {
      const addresses = await client.query(
        'select line1 from public.customer_addresses',
      );
      expect(addresses.rows).toEqual([{ line1: '1 Main St' }]);
      const tokens = await client.query('select app from public.device_tokens');
      expect(tokens.rows).toEqual([{ app: 'customer' }]);
      for (const sql of [
        `insert into public.customer_addresses (customer_id, line1, city, region, postal_code, location)
           values ('${ID.alice}', '3 Main St', 'Austin', 'TX', '78701', 'POINT(-97.75 30.28)')`,
        `update public.customer_addresses set line1 = 'x'`,
        `insert into public.device_tokens (token, user_id, app, platform)
           values ('another-device-token-01', '${ID.alice}', 'customer', 'ios')`,
      ]) {
        expect(await attempt(sql), sql).toBe('42501');
      }
    });
    await asClient(client, 'authenticated', ID.bob, async () => {
      const tokens = await client.query(
        'select token from public.device_tokens',
      );
      expect(tokens.rows).toEqual([]);
    });
  });

  it('shows order lines with their order', async () => {
    const lines = () =>
      client.query<{ order_id: string }>(
        'select order_id from public.order_lines',
      );
    await asClient(client, 'authenticated', ID.alice, async () => {
      expect((await lines()).rows).toEqual([{ order_id: ID.aliceOrder }]);
    });
    await asClient(client, 'authenticated', ID.bob, async () => {
      expect((await lines()).rows).toEqual([]);
    });
  });

  it('shows a courier an order only while carrying it, and only their own offers', async () => {
    await asClient(client, 'authenticated', ID.courier, async () => {
      const orders = await client.query('select id from public.orders');
      expect(orders.rows).toEqual([{ id: ID.aliceOrder }]);
      const offers = await client.query(
        'select id from public.delivery_offers',
      );
      expect(offers.rows).toEqual([]);
    });
    await asClient(client, 'authenticated', ID.courier2, async () => {
      const offers = await client.query<{ id: string }>(
        'select id from public.delivery_offers',
      );
      expect(offers.rows).toEqual([{ id: ID.openOffer }]);
      // An offer shows the area, never the address, before it is accepted.
      const orders = await client.query('select id from public.orders');
      expect(orders.rows).toEqual([]);
    });
  });

  it('keeps quotes, payments, webhooks and courier positions private', async () => {
    for (const table of [
      'order_quotes',
      'payments',
      'webhook_events',
      'courier_status',
      'courier_locations',
    ]) {
      await asClient(client, 'authenticated', ID.alice, async () => {
        expect(
          await sqlState(client.query(`select * from private.${table}`)),
          table,
        ).toBe('42501');
      });
    }
  });
});

describe('dispatch', () => {
  it('allows one open offer per job and per courier, and one active job per courier', async () => {
    const offer = (job: string, courier: string) =>
      client.query(
        `insert into public.delivery_offers (job_id, courier_id, store_name, pickup_address, dropoff_area, pay_cents, distance_m, pickup_distance_m, expires_at)
         values ($1, $2, 'Osteria Lucia', '100 Congress Ave', 'Austin 78701', 650, 1500, 800, now() + interval '1 minute')`,
        [job, courier],
      );
    expect(await sqlState(offer(ID.openJob, ID.courier))).toBe('23505');
    expect(await sqlState(offer(ID.activeJob, ID.courier2))).toBe('23505');
    expect(
      await sqlState(
        client.query(
          `update public.delivery_jobs set state = 'assigned', courier_id = $1 where id = $2`,
          [ID.courier, ID.openJob],
        ),
      ),
    ).toBe('23505');
  });

  it('refuses an answered offer without the time it was answered', async () => {
    expect(
      await sqlState(
        client.query(
          `update public.delivery_offers set response = 'accepted' where id = $1`,
          [ID.openOffer],
        ),
      ),
    ).toBe('23514');
  });
});

describe('realtime', () => {
  const TOPICS = {
    aliceOrder: `order:${ID.aliceOrder}`,
    store: `store:${ID.activeStore}`,
    courier: `courier:${ID.courier}`,
    malformed: 'order:not-a-uuid',
  };

  beforeAll(async () => {
    for (const topic of Object.values(TOPICS)) {
      await client.query(
        `insert into realtime.messages (topic, extension, payload, event, private)
         values ($1, 'broadcast', '{}', 'test', true)`,
        [topic],
      );
    }
  });

  /** Whether Realtime would let this user join the private topic. */
  const canListen = (user: string | null, topic: string) =>
    asClient(client, user ? 'authenticated' : 'anon', user, async () => {
      await client.query(`select set_config('realtime.topic', $1, true)`, [
        topic,
      ]);
      const { rows } = await client.query<{ n: string }>(
        'select count(*) as n from realtime.messages where topic = $1',
        [topic],
      );
      return Number(rows[0].n) > 0;
    });

  it('lets only the order, store and courier people listen to their topics', async () => {
    const cases: Array<[string | null, string, boolean]> = [
      [ID.alice, TOPICS.aliceOrder, true],
      [ID.owner, TOPICS.aliceOrder, true],
      [ID.courier, TOPICS.aliceOrder, true],
      [ID.bob, TOPICS.aliceOrder, false],
      [ID.draftStaff, TOPICS.aliceOrder, false],
      [null, TOPICS.aliceOrder, false],
      [ID.owner, TOPICS.store, true],
      [ID.draftStaff, TOPICS.store, false],
      [ID.alice, TOPICS.store, false],
      [ID.courier, TOPICS.courier, true],
      [ID.courier2, TOPICS.courier, false],
      [ID.alice, TOPICS.malformed, false],
    ];
    for (const [user, topic, allowed] of cases) {
      expect(await canListen(user, topic), `${user} on ${topic}`).toBe(allowed);
    }
  });

  it('lets no client broadcast', async () => {
    await asClient(client, 'authenticated', ID.alice, async () => {
      expect(
        await sqlState(
          client.query(
            `insert into realtime.messages (topic, extension, payload, event, private)
             values ($1, 'broadcast', '{}', 'fake', true)`,
            [TOPICS.aliceOrder],
          ),
        ),
      ).toBe('42501');
    });
    await asClient(client, 'authenticated', ID.alice, async () => {
      expect(
        await sqlState(
          client.query(`select private.broadcast($1, 'fake', '{}')`, [
            TOPICS.aliceOrder,
          ]),
        ),
      ).toBe('42501');
    });
  });

  it('broadcasts for the service on known topics only', async () => {
    await asService(async () => {
      await client.query(`select private.broadcast($1, 'order.updated', $2)`, [
        TOPICS.aliceOrder,
        { orderId: ID.aliceOrder, state: 'ready', version: 3 },
      ]);
      expect(
        await attempt(`select private.broadcast('admin:everyone', 'x', '{}')`),
      ).toBe('22023');
    });
    // Rolled back with the transaction that sent it.
    const { rows } = await client.query(
      `select count(*)::int as n from realtime.messages where event = 'order.updated'`,
    );
    expect(rows).toEqual([{ n: 0 }]);
    await client.query('begin');
    await client.query('set local role service_api');
    await client.query(`select private.broadcast($1, 'order.updated', '{}')`, [
      TOPICS.aliceOrder,
    ]);
    await client.query('commit');
    const after = await client.query(
      `select topic, private from realtime.messages where event = 'order.updated'`,
    );
    expect(after.rows).toEqual([{ topic: TOPICS.aliceOrder, private: true }]);
  });
});

describe('the service role', () => {
  it('writes an order with its lines, history, outbox row and a balanced ledger entry', async () => {
    await asService(async () => {
      const {
        rows: [order],
      } = await client.query<{ id: string }>(
        `insert into public.orders (kind, fulfilment, customer_id, store_id, dropoff_address, dropoff_point, subtotal_cents, delivery_fee_cents, total_cents)
         values ('restaurant', 'delivery', $1, $2, ${HOME}, 1600, 299, 1899) returning id`,
        [ID.bob, ID.activeStore],
      );
      await client.query(
        `insert into public.order_lines (order_id, name, unit_price_cents, quantity, line_total_cents)
         values ($1, 'Cacio e pepe', 1600, 1, 1600)`,
        [order.id],
      );
      const moved = await client.query(
        `update public.orders set state = 'placed', state_version = 1 where id = $1 and state_version = 0`,
        [order.id],
      );
      expect(moved.rowCount).toBe(1);
      await client.query(
        `insert into public.order_events (order_id, from_state, to_state, actor_role, state_version)
         values ($1, 'pending_payment', 'placed', 'system', 1)`,
        [order.id],
      );
      const {
        rows: [entry],
      } = await client.query<{ id: string }>(
        `insert into private.ledger_entries (order_id, kind, idempotency_key) values ($1, 'capture', $2) returning id`,
        [order.id, `capture:${order.id}`],
      );
      await client.query(
        `insert into private.ledger_lines (entry_id, account_code, amount_cents, currency)
         values ($1, 'stripe_balance', 1899, 'USD'), ($1, 'order_clearing', -1899, 'USD')`,
        [entry.id],
      );
      await client.query(
        `insert into private.outbox (topic, payload) values ('payment.capture', $1)`,
        [{ orderId: order.id }],
      );
      // Fires the commit-time ledger check now.
      expect(await attempt('set constraints all immediate')).toBeNull();
    });
  });

  it('cannot post an unbalanced ledger entry', async () => {
    await asService(async () => {
      const {
        rows: [entry],
      } = await client.query<{ id: string }>(
        `insert into private.ledger_entries (kind, idempotency_key) values ('test', 'unbalanced-by-service') returning id`,
      );
      await client.query(
        `insert into private.ledger_lines (entry_id, account_code, amount_cents, currency)
         values ($1, 'stripe_balance', 1899, 'USD'), ($1, 'order_clearing', -1800, 'USD')`,
        [entry.id],
      );
      expect(await attempt('set constraints all immediate')).toBe('23514');
    });
  });

  it('finds stores that deliver to a point, and the zone it is in', async () => {
    await asService(async () => {
      const point = `extensions.st_setsrid(extensions.st_makepoint($1, $2), 4326)::extensions.geography`;
      const stores = await client.query(
        `select id from public.stores
          where status = 'active'
            and extensions.st_dwithin(location, ${point}, delivery_radius_m)`,
        [-97.75, 30.28],
      );
      expect(stores.rows).toEqual([{ id: ID.activeStore }]);
      const far = await client.query(
        `select id from public.stores
          where extensions.st_dwithin(location, ${point}, delivery_radius_m)`,
        [-97.0, 31.0],
      );
      expect(far.rows).toEqual([]);
      const zones = await client.query(
        `select id from public.zones where extensions.st_covers(area, ${point})`,
        [-97.75, 30.28],
      );
      expect(zones.rows).toEqual([{ id: ID.zone }]);
    });
  });

  it('finds a user by email, which no client can', async () => {
    await asService(async () => {
      const { rows } = await client.query(
        `select private.user_id_by_email('Alice@Example.com') as id`,
      );
      expect(rows).toEqual([{ id: ID.alice }]);
    });
    await asClient(client, 'authenticated', ID.alice, async () => {
      expect(
        await sqlState(
          client.query(`select private.user_id_by_email('bob@example.com')`),
        ),
      ).toBe('42501');
    });
  });
});
