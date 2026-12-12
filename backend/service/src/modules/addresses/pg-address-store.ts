import type { Queryable } from '../../db/database.js';
import type { GeoPoint } from '../browse/home.js';
import { latLngSql, pointSql } from '../browse/store-sql.js';
import type { Place } from './places.js';
import type {
  Address,
  AddressDetails,
  AddressStore,
  DropoffChoice,
} from './address-book.js';

const COLUMNS = `id, label, line1, line2, city, region, postal_code,
  ${latLngSql('location')}, instructions, dropoff, created_at`;

interface AddressRow {
  id: string;
  label: string | null;
  line1: string;
  line2: string | null;
  city: string;
  region: string;
  postal_code: string;
  lat: number;
  lng: number;
  instructions: string | null;
  dropoff: DropoffChoice;
  created_at: Date;
}

export function addressOf(row: AddressRow): Address {
  return {
    id: row.id,
    label: row.label,
    address: {
      line1: row.line1,
      line2: row.line2,
      city: row.city,
      region: row.region,
      postalCode: row.postal_code,
    },
    location: { lat: row.lat, lng: row.lng },
    instructions: row.instructions,
    dropoff: row.dropoff,
    createdAt: row.created_at.toISOString(),
  };
}

/** Addresses in public.customer_addresses, always scoped to their owner. */
export class PgAddressStore implements AddressStore {
  constructor(private readonly db: Queryable) {}

  async list(customerId: string): Promise<Address[]> {
    const { rows } = await this.db.query<AddressRow>(
      `select ${COLUMNS} from public.customer_addresses
        where customer_id = $1 order by created_at desc, id limit 100`,
      [customerId],
    );
    return rows.map(addressOf);
  }

  async create(
    customerId: string,
    place: Place,
    location: GeoPoint,
    details: AddressDetails,
  ): Promise<Address> {
    const { rows } = await this.db.query<AddressRow>(
      `insert into public.customer_addresses
         (customer_id, label, line1, line2, city, region, postal_code, location,
          instructions, dropoff)
       values ($1, $2, $3, $4, $5, $6, $7, ${pointSql('$8', '$9')}, $10, $11)
       returning ${COLUMNS}`,
      [
        customerId,
        details.label,
        place.address.line1,
        details.line2,
        place.address.city,
        place.address.region,
        place.address.postalCode,
        location.lat,
        location.lng,
        details.instructions,
        details.dropoff,
      ],
    );
    return addressOf(rows[0]!);
  }

  async update(
    customerId: string,
    addressId: string,
    change: Partial<AddressDetails>,
  ): Promise<Address | null> {
    const sets: string[] = [];
    const params: unknown[] = [addressId, customerId];
    for (const key of ['line2', 'label', 'instructions', 'dropoff'] as const) {
      if (key in change) {
        params.push(change[key]);
        sets.push(`${key} = $${params.length}`);
      }
    }
    if (sets.length === 0) return null;
    const { rows } = await this.db.query<AddressRow>(
      `update public.customer_addresses set ${sets.join(', ')}
        where id = $1 and customer_id = $2
       returning ${COLUMNS}`,
      params,
    );
    return rows[0] ? addressOf(rows[0]) : null;
  }

  async remove(customerId: string, addressId: string): Promise<boolean> {
    const { rowCount } = await this.db.query(
      `delete from public.customer_addresses where id = $1 and customer_id = $2`,
      [addressId, customerId],
    );
    return rowCount === 1;
  }

  async deliverable(point: GeoPoint): Promise<boolean> {
    const { rows } = await this.db.query<{ deliverable: boolean }>(
      `select exists (
         select 1 from public.zones z
          where z.status = 'active'
            and extensions.st_covers(z.area, ${pointSql('$1', '$2')})
       ) as deliverable`,
      [point.lat, point.lng],
    );
    return rows[0]?.deliverable === true;
  }
}
