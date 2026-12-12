import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { asClient, createTestDatabase, type TestDatabase } from './harness.js';

const SEED = join(import.meta.dirname, '../../../supabase/seed.sql');

let db: TestDatabase;
let client: pg.Client;

beforeAll(async () => {
  db = await createTestDatabase();
  client = new pg.Client({ connectionString: db.url });
  await client.connect();
});

afterAll(async () => {
  await client?.end();
  await db?.drop();
});

describe('the local seed', () => {
  it('loads on top of the migrations, as an active restaurant with a menu', async () => {
    await client.query(readFileSync(SEED, 'utf8'));
    await asClient(client, 'anon', null, async () => {
      const { rows } = await client.query<{
        name: string;
        items: number;
        groups: number;
        hours: number;
      }>(
        `select s.name,
                (select count(*)::int from public.store_items i where i.store_id = s.id) as items,
                (select count(*)::int from public.modifier_groups g where g.store_id = s.id) as groups,
                (select count(*)::int from public.store_hours h where h.store_id = s.id) as hours
           from public.stores s`,
      );
      expect(rows).toEqual([
        { name: 'Osteria Lucia', items: 8, groups: 3, hours: 7 },
      ]);
    });
  });
});
