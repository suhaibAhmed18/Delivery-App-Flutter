import pg from 'pg';
import { etaRange } from '../../src/modules/browse/home.js';
import { PgHomeReader } from '../../src/modules/browse/pg-home-reader.js';
import { createTestDatabase, type TestDatabase } from './harness.js';

const ID = {
  austin: '40000000-0000-4000-8000-000000000001',
  dallas: '40000000-0000-4000-8000-000000000002',
  merchant: '10000000-0000-4000-8000-000000000001',
  suspended: '10000000-0000-4000-8000-000000000002',
  near: '20000000-0000-4000-8000-000000000001',
  late: '20000000-0000-4000-8000-000000000002',
  paused: '20000000-0000-4000-8000-000000000003',
  draft: '20000000-0000-4000-8000-000000000004',
  tooFar: '20000000-0000-4000-8000-000000000005',
  ofSuspended: '20000000-0000-4000-8000-000000000006',
  inPausedZone: '20000000-0000-4000-8000-000000000007',
};

// Downtown Austin, by the Capitol.
const HERE = { lat: 30.2672, lng: -97.7431 };
// In America/Chicago: Wednesday 01:30, then Wednesday noon.
const WEDNESDAY_NIGHT = new Date('2026-12-09T07:30:00Z');
const WEDNESDAY_NOON = new Date('2026-12-09T18:00:00Z');

let testDb: TestDatabase;
let admin: pg.Client;
let pool: pg.Pool;
let reader: PgHomeReader;

async function addStore(
  id: string,
  options: {
    point: string;
    status?: string;
    merchant?: string;
    zone?: string;
    radiusM?: number;
    prepMinutes?: number;
    accepting?: boolean;
    hours: ReadonlyArray<readonly [number, string, string]>;
  },
): Promise<void> {
  await admin.query(
    `insert into public.stores (
       id, merchant_id, kind, name, timezone, status, zone_id, location,
       address_line1, city, region, postal_code, delivery_radius_m,
       prep_minutes, accepting_orders, image_url
     ) values ($1, $2, 'restaurant', $3, 'America/Chicago', $4, $5, $6,
       '1 Congress Ave', 'Austin', 'TX', '78701', $7, $8, $9, $10)`,
    [
      id,
      options.merchant ?? ID.merchant,
      `Store ${id.slice(-1)}`,
      options.status ?? 'active',
      options.zone ?? ID.austin,
      options.point,
      options.radiusM ?? 5000,
      options.prepMinutes ?? 20,
      options.accepting ?? true,
      `https://images.example.com/${id}.jpg`,
    ],
  );
  for (const [weekday, opensAt, closesAt] of options.hours) {
    await admin.query(
      `insert into public.store_hours (store_id, weekday, opens_at, closes_at)
       values ($1, $2, $3, $4)`,
      [id, weekday, opensAt, closesAt],
    );
  }
}

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6].map(
  (day) => [day, '00:00', '23:59'] as const,
);

beforeAll(async () => {
  testDb = await createTestDatabase();
  admin = new pg.Client({ connectionString: testDb.url });
  await admin.connect();
  await admin.query(
    `insert into public.zones (
       id, name, area, status, delivery_fee_cents, service_fee_bps,
       service_fee_max_cents, courier_base_pay_cents, courier_pay_per_mile_cents
     ) values
       ($1, 'Austin', 'MULTIPOLYGON(((-97.8 30.2, -97.6 30.2, -97.6 30.4, -97.8 30.4, -97.8 30.2)))',
        'active', 299, 1000, 800, 400, 100),
       ($2, 'Dallas', 'MULTIPOLYGON(((-96.9 32.7, -96.7 32.7, -96.7 32.9, -96.9 32.9, -96.9 32.7)))',
        'paused', 199, 500, 800, 400, 100)`,
    [ID.austin, ID.dallas],
  );
  await admin.query(
    `insert into public.merchants (id, legal_name, status) values
       ($1, 'Open Kitchens LLC', 'active'), ($2, 'Suspended LLC', 'suspended')`,
    [ID.merchant, ID.suspended],
  );
  // About 150 m away; open Wednesdays from 11:00 to 22:00.
  await addStore(ID.near, {
    point: 'POINT(-97.7425 30.2685)',
    hours: [[3, '11:00', '22:00']],
  });
  // About 1.6 km away; open Tuesday night from 22:00 to 02:00.
  await addStore(ID.late, {
    point: 'POINT(-97.75 30.28)',
    prepMinutes: 15,
    hours: [[2, '22:00', '02:00']],
  });
  // About 1.5 km away; open around the clock but not taking orders.
  await addStore(ID.paused, {
    point: 'POINT(-97.73 30.26)',
    accepting: false,
    hours: EVERY_DAY,
  });
  await addStore(ID.draft, {
    point: 'POINT(-97.7430 30.2673)',
    status: 'draft',
    hours: EVERY_DAY,
  });
  // About 12 km away, delivering only 3 km.
  await addStore(ID.tooFar, {
    point: 'POINT(-97.65 30.35)',
    radiusM: 3000,
    hours: EVERY_DAY,
  });
  await addStore(ID.ofSuspended, {
    point: 'POINT(-97.7432 30.2671)',
    merchant: ID.suspended,
    hours: EVERY_DAY,
  });
  await addStore(ID.inPausedZone, {
    point: 'POINT(-97.7433 30.2670)',
    zone: ID.dallas,
    hours: EVERY_DAY,
  });

  // The service's own role, so its grants and policies are what is tested.
  pool = new pg.Pool({
    connectionString: testDb.url,
    options: '-c role=service_api',
    max: 2,
  });
  reader = new PgHomeReader(pool);
});

afterAll(async () => {
  await pool?.end();
  await admin?.end();
  await testDb?.drop();
});

describe('home', () => {
  it('lists open stores first, then the closest', async () => {
    const night = await reader.home(HERE, WEDNESDAY_NIGHT);
    expect(night.deliverable).toBe(true);
    expect(night.stores.map((s) => [s.id, s.isOpen])).toEqual([
      [ID.paused, true],
      [ID.late, true],
      [ID.near, false],
    ]);

    const noon = await reader.home(HERE, WEDNESDAY_NOON);
    expect(noon.stores.map((s) => [s.id, s.isOpen])).toEqual([
      [ID.near, true],
      [ID.paused, true],
      [ID.late, false],
    ]);
  });

  it('leaves out stores that are not live or do not reach the point', async () => {
    const { stores } = await reader.home(HERE, WEDNESDAY_NOON);
    const ids = stores.map((s) => s.id);
    for (const hidden of [
      ID.draft,
      ID.tooFar,
      ID.ofSuspended,
      ID.inPausedZone,
    ]) {
      expect(ids).not.toContain(hidden);
    }
  });

  it("prices each card from its zone and says when a store won't take orders", async () => {
    const { stores } = await reader.home(HERE, WEDNESDAY_NOON);
    const near = stores.find((s) => s.id === ID.near)!;
    expect(near).toMatchObject({
      name: 'Store 1',
      imageUrl: `https://images.example.com/${ID.near}.jpg`,
      acceptingOrders: true,
      deliveryFeeCents: 299,
      serviceFeeBps: 1000,
    });
    expect(near.distanceM).toBeGreaterThan(100);
    expect(near.distanceM).toBeLessThan(200);
    expect(near.eta).toEqual(etaRange(20, near.distanceM));

    const paused = stores.find((s) => s.id === ID.paused)!;
    expect(paused.acceptingOrders).toBe(false);
  });

  it('offers restaurants only where a live zone delivers', async () => {
    const austin = await reader.home(HERE, WEDNESDAY_NOON);
    expect(
      austin.verticals.find((tile) => tile.vertical === 'restaurants'),
    ).toEqual({ vertical: 'restaurants', status: 'live' });

    // New York, outside every zone; Dallas, inside a paused one.
    for (const point of [
      { lat: 40.7128, lng: -74.006 },
      { lat: 32.8, lng: -96.8 },
    ]) {
      const home = await reader.home(point, WEDNESDAY_NOON);
      expect(home.deliverable).toBe(false);
      expect(home.stores).toEqual([]);
      expect(home.verticals.every((t) => t.status === 'coming_soon')).toBe(
        true,
      );
    }
  });
});
