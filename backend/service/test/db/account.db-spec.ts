import pg from 'pg';
import { PgAccountStore } from '../../src/account.js';
import {
  asClient,
  createTestDatabase,
  sqlState,
  type TestDatabase,
} from './harness.js';

const ID = {
  carol: '00000000-0000-4000-8000-0000000000c1',
  dave: '00000000-0000-4000-8000-0000000000d1',
  erin: '00000000-0000-4000-8000-0000000000e1',
  frank: '00000000-0000-4000-8000-0000000000f1',
  gina: '00000000-0000-4000-8000-0000000000a1',
  nobody: '00000000-0000-4000-8000-0000000000ff',
  merchant: '10000000-0000-4000-8000-0000000000c1',
  zone: '40000000-0000-4000-8000-0000000000c1',
  store: '20000000-0000-4000-8000-0000000000c1',
  delivered: '30000000-0000-4000-8000-0000000000c1',
  cancelled: '30000000-0000-4000-8000-0000000000c2',
  onTheWay: '30000000-0000-4000-8000-0000000000d1',
  frankJob: '80000000-0000-4000-8000-0000000000f1',
};

const ADDRESS = `'{"line1": "500 E 5th St", "line2": "Apt 4", "city": "Austin", "region": "TX", "postalCode": "78701", "instructions": "Gate 1234"}'`;
const POINT = `'POINT(-97.73789 30.26543)'`;

let db: TestDatabase;
let admin: pg.Client;
let pool: pg.Pool;
let store: PgAccountStore;

beforeAll(async () => {
  db = await createTestDatabase();
  admin = new pg.Client({ connectionString: db.url });
  await admin.connect();
  await admin.query(`
    insert into auth.users (id, email) values
      ('${ID.carol}', 'carol@example.com'), ('${ID.dave}', 'dave@example.com'),
      ('${ID.erin}', 'erin@example.com'), ('${ID.frank}', 'frank@example.com'),
      ('${ID.gina}', 'gina@example.com');
    insert into public.merchants (id, legal_name, status) values ('${ID.merchant}', 'Test Kitchen LLC', 'active');
    insert into public.zones (id, name, area, delivery_fee_cents, service_fee_bps, service_fee_max_cents, courier_base_pay_cents, courier_pay_per_mile_cents)
      values ('${ID.zone}', 'Test zone', 'MULTIPOLYGON(((-97.8 30.2, -97.6 30.2, -97.6 30.4, -97.8 30.4, -97.8 30.2)))', 299, 1000, 800, 400, 100);
    insert into public.stores (id, merchant_id, kind, name, timezone, status, zone_id, location, address_line1, city, region, postal_code)
      values ('${ID.store}', '${ID.merchant}', 'restaurant', 'Osteria Lucia', 'America/Chicago', 'active', '${ID.zone}', 'POINT(-97.74 30.27)', '100 Congress Ave', 'Austin', 'TX', '78701');
    -- Sign-up already made everyone a customer.
    insert into public.role_assignments (user_id, role, store_id)
      values ('${ID.erin}', 'merchant_staff', '${ID.store}');
    insert into public.customer_addresses (customer_id, line1, city, region, postal_code, location)
      values ('${ID.carol}', '500 E 5th St', 'Austin', 'TX', '78701', ${POINT});
    insert into public.device_tokens (token, user_id, app, platform)
      values ('carol-device-token-0001', '${ID.carol}', 'customer', 'android');
    insert into public.orders (id, kind, fulfilment, customer_id, store_id, state, dropoff_address, dropoff_point, subtotal_cents, total_cents) values
      ('${ID.delivered}', 'restaurant', 'delivery', '${ID.carol}', '${ID.store}', 'completed', ${ADDRESS}, ${POINT}, 1600, 1600),
      ('${ID.cancelled}', 'restaurant', 'delivery', '${ID.carol}', '${ID.store}', 'cancelled', ${ADDRESS}, ${POINT}, 900, 900),
      ('${ID.onTheWay}', 'restaurant', 'delivery', '${ID.dave}', '${ID.store}', 'picked_up', ${ADDRESS}, ${POINT}, 1600, 1600);
    -- Frank once delivered; his courier role has since been taken away.
    insert into public.delivery_jobs (id, order_id, courier_id, state)
      values ('${ID.frankJob}', '${ID.delivered}', '${ID.frank}', 'delivered');
  `);
  // The service's own role, so its grants are what is tested.
  pool = new pg.Pool({
    connectionString: db.url,
    options: '-c role=service_api',
    max: 2,
  });
  store = new PgAccountStore(pool);
});

afterAll(async () => {
  await pool?.end();
  await admin?.end();
  await db?.drop();
});

const count = async (sql: string, params: unknown[]) =>
  Number((await admin.query<{ n: string }>(sql, params)).rows[0]?.n);

describe('deleting a customer account', () => {
  it('deletes the person and keeps their past orders without them', async () => {
    expect(await store.deleteCustomer(ID.carol)).toBe('deleted');

    for (const [table, column] of [
      ['auth.users', 'id'],
      ['public.profiles', 'id'],
      ['public.role_assignments', 'user_id'],
      ['public.customer_addresses', 'customer_id'],
      ['public.device_tokens', 'user_id'],
    ] as const) {
      expect(
        await count(`select count(*) as n from ${table} where ${column} = $1`, [
          ID.carol,
        ]),
      ).toBe(0);
    }

    const { rows } = await admin.query<{
      customer_id: string | null;
      dropoff_address: Record<string, unknown>;
      lng: number;
      lat: number;
    }>(
      `select customer_id, dropoff_address,
              extensions.st_x(dropoff_point::extensions.geometry) as lng,
              extensions.st_y(dropoff_point::extensions.geometry) as lat
         from public.orders where id = any($1) order by id`,
      [[ID.delivered, ID.cancelled]],
    );
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.customer_id).toBeNull();
      // Only what sales tax needs: no street, unit or gate code.
      expect(row.dropoff_address).toEqual({
        city: 'Austin',
        region: 'TX',
        postalCode: '78701',
      });
      expect(row.lng).toBeCloseTo(-97.74, 6);
      expect(row.lat).toBeCloseTo(30.27, 6);
    }
    // Another customer's order is untouched.
    expect(
      await count(
        'select count(*) as n from public.orders where customer_id = $1',
        [ID.dave],
      ),
    ).toBe(1);
  });

  it('counts an account that is already gone as not found', async () => {
    expect(await store.deleteCustomer(ID.nobody)).toBe('not_found');
    expect(await store.deleteCustomer(ID.carol)).toBe('not_found');
  });

  it('waits while an order is still on its way', async () => {
    expect(await store.deleteCustomer(ID.dave)).toBe('open_orders');
    expect(
      await count('select count(*) as n from auth.users where id = $1', [
        ID.dave,
      ]),
    ).toBe(1);
  });

  it('leaves store staff and couriers, past or present, to an admin', async () => {
    expect(await store.deleteCustomer(ID.erin)).toBe('staff_account');
    expect(await store.deleteCustomer(ID.frank)).toBe('staff_account');
    expect(
      await count('select count(*) as n from auth.users where id = any($1)', [
        [ID.erin, ID.frank],
      ]),
    ).toBe(2);
  });

  it('is out of reach of app users', async () => {
    for (const role of ['anon', 'authenticated'] as const) {
      const state = await asClient(admin, role, ID.gina, () =>
        sqlState(
          admin.query('select private.delete_customer_account($1)', [ID.gina]),
        ),
      );
      expect(state).toBe('42501');
    }
    expect(
      await count('select count(*) as n from auth.users where id = $1', [
        ID.gina,
      ]),
    ).toBe(1);
  });
});
