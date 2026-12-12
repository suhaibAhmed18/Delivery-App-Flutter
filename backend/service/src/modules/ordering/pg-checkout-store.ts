import { type Database, sqlStateOf } from '../../db/database.js';
import { enqueue } from '../../platform/outbox.js';
import type { DropoffChoice } from '../addresses/address-book.js';
import { latLngSql, openAtSql, pointSql } from '../browse/store-sql.js';
import type { DeliveryJobState } from '../fulfilment/delivery-job-state-machine.js';
import type {
  CancelOutcome,
  CheckoutStore,
  CreateOrderOutcome,
  NewQuote,
  OrderDetail,
  OrderLine,
  OrderPage,
  PaymentRecord,
  PlaceOutcome,
  QuoteContextResult,
} from './checkout-store.js';
import { lockOrder, moveOrder } from './order-engine.js';
import {
  type Fulfilment,
  type OrderKind,
  type OrderState,
  TERMINAL_ORDER_STATES,
} from './order-state-machine.js';
import type { CatalogGroup, CatalogItem, MoneyBreakdown } from './pricing.js';

/** Outbox topics ordering writes and its worker handles. */
export const PAYMENT_TIMEOUT_TOPIC = 'order.payment_timeout';
export const RELEASE_HOLD_TOPIC = 'order.release_hold';
/** An order not paid within this long expires. */
export const PAYMENT_WINDOW_MS = 15 * 60_000;

const QUOTE_SCOPE = 'orders.create';

const STORE_SQL = `
select s.id, s.zone_id, s.prep_minutes,
       s.accepting_orders and z.status = 'active' as accepting_orders,
       ${openAtSql('s', 'now()')} as is_open,
       z.delivery_fee_cents, z.service_fee_bps, z.service_fee_min_cents,
       z.service_fee_max_cents, z.small_order_threshold_cents,
       z.small_order_fee_cents, z.tax_bps
  from public.stores s
  join public.merchants m on m.id = s.merchant_id and m.status = 'active'
  join public.zones z on z.id = s.zone_id
 where s.id = $1 and s.status = 'active' and s.kind = 'restaurant'`;

const ADDRESS_SQL = `
select a.id, a.label, a.line1, a.line2, a.city, a.region, a.postal_code,
       ${latLngSql('a.location')}, a.instructions, a.dropoff,
       round(extensions.st_distance(a.location, s.location))::int as distance_m,
       extensions.st_dwithin(a.location, s.location, s.delivery_radius_m)
         and extensions.st_covers(z.area, a.location) as in_range
  from public.customer_addresses a
  cross join public.stores s
  join public.zones z on z.id = s.zone_id
 where a.id = $1 and a.customer_id = $2 and s.id = $3`;

export class PgCheckoutStore implements CheckoutStore {
  constructor(private readonly db: Database) {}

  async quoteContext(
    customerId: string,
    storeId: string,
    addressId: string,
    itemIds: readonly string[],
  ): Promise<QuoteContextResult> {
    const store = (
      await this.db.query<{
        id: string;
        zone_id: string;
        prep_minutes: number;
        accepting_orders: boolean;
        is_open: boolean;
        delivery_fee_cents: number;
        service_fee_bps: number;
        service_fee_min_cents: number;
        service_fee_max_cents: number;
        small_order_threshold_cents: number;
        small_order_fee_cents: number;
        tax_bps: number;
      }>(STORE_SQL, [storeId])
    ).rows[0];
    if (!store) return { ok: false, reason: 'store_not_found' };

    const address = (
      await this.db.query<{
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
        distance_m: number;
        in_range: boolean;
      }>(ADDRESS_SQL, [addressId, customerId, storeId])
    ).rows[0];
    if (!address) return { ok: false, reason: 'address_not_found' };

    return {
      ok: true,
      context: {
        store: {
          id: store.id,
          zoneId: store.zone_id,
          prepMinutes: store.prep_minutes,
          isOpen: store.is_open,
          acceptingOrders: store.accepting_orders,
          pricing: {
            deliveryFeeCents: store.delivery_fee_cents,
            serviceFeeBps: store.service_fee_bps,
            serviceFeeMinCents: store.service_fee_min_cents,
            serviceFeeMaxCents: store.service_fee_max_cents,
            smallOrderThresholdCents: store.small_order_threshold_cents,
            smallOrderFeeCents: store.small_order_fee_cents,
            taxBps: store.tax_bps,
          },
        },
        dropoff: {
          addressId: address.id,
          label: address.label,
          address: {
            line1: address.line1,
            line2: address.line2,
            city: address.city,
            region: address.region,
            postalCode: address.postal_code,
          },
          location: { lat: address.lat, lng: address.lng },
          instructions: address.instructions,
          dropoff: address.dropoff,
        },
        distanceM: address.distance_m,
        inRange: address.in_range,
        catalog: await this.catalog(storeId, itemIds),
      },
    };
  }

  private async catalog(
    storeId: string,
    itemIds: readonly string[],
  ): Promise<Map<string, CatalogItem>> {
    const ids = [...new Set(itemIds)];
    const [items, groups, options] = await Promise.all([
      this.db.query<{
        id: string;
        name: string;
        price_cents: number;
        is_available: boolean;
        restriction_class: string;
      }>(
        `select id, name, price_cents, is_available, restriction_class
           from public.store_items
          where store_id = $1 and id = any($2::uuid[])`,
        [storeId, ids],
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
          where img.store_id = $1 and img.item_id = any($2::uuid[])
          order by img.item_id, img.position, g.name, g.id`,
        [storeId, ids],
      ),
      this.db.query<{
        id: string;
        group_id: string;
        name: string;
        price_cents: number;
        is_available: boolean;
      }>(
        `select o.id, o.group_id, o.name, o.price_cents, o.is_available
           from public.modifier_options o
          where o.store_id = $1
            and o.group_id in (select group_id from public.item_modifier_groups
                                where store_id = $1 and item_id = any($2::uuid[]))
          order by o.group_id, o.position, o.name, o.id`,
        [storeId, ids],
      ),
    ]);
    const catalog = new Map<string, CatalogItem>();
    for (const item of items.rows) {
      const itemGroups: CatalogGroup[] = groups.rows
        .filter((g) => g.item_id === item.id)
        .map((g) => ({
          id: g.id,
          name: g.name,
          minChoices: g.min_choices,
          maxChoices: g.max_choices,
          options: options.rows
            .filter((o) => o.group_id === g.id)
            .map((o) => ({
              id: o.id,
              name: o.name,
              priceCents: o.price_cents,
              isAvailable: o.is_available,
            })),
        }));
      catalog.set(item.id, {
        id: item.id,
        name: item.name,
        priceCents: item.price_cents,
        isAvailable: item.is_available,
        restrictionClass: item.restriction_class,
        groups: itemGroups,
      });
    }
    return catalog;
  }

  async saveQuote(quote: NewQuote): Promise<{ id: string; expiresAt: Date }> {
    const { rows } = await this.db.query<{ id: string; expires_at: Date }>(
      `insert into private.order_quotes
         (customer_id, store_id, zone_id, lines, dropoff_address, dropoff_point,
          pricing, subtotal_cents, delivery_fee_cents, service_fee_cents,
          small_order_fee_cents, tax_cents, total_cents, currency, expires_at)
       values ($1, $2, $3, $4, $5, ${pointSql('$6', '$7')}, $8, $9, $10, $11,
               $12, $13, $14, $15, now() + interval '10 minutes')
       returning id, expires_at`,
      [
        quote.customerId,
        quote.storeId,
        quote.zoneId,
        JSON.stringify(quote.lines),
        JSON.stringify(dropoffJson(quote)),
        quote.dropoff.location.lat,
        quote.dropoff.location.lng,
        JSON.stringify(quote.pricing),
        quote.money.subtotalCents,
        quote.money.deliveryFeeCents,
        quote.money.serviceFeeCents,
        quote.money.smallOrderFeeCents,
        quote.money.taxCents,
        quote.money.totalCents,
        quote.money.currency,
      ],
    );
    const row = rows[0]!;
    return { id: row.id, expiresAt: row.expires_at };
  }

  async createOrder(
    customerId: string,
    idempotencyKey: string,
    quoteId: string,
  ): Promise<CreateOrderOutcome> {
    try {
      return await this.writeOrder(customerId, idempotencyKey, quoteId);
    } catch (error) {
      // Two orders from one quote, under different keys, racing: the
      // second lands on the unique quote_id. The quote has been used.
      if (
        sqlStateOf(error) === '23505' &&
        (error as { constraint?: string }).constraint === 'orders_quote_id_key'
      ) {
        return { ok: false, reason: 'quote_expired' };
      }
      throw error;
    }
  }

  private writeOrder(
    customerId: string,
    idempotencyKey: string,
    quoteId: string,
  ): Promise<CreateOrderOutcome> {
    return this.db.transaction(async (tx) => {
      const scope = `${QUOTE_SCOPE}:${customerId}`;
      const inserted = await tx.query(
        `insert into private.idempotency_keys (scope, key, request_hash)
         values ($1, $2, $3)
         on conflict (scope, key) do nothing`,
        [scope, idempotencyKey, quoteId],
      );
      if (inserted.rowCount === 0) {
        const { rows } = await tx.query<{
          request_hash: string;
          response: { orderId?: string } | null;
        }>(
          `select request_hash, response from private.idempotency_keys
            where scope = $1 and key = $2`,
          [scope, idempotencyKey],
        );
        const existing = rows[0];
        if (!existing || existing.request_hash !== quoteId) {
          return { ok: false, reason: 'key_reused' } as const;
        }
        if (existing.response?.orderId) {
          return { ok: true, orderId: existing.response.orderId } as const;
        }
        // Stored without an order: the first try was refused. Try again.
      }

      const quote = (
        await tx.query<{ expired: boolean; used: boolean; store_ok: boolean }>(
          `select q.expires_at <= now() as expired,
                  exists (select 1 from public.orders o where o.quote_id = q.id) as used,
                  coalesce((
                    select s.status = 'active' and s.accepting_orders
                           and z.status = 'active' and m.status = 'active'
                           and ${openAtSql('s', 'now()')}
                      from public.stores s
                      join public.merchants m on m.id = s.merchant_id
                      join public.zones z on z.id = s.zone_id
                     where s.id = q.store_id
                  ), false) as store_ok
             from private.order_quotes q
            where q.id = $1 and q.customer_id = $2`,
          [quoteId, customerId],
        )
      ).rows[0];
      if (!quote) return { ok: false, reason: 'quote_not_found' } as const;
      // A quote is good for one order, for ten minutes.
      if (quote.expired || quote.used) {
        return { ok: false, reason: 'quote_expired' } as const;
      }
      if (!quote.store_ok) {
        return { ok: false, reason: 'store_unavailable' } as const;
      }

      const orderId = (
        await tx.query<{ id: string }>(
          `insert into public.orders
             (kind, fulfilment, customer_id, store_id, quote_id, subtotal_cents,
              delivery_fee_cents, service_fee_cents, small_order_fee_cents,
              tax_cents, tip_cents, total_cents, currency, dropoff_address,
              dropoff_point)
           select 'restaurant', 'delivery', q.customer_id, q.store_id, q.id,
                  q.subtotal_cents, q.delivery_fee_cents, q.service_fee_cents,
                  q.small_order_fee_cents, q.tax_cents, 0, q.total_cents,
                  q.currency, q.dropoff_address, q.dropoff_point
             from private.order_quotes q
            where q.id = $1
           returning id`,
          [quoteId],
        )
      ).rows[0]!.id;
      await tx.query(
        `insert into public.order_lines
           (order_id, item_id, name, unit_price_cents, quantity, modifiers,
            line_total_cents, position)
         select $1, (l->>'itemId')::uuid, l->>'name',
                (l->>'unitPriceCents')::int, (l->>'quantity')::int,
                l->'options', (l->>'lineTotalCents')::int, t.ord - 1
           from private.order_quotes q,
                jsonb_array_elements(q.lines) with ordinality as t(l, ord)
          where q.id = $2`,
        [orderId, quoteId],
      );
      await tx.query(
        `insert into private.payments (order_id, amount_cents, currency)
         select $1, total_cents, currency from private.order_quotes where id = $2`,
        [orderId, quoteId],
      );
      // The payment timer: version 0 is the order as created, unpaid.
      await enqueue(tx, {
        topic: PAYMENT_TIMEOUT_TOPIC,
        payload: { orderId, version: 0 },
        delayMs: PAYMENT_WINDOW_MS,
      });
      await tx.query(
        `update private.idempotency_keys set status_code = 201, response = $3
          where scope = $1 and key = $2`,
        [scope, idempotencyKey, JSON.stringify({ orderId })],
      );
      return { ok: true, orderId } as const;
    });
  }

  async payment(orderId: string): Promise<PaymentRecord | null> {
    const { rows } = await this.db.query<{
      order_id: string;
      customer_id: string;
      state: OrderState;
      state_version: number;
      intent_id: string | null;
      status: PaymentRecord['status'];
      amount_cents: number;
      currency: string;
      store_name: string;
    }>(
      `select o.id as order_id, o.customer_id, o.state, o.state_version,
              p.intent_id, p.status, p.amount_cents, p.currency, s.name as store_name
         from public.orders o
         join private.payments p on p.order_id = o.id
         join public.stores s on s.id = o.store_id
        where o.id = $1`,
      [orderId],
    );
    const row = rows[0];
    if (!row) return null;
    return {
      orderId: row.order_id,
      customerId: row.customer_id,
      orderState: row.state,
      orderVersion: row.state_version,
      intentId: row.intent_id,
      status: row.status,
      amountCents: row.amount_cents,
      currency: row.currency,
      storeName: row.store_name,
    };
  }

  async recordHold(orderId: string, intentId: string): Promise<void> {
    await this.db.query(
      `update private.payments set intent_id = $2, status = 'requires_payment'
        where order_id = $1 and status = 'creating'`,
      [orderId, intentId],
    );
  }

  place(orderId: string, captureBefore: Date | null): Promise<PlaceOutcome> {
    return this.db.transaction(async (tx) => {
      const order = await lockOrder(tx, orderId);
      if (!order) return 'not_found';
      if (order.state !== 'pending_payment') {
        return TERMINAL_ORDER_STATES.has(order.state)
          ? 'too_late'
          : 'already_placed';
      }
      const moved = await moveOrder(tx, order, {
        to: 'placed',
        actor: 'system',
        actorId: null,
        expectedVersion: order.version,
      });
      if (!moved.ok) throw new Error(`Placing ${orderId}: ${moved.error}`);
      await tx.query(
        `update private.payments set status = 'authorized', capture_before = $2
          where order_id = $1 and status in ('creating', 'requires_payment')`,
        [orderId, captureBefore],
      );
      return 'placed';
    });
  }

  cancel(
    customerId: string,
    orderId: string,
    expectedVersion: number,
  ): Promise<CancelOutcome> {
    return this.db.transaction(async (tx): Promise<CancelOutcome> => {
      const order = await lockOrder(tx, orderId);
      if (!order || order.customerId !== customerId) {
        return { ok: false, error: 'not_found' };
      }
      const moved = await moveOrder(tx, order, {
        to: 'cancelled',
        actor: 'customer',
        actorId: customerId,
        expectedVersion,
        reason: 'cancelled_by_customer',
      });
      if (!moved.ok) return moved;
      await enqueue(tx, { topic: RELEASE_HOLD_TOPIC, payload: { orderId } });
      return { ok: true };
    });
  }

  expire(orderId: string, expectedVersion: number): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const order = await lockOrder(tx, orderId);
      if (
        !order ||
        order.state !== 'pending_payment' ||
        order.version !== expectedVersion
      ) {
        return false;
      }
      const moved = await moveOrder(tx, order, {
        to: 'expired',
        actor: 'system',
        actorId: null,
        expectedVersion,
        reason: 'payment_timeout',
      });
      return moved.ok;
    });
  }

  async markReleased(orderId: string): Promise<void> {
    await this.db.query(
      `update private.payments set status = 'canceled'
        where order_id = $1
          and status in ('creating', 'requires_payment', 'authorized')`,
      [orderId],
    );
  }

  async orderDetail(
    customerId: string,
    orderId: string,
  ): Promise<OrderDetail | null> {
    const order = (
      await this.db.query<{
        id: string;
        kind: OrderKind;
        fulfilment: Fulfilment;
        state: OrderState;
        state_version: number;
        created_at: Date;
        estimated_ready_at: Date | null;
        subtotal_cents: number;
        delivery_fee_cents: number;
        service_fee_cents: number;
        small_order_fee_cents: number;
        tax_cents: number;
        total_cents: number;
        dropoff_address: DropoffJson | null;
        d_lat: number | null;
        d_lng: number | null;
        store_id: string;
        store_name: string;
        store_image_url: string | null;
        address_line1: string;
        address_line2: string | null;
        city: string;
        region: string;
        postal_code: string;
        s_lat: number;
        s_lng: number;
        display_name: string | null;
      }>(
        `select o.id, o.kind, o.fulfilment, o.state, o.state_version, o.created_at,
                o.estimated_ready_at, o.subtotal_cents, o.delivery_fee_cents,
                o.service_fee_cents, o.small_order_fee_cents, o.tax_cents,
                o.total_cents, o.dropoff_address, ${latLngSql('o.dropoff_point', 'd_')},
                s.id as store_id, s.name as store_name, s.image_url as store_image_url,
                s.address_line1, s.address_line2, s.city, s.region, s.postal_code,
                ${latLngSql('s.location', 's_')}, p.display_name
           from public.orders o
           join public.stores s on s.id = o.store_id
           left join public.profiles p on p.id = o.customer_id
          where o.id = $1 and o.customer_id = $2`,
        [orderId, customerId],
      )
    ).rows[0];
    if (!order) return null;

    const [lines, events, job] = await Promise.all([
      this.db.query<{
        name: string;
        quantity: number;
        unit_price_cents: number;
        modifiers: { name: string; priceCents: number }[];
        line_total_cents: number;
      }>(
        `select name, quantity, unit_price_cents, modifiers, line_total_cents
           from public.order_lines where order_id = $1 order by position`,
        [orderId],
      ),
      this.db.query<{ to_state: OrderState; occurred_at: Date }>(
        `select to_state, occurred_at from public.order_events
          where order_id = $1 order by state_version`,
        [orderId],
      ),
      this.db.query<{
        id: string;
        state: DeliveryJobState;
        state_version: number;
        courier_name: string | null;
        c_lat: number | null;
        c_lng: number | null;
        last_seen_at: Date | null;
      }>(
        `select j.id, j.state, j.state_version, cp.display_name as courier_name,
                case when j.state in ('picked_up', 'at_dropoff') then
                  extensions.st_y(cs.last_point::extensions.geometry) end as c_lat,
                case when j.state in ('picked_up', 'at_dropoff') then
                  extensions.st_x(cs.last_point::extensions.geometry) end as c_lng,
                cs.last_seen_at
           from public.delivery_jobs j
           left join public.profiles cp on cp.id = j.courier_id
           left join private.courier_status cs on cs.courier_id = j.courier_id
          where j.order_id = $1 and not j.is_return
          order by j.created_at desc
          limit 1`,
        [orderId],
      ),
    ]);

    const money: MoneyBreakdown = {
      currency: 'USD',
      subtotalCents: order.subtotal_cents,
      deliveryFeeCents: order.delivery_fee_cents,
      serviceFeeCents: order.service_fee_cents,
      smallOrderFeeCents: order.small_order_fee_cents,
      taxCents: order.tax_cents,
      tipCents: 0,
      totalCents: order.total_cents,
    };
    const drop = order.dropoff_address;
    const delivery = job.rows[0];
    return {
      id: order.id,
      kind: order.kind,
      fulfilment: order.fulfilment,
      state: order.state,
      stateVersion: order.state_version,
      store: {
        id: order.store_id,
        name: order.store_name,
        imageUrl: order.store_image_url,
        address: {
          line1: order.address_line1,
          line2: order.address_line2,
          city: order.city,
          region: order.region,
          postalCode: order.postal_code,
        },
        location: { lat: order.s_lat, lng: order.s_lng },
      },
      customerFirstName: firstName(order.display_name),
      lines: lines.rows.map((l): OrderLine => ({
        name: l.name,
        quantity: l.quantity,
        unitPriceCents: l.unit_price_cents,
        options: l.modifiers.map((m) => ({
          name: m.name,
          priceCents: m.priceCents,
        })),
        lineTotalCents: l.line_total_cents,
      })),
      money,
      dropoff:
        drop && order.d_lat !== null && order.d_lng !== null
          ? {
              address: {
                line1: drop.line1,
                line2: drop.line2,
                city: drop.city,
                region: drop.region,
                postalCode: drop.postalCode,
              },
              location: { lat: order.d_lat, lng: order.d_lng },
              instructions: drop.instructions,
              dropoff: drop.dropoff,
            }
          : null,
      estimatedReadyAt: order.estimated_ready_at?.toISOString() ?? null,
      timeline: [
        { state: 'pending_payment', at: order.created_at.toISOString() },
        ...events.rows.map((e) => ({
          state: e.to_state,
          at: e.occurred_at.toISOString(),
        })),
      ],
      delivery: delivery
        ? {
            jobId: delivery.id,
            state: delivery.state,
            stateVersion: delivery.state_version,
            courierFirstName: firstName(delivery.courier_name),
            courierPosition:
              delivery.c_lat !== null &&
              delivery.c_lng !== null &&
              delivery.last_seen_at
                ? {
                    location: { lat: delivery.c_lat, lng: delivery.c_lng },
                    recordedAt: delivery.last_seen_at.toISOString(),
                  }
                : null,
          }
        : null,
      createdAt: order.created_at.toISOString(),
    };
  }

  async listOrders(
    customerId: string,
    cursor: { createdAt: string; id: string } | null,
    limit: number,
  ): Promise<OrderPage> {
    const { rows } = await this.db.query<{
      id: string;
      store_name: string;
      state: OrderState;
      state_version: number;
      item_count: number;
      total_cents: number;
      currency: string;
      created_at: Date;
      cursor_at: string;
    }>(
      `select o.id, s.name as store_name, o.state, o.state_version,
              to_char(o.created_at at time zone 'UTC',
                      'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as cursor_at,
              (select coalesce(sum(quantity), 0)::int from public.order_lines l
                where l.order_id = o.id) as item_count,
              o.total_cents, o.currency, o.created_at
         from public.orders o
         join public.stores s on s.id = o.store_id
        where o.customer_id = $1
          and o.state not in ('pending_payment', 'expired')
          and ($2::timestamptz is null or (o.created_at, o.id) < ($2::timestamptz, $3::uuid))
        order by o.created_at desc, o.id desc
        limit $4`,
      [customerId, cursor?.createdAt ?? null, cursor?.id ?? null, limit + 1],
    );
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return {
      orders: page.map((r) => ({
        id: r.id,
        storeName: r.store_name,
        state: r.state,
        stateVersion: r.state_version,
        itemCount: r.item_count,
        totalCents: r.total_cents,
        currency: r.currency,
        createdAt: r.created_at.toISOString(),
      })),
      nextCursor:
        rows.length > limit && last
          ? encodeCursor(last.cursor_at, last.id)
          : null,
    };
  }

  async receiveEvent(
    eventId: string,
    type: string,
    payload: unknown,
  ): Promise<boolean> {
    await this.db.query(
      `insert into private.webhook_events (provider, event_id, type, payload)
       values ('stripe', $1, $2, $3)
       on conflict (provider, event_id) do nothing`,
      [eventId, type, payload],
    );
    const { rows } = await this.db.query(
      `select 1 from private.webhook_events_processed
        where provider = 'stripe' and event_id = $1`,
      [eventId],
    );
    return rows.length === 0;
  }

  async eventProcessed(eventId: string): Promise<void> {
    await this.db.query(
      `insert into private.webhook_events_processed (provider, event_id)
       values ('stripe', $1) on conflict do nothing`,
      [eventId],
    );
  }
}

/** The drop-off as orders keep it, in order_quotes and orders. */
interface DropoffJson {
  addressId: string;
  label: string | null;
  line1: string;
  line2: string | null;
  city: string;
  region: string;
  postalCode: string;
  instructions: string | null;
  dropoff: DropoffChoice;
}

function dropoffJson(quote: NewQuote): DropoffJson {
  const d = quote.dropoff;
  return {
    addressId: d.addressId,
    label: d.label,
    line1: d.address.line1,
    line2: d.address.line2,
    city: d.address.city,
    region: d.address.region,
    postalCode: d.address.postalCode,
    instructions: d.instructions,
    dropoff: d.dropoff,
  };
}

/** The first word of a display name, for a friendly greeting only. */
function firstName(name: string | null): string | null {
  const first = name?.trim().split(/\s+/)[0];
  return first ? first : null;
}

export function encodeCursor(createdAt: string, id: string): string {
  return Buffer.from(`${createdAt}|${id}`, 'utf8').toString('base64url');
}

export function decodeCursor(
  cursor: string,
): { createdAt: string; id: string } | null {
  if (!/^[A-Za-z0-9_-]{1,200}$/.test(cursor)) return null;
  const [createdAt, id, ...rest] = Buffer.from(cursor, 'base64url')
    .toString('utf8')
    .split('|');
  if (
    rest.length > 0 ||
    !createdAt ||
    !id ||
    Number.isNaN(Date.parse(createdAt)) ||
    !/^[0-9a-f-]{36}$/.test(id)
  ) {
    return null;
  }
  return { createdAt, id };
}
