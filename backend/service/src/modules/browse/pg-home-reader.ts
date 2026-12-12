import type { Queryable } from '../../db/database.js';
import {
  etaRange,
  type GeoPoint,
  type Home,
  type HomeReader,
  verticalTiles,
} from './home.js';

/** The most stores the home screen lists, as the contract allows. */
const MAX_STORES = 50;

const DELIVERABLE_SQL = `
select exists (
  select 1
    from public.zones z
   where z.status = 'active'
     and extensions.st_covers(
       z.area,
       extensions.st_setsrid(extensions.st_makepoint($2, $1), 4326)::extensions.geography
     )
) as deliverable`;

// A store is open when the moment, in its own time zone, falls inside one of
// its periods. A period that closes earlier than it opens runs past
// midnight, into the next weekday.
const STORES_SQL = `
with here as (
  select extensions.st_setsrid(extensions.st_makepoint($2, $1), 4326)::extensions.geography as point
)
select s.id,
       s.name,
       s.image_url,
       s.accepting_orders,
       s.prep_minutes,
       round(extensions.st_distance(s.location, here.point))::int as distance_m,
       z.delivery_fee_cents,
       z.service_fee_bps,
       exists (
         select 1
           from public.store_hours h
          cross join lateral (select ($3::timestamptz at time zone s.timezone) as at) l
          where h.store_id = s.id
            and (
              (h.weekday = extract(dow from l.at)::int
                and l.at::time >= h.opens_at
                and (h.closes_at < h.opens_at or l.at::time < h.closes_at))
              or (h.weekday = (extract(dow from l.at)::int + 6) % 7
                and h.closes_at < h.opens_at
                and l.at::time < h.closes_at)
            )
       ) as is_open
  from public.stores s
  join public.merchants m on m.id = s.merchant_id and m.status = 'active'
  join public.zones z on z.id = s.zone_id and z.status = 'active'
 cross join here
 where s.status = 'active'
   and extensions.st_dwithin(s.location, here.point, s.delivery_radius_m)
 order by is_open desc, distance_m, s.id
 limit ${MAX_STORES}`;

interface StoreRow {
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

/** Home from Postgres: zones for where we deliver, stores by radius. */
export class PgHomeReader implements HomeReader {
  constructor(private readonly db: Queryable) {}

  async home(point: GeoPoint, at: Date): Promise<Home> {
    const { rows } = await this.db.query<{ deliverable: boolean }>(
      DELIVERABLE_SQL,
      [point.lat, point.lng],
    );
    const deliverable = rows[0]?.deliverable === true;
    if (!deliverable) {
      return { deliverable, verticals: verticalTiles(false), stores: [] };
    }
    const stores = await this.db.query<StoreRow>(STORES_SQL, [
      point.lat,
      point.lng,
      at,
    ]);
    return {
      deliverable,
      verticals: verticalTiles(true),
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
    };
  }
}
