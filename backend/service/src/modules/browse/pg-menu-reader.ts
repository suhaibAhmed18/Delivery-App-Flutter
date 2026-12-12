import type { Queryable } from '../../db/database.js';
import { etaRange, type GeoPoint } from './home.js';
import {
  containsPattern,
  type Menu,
  type MenuCategory,
  type MenuItem,
  type MenuReader,
  type ModifierGroup,
  type SearchResult,
  UNCATEGORISED,
} from './menu.js';
import { latLngSql, openAtSql, pointSql } from './store-sql.js';

const STORE_SQL = `
select s.id, s.name, s.image_url, s.timezone, s.prep_minutes,
       s.address_line1, s.address_line2, s.city, s.region, s.postal_code,
       ${latLngSql('s.location')},
       s.accepting_orders and z.status = 'active' as accepting_orders,
       z.delivery_fee_cents, z.service_fee_bps, z.service_fee_min_cents,
       z.service_fee_max_cents, z.small_order_threshold_cents, z.small_order_fee_cents,
       ${openAtSql('s', '$2::timestamptz')} as is_open
  from public.stores s
  join public.merchants m on m.id = s.merchant_id and m.status = 'active'
  join public.zones z on z.id = s.zone_id
 where s.id = $1 and s.status = 'active'`;

interface StoreRow {
  id: string;
  name: string;
  image_url: string | null;
  timezone: string;
  prep_minutes: number;
  address_line1: string;
  address_line2: string | null;
  city: string;
  region: string;
  postal_code: string;
  lat: number;
  lng: number;
  accepting_orders: boolean;
  delivery_fee_cents: number;
  service_fee_bps: number;
  service_fee_min_cents: number;
  service_fee_max_cents: number;
  small_order_threshold_cents: number;
  small_order_fee_cents: number;
  is_open: boolean;
}

// Where any active zone covers the point; as on the home screen.
const DELIVERABLE_SQL = `
select exists (
  select 1 from public.zones z
   where z.status = 'active' and extensions.st_covers(z.area, ${pointSql('$1', '$2')})
) as deliverable`;

// Stores that deliver to the point, as home lists them, with how well their
// name matches. Search text is matched anywhere in a name, or by trigram
// word similarity of at least 0.6 (pg_trgm's own default), which forgives a
// typo without matching unrelated words that share a few letters.
const NEAR_SQL = `
with here as (select ${pointSql('$1', '$2')} as point),
near as (
  select s.id, s.name, s.image_url, s.accepting_orders, s.prep_minutes,
         round(extensions.st_distance(s.location, here.point))::int as distance_m,
         z.delivery_fee_cents, z.service_fee_bps,
         ${openAtSql('s', '$3::timestamptz')} as is_open
    from public.stores s
    join public.merchants m on m.id = s.merchant_id and m.status = 'active'
    join public.zones z on z.id = s.zone_id and z.status = 'active'
   cross join here
   where s.status = 'active'
     and extensions.st_dwithin(s.location, here.point, s.delivery_radius_m)
)`;

const SEARCH_STORES_SQL = `${NEAR_SQL}
select near.*, extensions.word_similarity($4, near.name) as score
  from near
 where near.name ilike $5 or extensions.word_similarity($4, near.name) >= 0.6
 order by (near.name ilike $5) desc, score desc, near.is_open desc, near.distance_m, near.id
 limit 20`;

const SEARCH_ITEMS_SQL = `${NEAR_SQL}
select i.id, i.name, i.price_cents, i.image_url, near.id as store_id, near.name as store_name,
       extensions.word_similarity($4, i.name) as score
  from near
  join public.store_items i on i.store_id = near.id
 where i.is_available and i.restriction_class = 'none'
   and (i.name ilike $5 or extensions.word_similarity($4, i.name) >= 0.6)
 order by (i.name ilike $5) desc, score desc, near.is_open desc, near.distance_m, i.id
 limit 30`;

interface NearRow {
  id: string;
  name: string;
  image_url: string | null;
  accepting_orders: boolean;
  prep_minutes: number;
  distance_m: number;
  delivery_fee_cents: number;
  service_fee_bps: number;
  is_open: boolean;
}

/** Menus and search from Postgres. Only active stores, never restricted items. */
export class PgMenuReader implements MenuReader {
  constructor(private readonly db: Queryable) {}

  async menu(storeId: string, at: Date): Promise<Menu | null> {
    const store = (await this.db.query<StoreRow>(STORE_SQL, [storeId, at]))
      .rows[0];
    if (!store) return null;

    const [hours, categories, items, groups, options] = await Promise.all([
      this.db.query<{ weekday: number; opens_at: string; closes_at: string }>(
        `select weekday, to_char(opens_at, 'HH24:MI') as opens_at,
                to_char(closes_at, 'HH24:MI') as closes_at
           from public.store_hours where store_id = $1
          order by weekday, opens_at`,
        [storeId],
      ),
      this.db.query<{ id: string; name: string }>(
        `select id, name from public.menu_categories where store_id = $1
          order by position, name, id`,
        [storeId],
      ),
      this.db.query<{
        id: string;
        category_id: string | null;
        name: string;
        description: string | null;
        price_cents: number;
        image_url: string | null;
        is_available: boolean;
      }>(
        `select id, category_id, name, description, price_cents, image_url, is_available
           from public.store_items
          where store_id = $1 and restriction_class = 'none'
          order by position, name, id`,
        [storeId],
      ),
      this.db.query<{
        item_id: string;
        id: string;
        name: string;
        min_choices: number;
        max_choices: number;
      }>(
        `select img.item_id, g.id, g.name, g.min_choices, g.max_choices
           from public.item_modifier_groups img
           join public.modifier_groups g on g.id = img.group_id
          where img.store_id = $1
          order by img.item_id, img.position, g.name, g.id`,
        [storeId],
      ),
      this.db.query<{
        id: string;
        group_id: string;
        name: string;
        price_cents: number;
        is_available: boolean;
      }>(
        `select id, group_id, name, price_cents, is_available
           from public.modifier_options where store_id = $1
          order by group_id, position, name, id`,
        [storeId],
      ),
    ]);

    const optionsByGroup = groupBy(options.rows, (o) => o.group_id);
    const groupsByItem = groupBy(groups.rows, (g) => g.item_id);
    const itemsByCategory = groupBy(items.rows, (i) => i.category_id ?? '');

    const toItem = (row: (typeof items.rows)[number]): MenuItem => ({
      id: row.id,
      name: row.name,
      description: row.description,
      priceCents: row.price_cents,
      imageUrl: row.image_url,
      isAvailable: row.is_available,
      modifierGroups: (groupsByItem.get(row.id) ?? []).map(
        (g): ModifierGroup => ({
          id: g.id,
          name: g.name,
          minChoices: g.min_choices,
          maxChoices: g.max_choices,
          options: (optionsByGroup.get(g.id) ?? []).map((o) => ({
            id: o.id,
            name: o.name,
            priceCents: o.price_cents,
            isAvailable: o.is_available,
          })),
        }),
      ),
    });

    const menu: MenuCategory[] = categories.rows
      .map((c) => ({
        id: c.id,
        name: c.name,
        items: (itemsByCategory.get(c.id) ?? []).map(toItem),
      }))
      .filter((c) => c.items.length > 0);
    const loose = itemsByCategory.get('') ?? [];
    if (loose.length > 0) {
      menu.push({ id: null, name: UNCATEGORISED, items: loose.map(toItem) });
    }

    return {
      store: {
        id: store.id,
        name: store.name,
        imageUrl: store.image_url,
        address: {
          line1: store.address_line1,
          line2: store.address_line2,
          city: store.city,
          region: store.region,
          postalCode: store.postal_code,
        },
        location: { lat: store.lat, lng: store.lng },
        timezone: store.timezone,
        hours: hours.rows.map((h) => ({
          weekday: h.weekday,
          opensAt: h.opens_at,
          closesAt: h.closes_at,
        })),
        isOpen: store.is_open,
        acceptingOrders: store.accepting_orders,
        prepMinutes: store.prep_minutes,
        fees: {
          deliveryFeeCents: store.delivery_fee_cents,
          serviceFeeBps: store.service_fee_bps,
          serviceFeeMinCents: store.service_fee_min_cents,
          serviceFeeMaxCents: store.service_fee_max_cents,
          smallOrderThresholdCents: store.small_order_threshold_cents,
          smallOrderFeeCents: store.small_order_fee_cents,
        },
      },
      categories: menu,
    };
  }

  async search(
    query: string,
    point: GeoPoint,
    at: Date,
  ): Promise<SearchResult> {
    const { rows } = await this.db.query<{ deliverable: boolean }>(
      DELIVERABLE_SQL,
      [point.lat, point.lng],
    );
    if (rows[0]?.deliverable !== true) return { stores: [], items: [] };

    const params = [point.lat, point.lng, at, query, containsPattern(query)];
    const [stores, items] = await Promise.all([
      this.db.query<NearRow>(SEARCH_STORES_SQL, params),
      this.db.query<{
        id: string;
        name: string;
        price_cents: number;
        image_url: string | null;
        store_id: string;
        store_name: string;
      }>(SEARCH_ITEMS_SQL, params),
    ]);
    return {
      stores: stores.rows.map((row) => ({
        id: row.id,
        name: row.name,
        imageUrl: row.image_url,
        isOpen: row.is_open,
        acceptingOrders: row.accepting_orders,
        distanceM: row.distance_m,
        deliveryFeeCents: row.delivery_fee_cents,
        serviceFeeBps: row.service_fee_bps,
        eta: etaRange(row.prep_minutes, row.distance_m),
      })),
      items: items.rows.map((row) => ({
        storeId: row.store_id,
        storeName: row.store_name,
        itemId: row.id,
        name: row.name,
        priceCents: row.price_cents,
        imageUrl: row.image_url,
      })),
    };
  }
}

function groupBy<T>(
  rows: readonly T[],
  key: (row: T) => string,
): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const k = key(row);
    const list = map.get(k);
    if (list) list.push(row);
    else map.set(k, [row]);
  }
  return map;
}
