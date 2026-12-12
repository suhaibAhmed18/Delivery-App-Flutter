/**
 * SQL that menus, search and quotes share. Each takes the alias of a
 * public.stores row and, where needed, a timestamptz expression.
 */

/**
 * True when the moment, in the store's own time zone, falls inside one of
 * its opening periods. A period that closes earlier than it opens runs past
 * midnight, into the next weekday. The same rule as the home screen's.
 */
export function openAtSql(store: string, at: string): string {
  return `exists (
    select 1
      from public.store_hours h
     cross join lateral (select (${at} at time zone ${store}.timezone) as at) l
     where h.store_id = ${store}.id
       and (
         (h.weekday = extract(dow from l.at)::int
           and l.at::time >= h.opens_at
           and (h.closes_at < h.opens_at or l.at::time < h.closes_at))
         or (h.weekday = (extract(dow from l.at)::int + 6) % 7
           and h.closes_at < h.opens_at
           and l.at::time < h.closes_at)
       )
  )`;
}

/** Latitude and longitude of a geography point column, as lat and lng. */
export function latLngSql(column: string, prefix = ''): string {
  return `extensions.st_y(${column}::extensions.geometry) as ${prefix}lat,
          extensions.st_x(${column}::extensions.geometry) as ${prefix}lng`;
}

/** A geography point from two parameters, latitude first. */
export function pointSql(lat: string, lng: string): string {
  return `extensions.st_setsrid(extensions.st_makepoint(${lng}, ${lat}), 4326)::extensions.geography`;
}
