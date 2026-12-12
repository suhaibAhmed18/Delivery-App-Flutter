import type { Database, Queryable } from '../../db/database.js';
import type {
  GroupInput,
  ItemChange,
  ItemInput,
  StoreChange,
} from './menu-input.js';
import { LIMITS } from './menu-input.js';
import type { OpeningHours } from './store-hours.js';

/** Who is making a change, for the audit log. */
export interface Actor {
  readonly userId: string;
  readonly role: 'merchant_owner' | 'merchant_staff';
}

export interface MerchantStore {
  readonly id: string;
  readonly name: string;
  readonly status: 'draft' | 'active' | 'paused' | 'closed';
  readonly timezone: string;
  readonly address: {
    readonly line1: string;
    readonly line2: string | null;
    readonly city: string;
    readonly region: string;
    readonly postalCode: string;
  } | null;
  readonly imageUrl: string | null;
  readonly prepMinutes: number;
  readonly acceptingOrders: boolean;
  readonly hours: OpeningHours[];
  readonly located: boolean;
  readonly zone: { readonly id: string; readonly name: string } | null;
}

export interface CatalogCategory {
  readonly id: string;
  readonly name: string;
  readonly position: number;
}

export interface CatalogItem {
  readonly id: string;
  readonly categoryId: string | null;
  readonly name: string;
  readonly description: string | null;
  readonly priceCents: number;
  readonly imageUrl: string | null;
  readonly isAvailable: boolean;
  readonly position: number;
  readonly modifierGroupIds: string[];
}

export interface ModifierOption {
  readonly id: string;
  readonly name: string;
  readonly priceCents: number;
  readonly isAvailable: boolean;
}

export interface ModifierGroup {
  readonly id: string;
  readonly name: string;
  readonly minChoices: number;
  readonly maxChoices: number;
  readonly options: ModifierOption[];
}

export interface Catalog {
  readonly categories: CatalogCategory[];
  readonly items: CatalogItem[];
  readonly modifierGroups: ModifierGroup[];
}

/**
 * Why a change was refused: 'not_found' (no such thing in this store),
 * 'limit' (the store has as many as it may), 'mismatch' (a new order that
 * does not list exactly what the store has now), 'bad_category' and
 * 'bad_groups' (ids that are not this store's), 'bad_options' (an option id
 * that is not this group's).
 */
export type Refusal =
  | 'not_found'
  | 'limit'
  | 'mismatch'
  | 'bad_category'
  | 'bad_groups'
  | 'bad_options';

export const MENU_STORE = Symbol('MenuStore');

/** Every method is scoped to one store: ids of another store are not found. */
export interface MenuStore {
  store(storeId: string): Promise<MerchantStore | null>;
  updateStore(
    storeId: string,
    change: StoreChange,
    actor: Actor,
  ): Promise<MerchantStore | 'not_found'>;
  setHours(
    storeId: string,
    hours: readonly OpeningHours[],
    actor: Actor,
  ): Promise<MerchantStore | 'not_found'>;
  catalog(storeId: string): Promise<Catalog | null>;
  createCategory(
    storeId: string,
    name: string,
    actor: Actor,
  ): Promise<CatalogCategory | 'not_found' | 'limit'>;
  renameCategory(
    storeId: string,
    categoryId: string,
    name: string,
    actor: Actor,
  ): Promise<CatalogCategory | 'not_found'>;
  deleteCategory(
    storeId: string,
    categoryId: string,
    actor: Actor,
  ): Promise<boolean>;
  reorderCategories(
    storeId: string,
    categoryIds: readonly string[],
    actor: Actor,
  ): Promise<CatalogCategory[] | 'not_found' | 'mismatch'>;
  createItem(
    storeId: string,
    input: ItemInput,
    actor: Actor,
  ): Promise<CatalogItem | Refusal>;
  updateItem(
    storeId: string,
    itemId: string,
    change: ItemChange,
    actor: Actor,
  ): Promise<CatalogItem | Refusal>;
  deleteItem(storeId: string, itemId: string, actor: Actor): Promise<boolean>;
  reorderItems(
    storeId: string,
    categoryId: string | null,
    itemIds: readonly string[],
    actor: Actor,
  ): Promise<CatalogItem[] | 'not_found' | 'mismatch'>;
  createGroup(
    storeId: string,
    input: GroupInput,
    actor: Actor,
  ): Promise<ModifierGroup | 'not_found' | 'limit' | 'bad_options'>;
  replaceGroup(
    storeId: string,
    groupId: string,
    input: GroupInput,
    actor: Actor,
  ): Promise<ModifierGroup | 'not_found' | 'bad_options'>;
  deleteGroup(storeId: string, groupId: string, actor: Actor): Promise<boolean>;
}

interface StoreRow {
  id: string;
  name: string;
  status: MerchantStore['status'];
  timezone: string;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  region: string | null;
  postal_code: string | null;
  image_url: string | null;
  prep_minutes: number;
  accepting_orders: boolean;
  located: boolean;
  zone_id: string | null;
  zone_name: string | null;
}

interface ItemRow {
  id: string;
  category_id: string | null;
  name: string;
  description: string | null;
  price_cents: number;
  image_url: string | null;
  is_available: boolean;
  position: number;
  group_ids: string[];
}

const ITEM_COLUMNS = `
  i.id, i.category_id, i.name, i.description, i.price_cents, i.image_url,
  i.is_available, i.position,
  coalesce((
    select array_agg(g.group_id order by g.position, g.group_id)
      from public.item_modifier_groups g
     where g.item_id = i.id
  ), '{}') as group_ids`;

function toItem(r: ItemRow): CatalogItem {
  return {
    id: r.id,
    categoryId: r.category_id,
    name: r.name,
    description: r.description,
    priceCents: r.price_cents,
    imageUrl: r.image_url,
    isAvailable: r.is_available,
    position: r.position,
    modifierGroupIds: r.group_ids,
  };
}

/** What an item looked like, for the audit log. */
function itemAudit(item: CatalogItem) {
  const { id: _id, position: _position, ...rest } = item;
  return rest;
}

async function audit(
  tx: Queryable,
  actor: Actor,
  action: string,
  table: string,
  targetId: string,
  before: unknown,
  after: unknown,
): Promise<void> {
  await tx.query(
    `insert into private.audit_log
       (actor_id, actor_role, action, target_table, target_id, before, after)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    // As JSON text: the driver would send a bare array as a Postgres array.
    [
      actor.userId,
      actor.role,
      action,
      table,
      targetId,
      before === null ? null : JSON.stringify(before),
      after === null ? null : JSON.stringify(after),
    ],
  );
}

/**
 * Takes the store's row lock, so changes to one menu (counts, positions)
 * happen one at a time. It does not block orders, which only reference the
 * store. False if there is no such store.
 */
async function lockStore(tx: Queryable, storeId: string): Promise<boolean> {
  const { rows } = await tx.query(
    `select 1 from public.stores where id = $1 for no key update`,
    [storeId],
  );
  return rows.length === 1;
}

export class PgMenuStore implements MenuStore {
  constructor(private readonly db: Database) {}

  async store(storeId: string, q: Queryable = this.db) {
    const { rows } = await q.query<StoreRow>(
      `select s.id, s.name, s.status, s.timezone, s.address_line1,
              s.address_line2, s.city, s.region, s.postal_code, s.image_url,
              s.prep_minutes, s.accepting_orders, s.location is not null as located,
              z.id as zone_id, z.name as zone_name
         from public.stores s
         left join public.zones z on z.id = s.zone_id
        where s.id = $1`,
      [storeId],
    );
    const r = rows[0];
    if (!r) return null;
    return {
      id: r.id,
      name: r.name,
      status: r.status,
      timezone: r.timezone,
      address:
        r.address_line1 && r.city && r.region && r.postal_code
          ? {
              line1: r.address_line1,
              line2: r.address_line2,
              city: r.city,
              region: r.region,
              postalCode: r.postal_code,
            }
          : null,
      imageUrl: r.image_url,
      prepMinutes: r.prep_minutes,
      acceptingOrders: r.accepting_orders,
      hours: await this.hours(q, storeId),
      located: r.located,
      zone:
        r.zone_id && r.zone_name ? { id: r.zone_id, name: r.zone_name } : null,
    };
  }

  private async hours(q: Queryable, storeId: string): Promise<OpeningHours[]> {
    const { rows } = await q.query<OpeningHours>(
      `select weekday, to_char(opens_at, 'HH24:MI') as "opensAt",
              to_char(closes_at, 'HH24:MI') as "closesAt"
         from public.store_hours
        where store_id = $1
        order by weekday, opens_at`,
      [storeId],
    );
    return rows;
  }

  updateStore(storeId: string, change: StoreChange, actor: Actor) {
    return this.db.transaction(async (tx) => {
      if (!(await lockStore(tx, storeId))) return 'not_found' as const;
      const before = (await this.store(storeId, tx))!;
      await tx.query(
        `update public.stores
            set accepting_orders = coalesce($2, accepting_orders),
                prep_minutes = coalesce($3, prep_minutes),
                image_url = case when $4 then $5 else image_url end
          where id = $1`,
        [
          storeId,
          change.acceptingOrders ?? null,
          change.prepMinutes ?? null,
          change.imageUrl !== undefined,
          change.imageUrl ?? null,
        ],
      );
      const pick = (s: MerchantStore) => ({
        ...(change.acceptingOrders !== undefined && {
          acceptingOrders: s.acceptingOrders,
        }),
        ...(change.prepMinutes !== undefined && { prepMinutes: s.prepMinutes }),
        ...(change.imageUrl !== undefined && { imageUrl: s.imageUrl }),
      });
      const after = (await this.store(storeId, tx))!;
      await audit(
        tx,
        actor,
        'store.update',
        'stores',
        storeId,
        pick(before),
        pick(after),
      );
      return after;
    });
  }

  setHours(storeId: string, hours: readonly OpeningHours[], actor: Actor) {
    return this.db.transaction(async (tx) => {
      if (!(await lockStore(tx, storeId))) return 'not_found' as const;
      const before = await this.hours(tx, storeId);
      await tx.query(`delete from public.store_hours where store_id = $1`, [
        storeId,
      ]);
      if (hours.length) {
        await tx.query(
          `insert into public.store_hours (store_id, weekday, opens_at, closes_at)
           select $1, h.weekday, h.opens_at::time, h.closes_at::time
             from unnest($2::smallint[], $3::text[], $4::text[])
                  as h(weekday, opens_at, closes_at)`,
          [
            storeId,
            hours.map((h) => h.weekday),
            hours.map((h) => h.opensAt),
            hours.map((h) => h.closesAt),
          ],
        );
      }
      await audit(
        tx,
        actor,
        'store.hours',
        'store_hours',
        storeId,
        before,
        hours,
      );
      return (await this.store(storeId, tx))!;
    });
  }

  async catalog(storeId: string): Promise<Catalog | null> {
    const { rows: exists } = await this.db.query(
      `select 1 from public.stores where id = $1`,
      [storeId],
    );
    if (!exists.length) return null;
    const { rows: categories } = await this.db.query<CatalogCategory>(
      `select id, name, position from public.menu_categories
        where store_id = $1 order by position, created_at, id`,
      [storeId],
    );
    const { rows: items } = await this.db.query<ItemRow>(
      `select ${ITEM_COLUMNS}
         from public.store_items i
         left join public.menu_categories c on c.id = i.category_id
        where i.store_id = $1
        order by c.position nulls last, c.created_at, c.id,
                 i.position, i.created_at, i.id`,
      [storeId],
    );
    return {
      categories,
      items: items.map(toItem),
      modifierGroups: await this.groups(this.db, storeId, null),
    };
  }

  private async groups(
    q: Queryable,
    storeId: string,
    groupId: string | null,
  ): Promise<ModifierGroup[]> {
    const { rows } = await q.query<{
      id: string;
      name: string;
      min_choices: number;
      max_choices: number;
      options: ModifierOption[];
    }>(
      `select g.id, g.name, g.min_choices, g.max_choices,
              coalesce((
                select json_agg(json_build_object(
                         'id', o.id, 'name', o.name, 'priceCents', o.price_cents,
                         'isAvailable', o.is_available)
                       order by o.position, o.created_at, o.id)
                  from public.modifier_options o
                 where o.group_id = g.id
              ), '[]') as options
         from public.modifier_groups g
        where g.store_id = $1 and ($2::uuid is null or g.id = $2)
        order by g.created_at, g.id`,
      [storeId, groupId],
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      minChoices: r.min_choices,
      maxChoices: r.max_choices,
      options: r.options,
    }));
  }

  private async item(q: Queryable, storeId: string, itemId: string) {
    const { rows } = await q.query<ItemRow>(
      `select ${ITEM_COLUMNS} from public.store_items i
        where i.store_id = $1 and i.id = $2`,
      [storeId, itemId],
    );
    return rows[0] ? toItem(rows[0]) : null;
  }

  createCategory(storeId: string, name: string, actor: Actor) {
    return this.db.transaction(async (tx) => {
      if (!(await lockStore(tx, storeId))) return 'not_found' as const;
      const { rows: count } = await tx.query<{ n: number }>(
        `select count(*)::int as n from public.menu_categories where store_id = $1`,
        [storeId],
      );
      if (count[0]!.n >= LIMITS.categories) return 'limit' as const;
      const { rows } = await tx.query<CatalogCategory>(
        `insert into public.menu_categories (store_id, name, position)
         values ($1, $2, (select coalesce(max(position) + 1, 0)
                            from public.menu_categories where store_id = $1))
         returning id, name, position`,
        [storeId, name],
      );
      const category = rows[0]!;
      await audit(
        tx,
        actor,
        'menu.category.create',
        'menu_categories',
        category.id,
        null,
        { name },
      );
      return category;
    });
  }

  renameCategory(
    storeId: string,
    categoryId: string,
    name: string,
    actor: Actor,
  ) {
    return this.db.transaction(async (tx) => {
      const { rows: before } = await tx.query<{ name: string }>(
        `select name from public.menu_categories
          where store_id = $1 and id = $2 for update`,
        [storeId, categoryId],
      );
      if (!before[0]) return 'not_found' as const;
      const { rows } = await tx.query<CatalogCategory>(
        `update public.menu_categories set name = $3
          where store_id = $1 and id = $2
          returning id, name, position`,
        [storeId, categoryId, name],
      );
      await audit(
        tx,
        actor,
        'menu.category.rename',
        'menu_categories',
        categoryId,
        before[0],
        { name },
      );
      return rows[0]!;
    });
  }

  deleteCategory(storeId: string, categoryId: string, actor: Actor) {
    return this.db.transaction(async (tx) => {
      if (!(await lockStore(tx, storeId))) return false;
      // Its items stay on the menu, without a category (the foreign key
      // sets category_id to null). They go after the other uncategorised ones.
      const { rows } = await tx.query<{ name: string }>(
        `delete from public.menu_categories
          where store_id = $1 and id = $2 returning name`,
        [storeId, categoryId],
      );
      if (!rows[0]) return false;
      await audit(
        tx,
        actor,
        'menu.category.delete',
        'menu_categories',
        categoryId,
        rows[0],
        null,
      );
      return true;
    });
  }

  reorderCategories(
    storeId: string,
    categoryIds: readonly string[],
    actor: Actor,
  ) {
    return this.db.transaction(async (tx) => {
      if (!(await lockStore(tx, storeId))) return 'not_found' as const;
      const { rows: current } = await tx.query<{ id: string }>(
        `select id from public.menu_categories where store_id = $1 order by position, created_at, id`,
        [storeId],
      );
      if (
        !sameMembers(
          current.map((r) => r.id),
          categoryIds,
        )
      ) {
        return 'mismatch' as const;
      }
      await tx.query(
        `update public.menu_categories c set position = t.ord - 1
           from unnest($2::uuid[]) with ordinality as t(id, ord)
          where c.store_id = $1 and c.id = t.id and c.position <> t.ord - 1`,
        [storeId, categoryIds],
      );
      await audit(
        tx,
        actor,
        'menu.category.reorder',
        'menu_categories',
        storeId,
        current.map((r) => r.id),
        categoryIds,
      );
      const { rows } = await tx.query<CatalogCategory>(
        `select id, name, position from public.menu_categories
          where store_id = $1 order by position, created_at, id`,
        [storeId],
      );
      return rows;
    });
  }

  /** Whether the category is this store's (null, no category, always is). */
  private async ownsCategory(
    tx: Queryable,
    storeId: string,
    categoryId: string | null,
  ) {
    if (categoryId === null) return true;
    const { rows } = await tx.query(
      `select 1 from public.menu_categories where store_id = $1 and id = $2`,
      [storeId, categoryId],
    );
    return rows.length === 1;
  }

  /** Whether every group is this store's. */
  private async ownsGroups(
    tx: Queryable,
    storeId: string,
    groupIds: readonly string[],
  ) {
    if (!groupIds.length) return true;
    const { rows } = await tx.query<{ n: number }>(
      `select count(*)::int as n from public.modifier_groups
        where store_id = $1 and id = any($2::uuid[])`,
      [storeId, groupIds],
    );
    return rows[0]!.n === groupIds.length;
  }

  private async setItemGroups(
    tx: Queryable,
    storeId: string,
    itemId: string,
    groupIds: readonly string[],
  ) {
    await tx.query(
      `delete from public.item_modifier_groups where item_id = $1`,
      [itemId],
    );
    if (groupIds.length) {
      await tx.query(
        `insert into public.item_modifier_groups (item_id, group_id, store_id, position)
         select $1, t.id, $2, t.ord - 1
           from unnest($3::uuid[]) with ordinality as t(id, ord)`,
        [itemId, storeId, groupIds],
      );
    }
  }

  createItem(storeId: string, input: ItemInput, actor: Actor) {
    return this.db.transaction(async (tx): Promise<CatalogItem | Refusal> => {
      if (!(await lockStore(tx, storeId))) return 'not_found';
      const { rows: count } = await tx.query<{ n: number }>(
        `select count(*)::int as n from public.store_items where store_id = $1`,
        [storeId],
      );
      if (count[0]!.n >= LIMITS.items) return 'limit';
      if (!(await this.ownsCategory(tx, storeId, input.categoryId)))
        return 'bad_category';
      if (!(await this.ownsGroups(tx, storeId, input.modifierGroupIds)))
        return 'bad_groups';
      const { rows } = await tx.query<{ id: string }>(
        `insert into public.store_items
           (store_id, category_id, name, description, price_cents, image_url,
            is_available, position)
         values ($1, $2, $3, $4, $5, $6, $7,
                 (select coalesce(max(position) + 1, 0) from public.store_items
                   where store_id = $1 and category_id is not distinct from $2))
         returning id`,
        [
          storeId,
          input.categoryId,
          input.name,
          input.description,
          input.priceCents,
          input.imageUrl,
          input.isAvailable,
        ],
      );
      const itemId = rows[0]!.id;
      await this.setItemGroups(tx, storeId, itemId, input.modifierGroupIds);
      const item = (await this.item(tx, storeId, itemId))!;
      await audit(
        tx,
        actor,
        'menu.item.create',
        'store_items',
        itemId,
        null,
        itemAudit(item),
      );
      return item;
    });
  }

  updateItem(
    storeId: string,
    itemId: string,
    change: ItemChange,
    actor: Actor,
  ) {
    return this.db.transaction(async (tx): Promise<CatalogItem | Refusal> => {
      if (!(await lockStore(tx, storeId))) return 'not_found';
      const before = await this.item(tx, storeId, itemId);
      if (!before) return 'not_found';
      if (
        change.categoryId !== undefined &&
        !(await this.ownsCategory(tx, storeId, change.categoryId))
      ) {
        return 'bad_category';
      }
      if (
        change.modifierGroupIds &&
        !(await this.ownsGroups(tx, storeId, change.modifierGroupIds))
      ) {
        return 'bad_groups';
      }
      const moved =
        change.categoryId !== undefined &&
        change.categoryId !== before.categoryId;
      const sets: string[] = [];
      const params: unknown[] = [storeId, itemId];
      const set = (column: string, value: unknown) => {
        params.push(value);
        sets.push(`${column} = $${params.length}`);
      };
      if (change.name !== undefined) set('name', change.name);
      if (change.description !== undefined)
        set('description', change.description);
      if (change.priceCents !== undefined)
        set('price_cents', change.priceCents);
      if (change.imageUrl !== undefined) set('image_url', change.imageUrl);
      if (change.isAvailable !== undefined)
        set('is_available', change.isAvailable);
      if (moved) {
        set('category_id', change.categoryId);
        // To the end of its new category.
        sets.push(
          `position = (select coalesce(max(position) + 1, 0) from public.store_items
                        where store_id = $1 and category_id is not distinct from $${params.length})`,
        );
      }
      if (sets.length) {
        await tx.query(
          `update public.store_items set ${sets.join(', ')} where store_id = $1 and id = $2`,
          params,
        );
      }
      if (change.modifierGroupIds) {
        await this.setItemGroups(tx, storeId, itemId, change.modifierGroupIds);
      }
      const after = (await this.item(tx, storeId, itemId))!;
      const changed = (Object.keys(change) as (keyof ItemChange)[]).filter(
        (k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]),
      );
      if (changed.length) {
        const only = (item: CatalogItem) =>
          Object.fromEntries(changed.map((k) => [k, item[k]]));
        await audit(
          tx,
          actor,
          'menu.item.update',
          'store_items',
          itemId,
          only(before),
          only(after),
        );
      }
      return after;
    });
  }

  deleteItem(storeId: string, itemId: string, actor: Actor) {
    return this.db.transaction(async (tx) => {
      const before = await this.item(tx, storeId, itemId);
      if (!before) return false;
      const { rowCount } = await tx.query(
        `delete from public.store_items where store_id = $1 and id = $2`,
        [storeId, itemId],
      );
      if (rowCount !== 1) return false;
      await audit(
        tx,
        actor,
        'menu.item.delete',
        'store_items',
        itemId,
        itemAudit(before),
        null,
      );
      return true;
    });
  }

  reorderItems(
    storeId: string,
    categoryId: string | null,
    itemIds: readonly string[],
    actor: Actor,
  ) {
    return this.db.transaction(async (tx) => {
      if (!(await lockStore(tx, storeId))) return 'not_found' as const;
      if (!(await this.ownsCategory(tx, storeId, categoryId)))
        return 'not_found' as const;
      const { rows: current } = await tx.query<{ id: string }>(
        `select id from public.store_items
          where store_id = $1 and category_id is not distinct from $2
          order by position, created_at, id`,
        [storeId, categoryId],
      );
      if (
        !sameMembers(
          current.map((r) => r.id),
          itemIds,
        )
      )
        return 'mismatch' as const;
      await tx.query(
        `update public.store_items i set position = t.ord - 1
           from unnest($2::uuid[]) with ordinality as t(id, ord)
          where i.store_id = $1 and i.id = t.id and i.position <> t.ord - 1`,
        [storeId, itemIds],
      );
      await audit(
        tx,
        actor,
        'menu.item.reorder',
        'store_items',
        categoryId ?? storeId,
        current.map((r) => r.id),
        itemIds,
      );
      const { rows } = await tx.query<ItemRow>(
        `select ${ITEM_COLUMNS} from public.store_items i
          where i.store_id = $1 and i.category_id is not distinct from $2
          order by i.position, i.created_at, i.id`,
        [storeId, categoryId],
      );
      return rows.map(toItem);
    });
  }

  private async writeOptions(
    tx: Queryable,
    storeId: string,
    groupId: string,
    input: GroupInput,
  ) {
    // Options not sent again go; kept ones keep their ids.
    const kept = input.options.flatMap((o) => (o.id ? [o.id] : []));
    await tx.query(
      `delete from public.modifier_options
        where group_id = $1 and not (id = any($2::uuid[]))`,
      [groupId, kept],
    );
    for (const [position, o] of input.options.entries()) {
      if (o.id) {
        await tx.query(
          `update public.modifier_options
              set name = $3, price_cents = $4, is_available = $5, position = $6
            where group_id = $1 and id = $2`,
          [groupId, o.id, o.name, o.priceCents, o.isAvailable, position],
        );
      } else {
        await tx.query(
          `insert into public.modifier_options
             (group_id, store_id, name, price_cents, is_available, position)
           values ($1, $2, $3, $4, $5, $6)`,
          [groupId, storeId, o.name, o.priceCents, o.isAvailable, position],
        );
      }
    }
  }

  createGroup(storeId: string, input: GroupInput, actor: Actor) {
    return this.db.transaction(async (tx) => {
      if (!(await lockStore(tx, storeId))) return 'not_found' as const;
      // A new group has no options yet to keep.
      if (input.options.some((o) => o.id)) return 'bad_options' as const;
      const { rows: count } = await tx.query<{ n: number }>(
        `select count(*)::int as n from public.modifier_groups where store_id = $1`,
        [storeId],
      );
      if (count[0]!.n >= LIMITS.modifierGroups) return 'limit' as const;
      const { rows } = await tx.query<{ id: string }>(
        `insert into public.modifier_groups (store_id, name, min_choices, max_choices)
         values ($1, $2, $3, $4) returning id`,
        [storeId, input.name, input.minChoices, input.maxChoices],
      );
      const groupId = rows[0]!.id;
      await this.writeOptions(tx, storeId, groupId, input);
      const group = (await this.groups(tx, storeId, groupId))[0]!;
      await audit(
        tx,
        actor,
        'menu.group.create',
        'modifier_groups',
        groupId,
        null,
        groupAudit(group),
      );
      return group;
    });
  }

  replaceGroup(
    storeId: string,
    groupId: string,
    input: GroupInput,
    actor: Actor,
  ) {
    return this.db.transaction(async (tx) => {
      if (!(await lockStore(tx, storeId))) return 'not_found' as const;
      const before = (await this.groups(tx, storeId, groupId))[0];
      if (!before) return 'not_found' as const;
      const existing = new Set(before.options.map((o) => o.id));
      if (input.options.some((o) => o.id && !existing.has(o.id))) {
        return 'bad_options' as const;
      }
      await tx.query(
        `update public.modifier_groups set name = $3, min_choices = $4, max_choices = $5
          where store_id = $1 and id = $2`,
        [storeId, groupId, input.name, input.minChoices, input.maxChoices],
      );
      await this.writeOptions(tx, storeId, groupId, input);
      const after = (await this.groups(tx, storeId, groupId))[0]!;
      await audit(
        tx,
        actor,
        'menu.group.update',
        'modifier_groups',
        groupId,
        groupAudit(before),
        groupAudit(after),
      );
      return after;
    });
  }

  deleteGroup(storeId: string, groupId: string, actor: Actor) {
    return this.db.transaction(async (tx) => {
      if (!(await lockStore(tx, storeId))) return false;
      const before = (await this.groups(tx, storeId, groupId))[0];
      if (!before) return false;
      // Its options and its place on items go with it (cascades).
      await tx.query(
        `delete from public.modifier_groups where store_id = $1 and id = $2`,
        [storeId, groupId],
      );
      await audit(
        tx,
        actor,
        'menu.group.delete',
        'modifier_groups',
        groupId,
        groupAudit(before),
        null,
      );
      return true;
    });
  }
}

function groupAudit(group: ModifierGroup) {
  const { id: _id, ...rest } = group;
  return rest;
}

/** Whether `wanted` lists exactly the ids in `current`, each once. */
export function sameMembers(
  current: readonly string[],
  wanted: readonly string[],
): boolean {
  if (current.length !== wanted.length) return false;
  const have = new Set(current);
  return (
    new Set(wanted).size === wanted.length && wanted.every((id) => have.has(id))
  );
}
