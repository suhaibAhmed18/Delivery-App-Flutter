import pg from 'pg';
import { Database } from '../../src/db/database.js';
import type { ItemInput } from '../../src/modules/menu/menu-input.js';
import {
  type Actor,
  type CatalogItem,
  PgMenuStore,
} from '../../src/modules/menu/menu-store.js';
import {
  asClient,
  createTestDatabase,
  sqlState,
  type TestDatabase,
} from './harness.js';

const ID = {
  owner: '00000000-0000-4000-8000-00000000b001',
  staff: '00000000-0000-4000-8000-00000000b002',
  otherOwner: '00000000-0000-4000-8000-00000000b003',
  customer: '00000000-0000-4000-8000-00000000b004',
  merchant: '00000000-0000-4000-8000-00000000b0a0',
  store: '00000000-0000-4000-8000-00000000b0a1',
  otherStore: '00000000-0000-4000-8000-00000000b0a2',
};
const OWNER: Actor = { userId: ID.owner, role: 'merchant_owner' };
const STAFF: Actor = { userId: ID.staff, role: 'merchant_staff' };
const PHOTO = 'b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e';
const photoUrl = (store: string) =>
  `https://127.0.0.1:54321/storage/v1/object/public/store-photos/${store}/${PHOTO}.jpg`;

let db: TestDatabase;
let admin: pg.Client;
let pool: pg.Pool;
let menu: PgMenuStore;

beforeAll(async () => {
  db = await createTestDatabase();
  admin = new pg.Client({ connectionString: db.url });
  await admin.connect();
  await admin.query(
    `insert into auth.users (id, email) values
       ($1, 'owner@example.com'), ($2, 'staff@example.com'),
       ($3, 'other@example.com'), ($4, 'customer@example.com')`,
    [ID.owner, ID.staff, ID.otherOwner, ID.customer],
  );
  await admin.query(
    `insert into public.merchants (id, legal_name) values ($1, 'Lucia LLC')`,
    [ID.merchant],
  );
  await admin.query(
    `insert into public.stores (id, merchant_id, kind, name, timezone) values
       ($1, $3, 'restaurant', 'Lucia''s Taquería', 'America/Chicago'),
       ($2, $3, 'restaurant', 'Osteria Lucia', 'America/Chicago')`,
    [ID.store, ID.otherStore, ID.merchant],
  );
  await admin.query(
    `insert into public.role_assignments (user_id, role, store_id) values
       ($1, 'merchant_owner', $4), ($2, 'merchant_staff', $4), ($3, 'merchant_owner', $5)`,
    [ID.owner, ID.staff, ID.otherOwner, ID.store, ID.otherStore],
  );
  // The service's own role, so its grants and policies are what is tested.
  pool = new pg.Pool({
    connectionString: db.url,
    options: '-c role=service_api',
    max: 4,
  });
  menu = new PgMenuStore(new Database(pool));
});

afterAll(async () => {
  await pool?.end();
  await admin?.end();
  await db?.drop();
});

const item = (change: Partial<ItemInput> = {}): ItemInput => ({
  name: 'Al pastor',
  description: null,
  priceCents: 475,
  categoryId: null,
  imageUrl: null,
  isAvailable: true,
  modifierGroupIds: [],
  ...change,
});

const created = <T>(value: T | string): T => {
  expect(typeof value).not.toBe('string');
  return value as T;
};

const auditRows = async (action: string) =>
  (
    await admin.query<{
      actor_id: string;
      actor_role: string;
      before: unknown;
      after: unknown;
    }>(
      `select actor_id, actor_role, before, after from private.audit_log
        where action = $1 order by id`,
      [action],
    )
  ).rows;

describe('menu (database, as service_api)', () => {
  it('builds a menu in order, scoped to the store, with an audit trail', async () => {
    const tacos = created(await menu.createCategory(ID.store, 'Tacos', OWNER));
    const drinks = created(
      await menu.createCategory(ID.store, 'Drinks', OWNER),
    );
    expect([tacos.position, drinks.position]).toEqual([0, 1]);

    const salsa = created(
      await menu.createGroup(
        ID.store,
        {
          name: 'Salsa',
          minChoices: 1,
          maxChoices: 1,
          options: [
            { id: null, name: 'Verde', priceCents: 0, isAvailable: true },
            { id: null, name: 'Habanero', priceCents: 50, isAvailable: true },
          ],
        },
        OWNER,
      ),
    );
    expect(salsa.options.map((o) => o.name)).toEqual(['Verde', 'Habanero']);

    const pastor = created(
      await menu.createItem(
        ID.store,
        item({
          categoryId: tacos.id,
          modifierGroupIds: [salsa.id],
          imageUrl: photoUrl(ID.store),
        }),
        OWNER,
      ),
    );
    const carnitas = created(
      await menu.createItem(
        ID.store,
        item({ name: 'Carnitas', priceCents: 450, categoryId: tacos.id }),
        OWNER,
      ),
    );
    expect([pastor.position, carnitas.position]).toEqual([0, 1]);
    expect(pastor.modifierGroupIds).toEqual([salsa.id]);

    const reordered = await menu.reorderItems(
      ID.store,
      tacos.id,
      [carnitas.id, pastor.id],
      OWNER,
    );
    expect((reordered as CatalogItem[]).map((i) => i.name)).toEqual([
      'Carnitas',
      'Al pastor',
    ]);
    expect(
      await menu.reorderItems(ID.store, tacos.id, [carnitas.id], OWNER),
    ).toBe('mismatch');
    expect(
      await menu.reorderCategories(ID.store, [drinks.id, tacos.id], OWNER),
    ).toMatchObject([
      { name: 'Drinks', position: 0 },
      { name: 'Tacos', position: 1 },
    ]);

    const catalog = (await menu.catalog(ID.store))!;
    expect(catalog.categories.map((c) => c.name)).toEqual(['Drinks', 'Tacos']);
    expect(catalog.items.map((i) => i.name)).toEqual(['Carnitas', 'Al pastor']);
    expect(catalog.modifierGroups).toHaveLength(1);
    expect((await menu.catalog(ID.otherStore))!.items).toEqual([]);

    // A price change is recorded with what it was and what it became.
    const repriced = created(
      await menu.updateItem(ID.store, pastor.id, { priceCents: 525 }, OWNER),
    );
    expect(repriced.priceCents).toBe(525);
    expect((await auditRows('menu.item.update')).at(-1)).toEqual({
      actor_id: ID.owner,
      actor_role: 'merchant_owner',
      before: { priceCents: 475 },
      after: { priceCents: 525 },
    });

    // Staff mark it sold out; the log says who.
    created(
      await menu.updateItem(ID.store, pastor.id, { isAvailable: false }, STAFF),
    );
    expect((await auditRows('menu.item.update')).at(-1)).toMatchObject({
      actor_id: ID.staff,
      actor_role: 'merchant_staff',
      after: { isAvailable: false },
    });

    // Moving to another category puts it at the end there.
    const moved = created(
      await menu.updateItem(
        ID.store,
        carnitas.id,
        { categoryId: drinks.id },
        OWNER,
      ),
    );
    expect(moved).toMatchObject({ categoryId: drinks.id, position: 0 });

    // Deleting a category keeps its items, uncategorised.
    expect(await menu.deleteCategory(ID.store, tacos.id, OWNER)).toBe(true);
    expect(
      (await menu.catalog(ID.store))!.items.find((i) => i.id === pastor.id)
        ?.categoryId,
    ).toBeNull();

    // Deleting a group takes it off the items that used it.
    expect(await menu.deleteGroup(ID.store, salsa.id, OWNER)).toBe(true);
    expect(
      (await menu.catalog(ID.store))!.items.find((i) => i.id === pastor.id)
        ?.modifierGroupIds,
    ).toEqual([]);

    expect(await menu.deleteItem(ID.store, pastor.id, OWNER)).toBe(true);
    expect(await menu.deleteItem(ID.store, pastor.id, OWNER)).toBe(false);
    for (const action of [
      'menu.category.create',
      'menu.category.reorder',
      'menu.category.delete',
      'menu.item.create',
      'menu.item.reorder',
      'menu.item.delete',
      'menu.group.create',
      'menu.group.delete',
    ]) {
      expect({ action, rows: (await auditRows(action)).length > 0 }).toEqual({
        action,
        rows: true,
      });
    }
  });

  it('never reaches into another store', async () => {
    const theirs = created(
      await menu.createCategory(ID.otherStore, 'Pasta', {
        userId: ID.otherOwner,
        role: 'merchant_owner',
      }),
    );
    const theirItem = created(
      await menu.createItem(ID.otherStore, item({ name: 'Cacio e pepe' }), {
        userId: ID.otherOwner,
        role: 'merchant_owner',
      }),
    );
    expect(
      await menu.createItem(ID.store, item({ categoryId: theirs.id }), OWNER),
    ).toBe('bad_category');
    expect(
      await menu.updateItem(
        ID.store,
        theirItem.id,
        { isAvailable: false },
        OWNER,
      ),
    ).toBe('not_found');
    expect(await menu.renameCategory(ID.store, theirs.id, 'Mine', OWNER)).toBe(
      'not_found',
    );
    expect(await menu.deleteCategory(ID.store, theirs.id, OWNER)).toBe(false);
    expect(await menu.deleteItem(ID.store, theirItem.id, OWNER)).toBe(false);
    expect(
      await menu.reorderItems(ID.store, theirs.id, [theirItem.id], OWNER),
    ).toBe('not_found');
    const still = await admin.query(
      `select name, is_available from public.store_items where id = $1`,
      [theirItem.id],
    );
    expect(still.rows).toEqual([{ name: 'Cacio e pepe', is_available: true }]);
  });

  it('keeps option ids across a change, and refuses options of another group', async () => {
    const group = created(
      await menu.createGroup(
        ID.store,
        {
          name: 'Size',
          minChoices: 1,
          maxChoices: 1,
          options: [
            { id: null, name: 'Regular', priceCents: 0, isAvailable: true },
            { id: null, name: 'Large', priceCents: 200, isAvailable: true },
          ],
        },
        OWNER,
      ),
    );
    const [regular] = group.options;
    const changed = created(
      await menu.replaceGroup(
        ID.store,
        group.id,
        {
          name: 'Size',
          minChoices: 0,
          maxChoices: 1,
          options: [
            { id: null, name: 'Small', priceCents: 0, isAvailable: true },
            {
              id: regular!.id,
              name: 'Regular',
              priceCents: 100,
              isAvailable: false,
            },
          ],
        },
        OWNER,
      ),
    );
    expect(changed.options).toEqual([
      expect.objectContaining({ name: 'Small', priceCents: 0 }),
      { id: regular!.id, name: 'Regular', priceCents: 100, isAvailable: false },
    ]);
    const other = created(
      await menu.createGroup(
        ID.store,
        {
          name: 'Extras',
          minChoices: 0,
          maxChoices: 1,
          options: [
            { id: null, name: 'Cheese', priceCents: 75, isAvailable: true },
          ],
        },
        OWNER,
      ),
    );
    expect(
      await menu.replaceGroup(
        ID.store,
        group.id,
        {
          name: 'Size',
          minChoices: 0,
          maxChoices: 1,
          options: [
            {
              id: other.options[0]!.id,
              name: 'X',
              priceCents: 0,
              isAvailable: true,
            },
          ],
        },
        OWNER,
      ),
    ).toBe('bad_options');
  });

  it('sets the store’s hours, prep time, pause and photo', async () => {
    const hours = [
      { weekday: 1, opensAt: '11:00', closesAt: '22:00' },
      { weekday: 5, opensAt: '17:00', closesAt: '02:00' },
    ];
    const store = created(await menu.setHours(ID.store, hours, OWNER));
    expect(store.hours).toEqual(hours);
    expect(created(await menu.setHours(ID.store, [], OWNER)).hours).toEqual([]);

    const updated = created(
      await menu.updateStore(
        ID.store,
        {
          prepMinutes: 35,
          acceptingOrders: false,
          imageUrl: photoUrl(ID.store),
        },
        OWNER,
      ),
    );
    expect(updated).toMatchObject({
      prepMinutes: 35,
      acceptingOrders: false,
      imageUrl: photoUrl(ID.store),
      status: 'draft',
      located: false,
      zone: null,
    });
    expect((await auditRows('store.update')).at(-1)).toEqual({
      actor_id: ID.owner,
      actor_role: 'merchant_owner',
      before: { prepMinutes: 20, acceptingOrders: true, imageUrl: null },
      after: {
        prepMinutes: 35,
        acceptingOrders: false,
        imageUrl: photoUrl(ID.store),
      },
    });
    // The database still accepts only https photos.
    expect(
      await sqlState(
        admin.query(
          `update public.stores set image_url = 'http://127.0.0.1/x.jpg' where id = $1`,
          [ID.store],
        ),
      ),
    ).toBe('23514');
  });
});

describe('menu grants and policies', () => {
  const asService = async (sql: string, params: unknown[] = []) => {
    const client = await pool.connect();
    try {
      return await client.query(sql, params);
    } finally {
      client.release();
    }
  };

  it('never lets the service set an age restriction or move rows between stores', async () => {
    const id = (
      created(await menu.createItem(ID.store, item(), OWNER)) as CatalogItem
    ).id;
    expect(
      await sqlState(
        asService(
          `insert into public.store_items (store_id, name, price_cents, restriction_class)
           values ($1, 'Beer', 600, 'age_21')`,
          [ID.store],
        ),
      ),
    ).toBe('42501');
    expect(
      await sqlState(
        asService(
          `update public.store_items set restriction_class = 'age_21' where id = $1`,
          [id],
        ),
      ),
    ).toBe('42501');
    expect(
      await sqlState(
        asService(`update public.store_items set store_id = $2 where id = $1`, [
          id,
          ID.otherStore,
        ]),
      ),
    ).toBe('42501');
    expect(
      await sqlState(
        asService(`update public.menu_categories set store_id = $1`, [
          ID.otherStore,
        ]),
      ),
    ).toBe('42501');
    expect(
      await sqlState(
        asService(`update public.modifier_groups set store_id = $1`, [
          ID.otherStore,
        ]),
      ),
    ).toBe('42501');
    expect(
      await sqlState(
        asService(`update public.modifier_options set store_id = $1`, [
          ID.otherStore,
        ]),
      ),
    ).toBe('42501');
  });

  it('gives signed-in and signed-out clients no writes on the menu', async () => {
    for (const role of ['anon', 'authenticated'] as const) {
      for (const sql of [
        `insert into public.menu_categories (store_id, name) values ('${ID.store}', 'X')`,
        `update public.store_items set price_cents = 1`,
        `delete from public.modifier_groups`,
        `delete from public.store_hours`,
        `insert into public.item_modifier_groups (item_id, group_id, store_id) values (gen_random_uuid(), gen_random_uuid(), '${ID.store}')`,
      ]) {
        const state = await asClient(
          admin,
          role,
          role === 'anon' ? null : ID.owner,
          () => sqlState(admin.query(sql)),
        );
        expect({ role, sql, state }).toEqual({ role, sql, state: '42501' });
      }
    }
  });
});

describe('store photos (storage policy)', () => {
  const name = (store: string, file = `${PHOTO}.jpg`) => `${store}/${file}`;
  const upload = (
    userId: string | null,
    objectName: string,
    bucket = 'store-photos',
  ) =>
    asClient(admin, userId ? 'authenticated' : 'anon', userId, () =>
      sqlState(
        admin.query(
          `insert into storage.objects (bucket_id, name) values ($1, $2)`,
          [bucket, objectName],
        ),
      ),
    );

  it('is a public bucket of JPEG, PNG and WebP up to 5 MB', async () => {
    const { rows } = await admin.query(
      `select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'store-photos'`,
    );
    expect(rows).toEqual([
      {
        public: true,
        file_size_limit: '5242880',
        allowed_mime_types: ['image/jpeg', 'image/png', 'image/webp'],
      },
    ]);
  });

  it('lets an owner add a generated name to their own store’s folder', async () => {
    for (const ext of ['jpg', 'png', 'webp']) {
      expect(
        await upload(ID.owner, name(ID.store, `${PHOTO}.${ext}`)),
      ).toBeNull();
    }
  });

  it('refuses other folders, chosen names, other buckets, staff, customers and visitors', async () => {
    expect(await upload(ID.owner, name(ID.otherStore))).toBe('42501');
    expect(await upload(ID.otherOwner, name(ID.store))).toBe('42501');
    expect(await upload(ID.staff, name(ID.store))).toBe('42501');
    expect(await upload(ID.customer, name(ID.store))).toBe('42501');
    expect(await upload(null, name(ID.store))).toBe('42501');
    expect(await upload(ID.owner, name(ID.store, 'menu.jpg'))).toBe('42501');
    expect(await upload(ID.owner, name(ID.store, `${PHOTO}.svg`))).toBe(
      '42501',
    );
    expect(await upload(ID.owner, name(ID.store, `${PHOTO}.html`))).toBe(
      '42501',
    );
    expect(await upload(ID.owner, `${ID.store}/x/${PHOTO}.jpg`)).toBe('42501');
    expect(await upload(ID.owner, name(ID.store).toUpperCase())).toBe('42501');
  });

  it('lets no one overwrite or delete a photo through the API', async () => {
    await admin.query(
      `insert into storage.objects (bucket_id, name) values ('store-photos', $1)`,
      [name(ID.store, 'c1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e.jpg')],
    );
    for (const sql of [
      `update storage.objects set name = name || '.bak' where bucket_id = 'store-photos'`,
      `delete from storage.objects where bucket_id = 'store-photos'`,
    ]) {
      const rows = await asClient(
        admin,
        'authenticated',
        ID.owner,
        async () => (await admin.query(sql)).rowCount,
      );
      expect({ sql, rows }).toEqual({ sql, rows: 0 });
    }
  });
});
