-- P2: the order engine, proven by restaurant delivery.
--
-- Zones, store locations and hours, the menu, customer addresses and
-- devices, quotes, order lines and money, payments, dispatch (courier status,
-- offers, location history), realtime topics, and what the service may do.
--
-- Rules, as in the core schema:
-- * Clients only read, under row-level security. The service writes through
--   its own role, service_api, which does not bypass row-level security: each
--   table it uses gets a grant and a policy here, so every right is reviewed.
-- * Money is integer cents, and totals are checked to add up.
-- * Points and areas are WGS 84 geography (distances in metres).

create extension if not exists postgis with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Zones: where we deliver, and what it costs there
-- ---------------------------------------------------------------------------

create table public.zones (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  area extensions.geography(MultiPolygon, 4326) not null,
  status text not null default 'active' check (status in ('active', 'paused')),
  -- Customer fees. Sales tax is an interim flat rate until the tax engine (P3).
  delivery_fee_cents integer not null check (delivery_fee_cents between 0 and 5000),
  service_fee_bps integer not null check (service_fee_bps between 0 and 3000),
  service_fee_min_cents integer not null default 0 check (service_fee_min_cents >= 0),
  service_fee_max_cents integer not null check (service_fee_max_cents <= 5000),
  small_order_threshold_cents integer not null default 0
    check (small_order_threshold_cents between 0 and 10000),
  small_order_fee_cents integer not null default 0 check (small_order_fee_cents between 0 and 1000),
  tax_bps integer not null default 0 check (tax_bps between 0 and 1500),
  -- Courier pay per delivery, on straight-line distance until road routing (P3).
  courier_base_pay_cents integer not null check (courier_base_pay_cents between 0 and 5000),
  courier_pay_per_mile_cents integer not null check (courier_pay_per_mile_cents between 0 and 1000),
  -- How far from a store its jobs are offered to couriers.
  offer_radius_m integer not null default 8000 check (offer_radius_m between 500 and 50000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint zones_service_fee_range check (service_fee_max_cents >= service_fee_min_cents)
);
create index zones_area on public.zones using gist (area);

-- ---------------------------------------------------------------------------
-- Merchants and stores
-- ---------------------------------------------------------------------------

alter table public.merchants
  add column commission_bps integer not null default 0
    check (commission_bps between 0 and 3000);

alter table public.stores
  add column zone_id uuid references public.zones (id),
  add column location extensions.geography(Point, 4326),
  add column address_line1 text check (char_length(address_line1) between 1 and 200),
  add column address_line2 text check (char_length(address_line2) <= 100),
  add column city text check (char_length(city) between 1 and 100),
  add column region text check (region ~ '^[A-Z]{2}$'),
  add column postal_code text check (postal_code ~ '^[0-9]{5}(-[0-9]{4})?$'),
  add column delivery_radius_m integer not null default 5000
    check (delivery_radius_m between 500 and 30000),
  add column prep_minutes integer not null default 20 check (prep_minutes between 5 and 120),
  -- The restaurant's own pause switch: open, but taking no new orders.
  add column accepting_orders boolean not null default true,
  -- The photo on the store's card and menu header.
  add column image_url text check (image_url ~ '^https://' and char_length(image_url) <= 500),
  add constraint stores_active_is_located check (
    status <> 'active' or (
      zone_id is not null and location is not null and address_line1 is not null
      and city is not null and region is not null and postal_code is not null
    )
  );
create index stores_zone on public.stores (zone_id);
create index stores_location on public.stores using gist (location);
create index stores_name_trgm on public.stores using gin (name extensions.gin_trgm_ops);

-- Weekly opening hours in the store's own time zone. A period whose closing
-- time is earlier than its opening time runs past midnight.
create table public.store_hours (
  store_id uuid not null references public.stores (id) on delete cascade,
  -- 0 = Sunday to 6 = Saturday, as extract(dow) counts.
  weekday smallint not null check (weekday between 0 and 6),
  opens_at time not null,
  closes_at time not null,
  primary key (store_id, weekday, opens_at),
  constraint store_hours_not_empty check (closes_at <> opens_at)
);

-- ---------------------------------------------------------------------------
-- Menu
-- ---------------------------------------------------------------------------

create table public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint menu_categories_store_key unique (id, store_id)
);
create index menu_categories_store on public.menu_categories (store_id, position);

create table public.store_items (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  category_id uuid,
  name text not null check (char_length(name) between 1 and 120),
  description text check (char_length(description) <= 1000),
  price_cents integer not null check (price_cents between 0 and 100000),
  image_url text check (image_url ~ '^https://' and char_length(image_url) <= 500),
  is_available boolean not null default true,
  -- Only 'none' can be ordered in P2; restricted goods need the P3 checks.
  restriction_class text not null default 'none'
    check (restriction_class in ('none', 'age_18', 'age_21')),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint store_items_store_key unique (id, store_id),
  -- A category of another store cannot be used.
  constraint store_items_category foreign key (category_id, store_id)
    references public.menu_categories (id, store_id) on delete set null (category_id)
);
create index store_items_store on public.store_items (store_id, category_id, position);
create index store_items_name_trgm on public.store_items using gin (name extensions.gin_trgm_ops);

create table public.modifier_groups (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  min_choices smallint not null default 0 check (min_choices >= 0),
  max_choices smallint not null default 1 check (max_choices between 1 and 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint modifier_groups_choices check (max_choices >= min_choices),
  constraint modifier_groups_store_key unique (id, store_id)
);
create index modifier_groups_store on public.modifier_groups (store_id);

create table public.modifier_options (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null,
  store_id uuid not null,
  name text not null check (char_length(name) between 1 and 80),
  price_cents integer not null default 0 check (price_cents between 0 and 10000),
  is_available boolean not null default true,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint modifier_options_group foreign key (group_id, store_id)
    references public.modifier_groups (id, store_id) on delete cascade
);
create index modifier_options_group on public.modifier_options (group_id, position);

create table public.item_modifier_groups (
  item_id uuid not null,
  group_id uuid not null,
  store_id uuid not null,
  position integer not null default 0,
  primary key (item_id, group_id),
  -- An item can only use its own store's modifier groups.
  constraint item_modifier_groups_item foreign key (item_id, store_id)
    references public.store_items (id, store_id) on delete cascade,
  constraint item_modifier_groups_group foreign key (group_id, store_id)
    references public.modifier_groups (id, store_id) on delete cascade
);
create index item_modifier_groups_group on public.item_modifier_groups (group_id);

-- ---------------------------------------------------------------------------
-- Customer addresses and push devices (written by the service only)
-- ---------------------------------------------------------------------------

create table public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles (id) on delete cascade,
  label text check (char_length(label) between 1 and 40),
  line1 text not null check (char_length(line1) between 1 and 200),
  -- Apartment, suite or unit.
  line2 text check (char_length(line2) <= 100),
  city text not null check (char_length(city) between 1 and 100),
  region text not null check (region ~ '^[A-Z]{2}$'),
  postal_code text not null check (postal_code ~ '^[0-9]{5}(-[0-9]{4})?$'),
  location extensions.geography(Point, 4326) not null,
  -- Gate code and notes for the courier.
  instructions text check (char_length(instructions) <= 500),
  dropoff text not null default 'hand_to_me'
    check (dropoff in ('hand_to_me', 'leave_at_door')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index customer_addresses_customer on public.customer_addresses (customer_id, created_at desc);

create table public.device_tokens (
  -- A push token belongs to one app installation. Signing in as someone else
  -- on the same phone moves the token to them.
  token text primary key check (char_length(token) between 16 and 4096),
  user_id uuid not null references public.profiles (id) on delete cascade,
  app text not null check (app in ('customer', 'courier', 'merchant')),
  platform text not null check (platform in ('android', 'ios')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index device_tokens_user on public.device_tokens (user_id, app);

-- ---------------------------------------------------------------------------
-- Quotes and orders
-- ---------------------------------------------------------------------------

-- A price the server worked out and stands by until it expires. The order
-- copies it; nothing the app sends is trusted for money.
create table private.order_quotes (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles (id) on delete cascade,
  store_id uuid not null references public.stores (id),
  zone_id uuid not null references public.zones (id),
  -- Frozen: priced lines, the drop-off address, and the settings used.
  lines jsonb not null
    check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) between 1 and 50),
  dropoff_address jsonb not null check (jsonb_typeof(dropoff_address) = 'object'),
  dropoff_point extensions.geography(Point, 4326) not null,
  pricing jsonb not null check (jsonb_typeof(pricing) = 'object'),
  subtotal_cents integer not null check (subtotal_cents >= 0),
  delivery_fee_cents integer not null check (delivery_fee_cents >= 0),
  service_fee_cents integer not null check (service_fee_cents >= 0),
  small_order_fee_cents integer not null check (small_order_fee_cents >= 0),
  tax_cents integer not null check (tax_cents >= 0),
  -- Stripe charges at least 50 cents.
  total_cents integer not null check (total_cents between 50 and 99999999),
  currency public.currency_code not null default 'USD',
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint order_quotes_total check (
    total_cents = subtotal_cents + delivery_fee_cents + service_fee_cents
      + small_order_fee_cents + tax_cents
  )
);
create index order_quotes_customer on private.order_quotes (customer_id, created_at desc);

alter table public.orders
  add column quote_id uuid unique references private.order_quotes (id),
  add column subtotal_cents integer not null default 0 check (subtotal_cents >= 0),
  add column delivery_fee_cents integer not null default 0 check (delivery_fee_cents >= 0),
  add column service_fee_cents integer not null default 0 check (service_fee_cents >= 0),
  add column small_order_fee_cents integer not null default 0 check (small_order_fee_cents >= 0),
  add column tax_cents integer not null default 0 check (tax_cents >= 0),
  -- Tipping arrives in P3; the column is here so totals never change shape.
  add column tip_cents integer not null default 0 check (tip_cents >= 0),
  add column total_cents integer not null default 0 check (total_cents >= 0),
  -- The address as it was at checkout. Couriers see this, never the address
  -- book, and editing the address book never rewrites an order.
  add column dropoff_address jsonb check (jsonb_typeof(dropoff_address) = 'object'),
  add column dropoff_point extensions.geography(Point, 4326),
  add column estimated_ready_at timestamptz,
  add constraint orders_total check (
    total_cents = subtotal_cents + delivery_fee_cents + service_fee_cents
      + small_order_fee_cents + tax_cents + tip_cents
  ),
  add constraint orders_delivery_has_dropoff check (
    fulfilment <> 'delivery' or (dropoff_address is not null and dropoff_point is not null)
  );

-- What was bought, frozen at checkout. Lines keep their own names and prices,
-- so item_id is a reference for reports, not a foreign key.
create table public.order_lines (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id),
  item_id uuid,
  name text not null check (char_length(name) between 1 and 120),
  unit_price_cents integer not null check (unit_price_cents >= 0),
  quantity integer not null check (quantity between 1 and 99),
  -- Chosen options: [{"groupId", "optionId", "name", "priceCents"}].
  modifiers jsonb not null default '[]' check (jsonb_typeof(modifiers) = 'array'),
  line_total_cents integer not null check (line_total_cents >= 0),
  position integer not null default 0
);
create index order_lines_order on public.order_lines (order_id, position);

-- ---------------------------------------------------------------------------
-- Payments (private)
-- ---------------------------------------------------------------------------

-- One card payment per order. The row is written before Stripe is called
-- ('creating'), so a crash in between leaves something to clean up.
create table private.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id),
  provider text not null default 'stripe' check (provider in ('stripe')),
  intent_id text unique check (intent_id ~ '^pi_[A-Za-z0-9]+$'),
  status text not null default 'creating' check (status in (
    'creating', 'requires_payment', 'authorized', 'captured', 'canceled', 'failed'
  )),
  amount_cents integer not null check (amount_cents between 50 and 99999999),
  currency public.currency_code not null default 'USD',
  captured_cents integer not null default 0 check (captured_cents >= 0),
  refunded_cents integer not null default 0 check (refunded_cents >= 0),
  -- When Stripe drops an uncaptured hold.
  capture_before timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payments_capture_within_hold check (captured_cents <= amount_cents),
  constraint payments_refund_within_capture check (refunded_cents <= captured_cents),
  constraint payments_intent_once_created check (status = 'creating' or intent_id is not null)
);

-- Every webhook delivery we accepted, once. A repeat delivery is ignored.
create table private.webhook_events (
  id bigint generated always as identity primary key,
  provider text not null check (provider in ('stripe')),
  event_id text not null check (char_length(event_id) between 1 and 255),
  type text not null check (char_length(type) between 1 and 255),
  payload jsonb not null,
  received_at timestamptz not null default now(),
  constraint webhook_events_once unique (provider, event_id)
);

-- ---------------------------------------------------------------------------
-- Dispatch
-- ---------------------------------------------------------------------------

alter table public.delivery_jobs
  add column pay_cents integer not null default 0 check (pay_cents >= 0),
  -- Store to drop-off, straight line, in metres.
  add column distance_m integer check (distance_m >= 0),
  add column offer_rounds integer not null default 0 check (offer_rounds >= 0);

-- A courier carries one order at a time until batching (P8).
create unique index delivery_jobs_one_active_per_courier on public.delivery_jobs (courier_id)
  where courier_id is not null and state in ('assigned', 'at_pickup', 'picked_up', 'at_dropoff');

-- An offer of one job to one courier, open until answered or expired.
create table public.delivery_offers (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.delivery_jobs (id),
  courier_id uuid not null references public.profiles (id),
  -- What the courier sees before accepting. The drop-off is only an area
  -- (city and ZIP code) until they accept.
  store_name text not null check (char_length(store_name) between 1 and 200),
  pickup_address text not null check (char_length(pickup_address) between 1 and 400),
  dropoff_area text not null check (char_length(dropoff_area) between 1 and 200),
  pay_cents integer not null check (pay_cents >= 0),
  distance_m integer not null check (distance_m >= 0),
  pickup_distance_m integer not null check (pickup_distance_m >= 0),
  expires_at timestamptz not null,
  response text check (response in ('accepted', 'declined', 'expired', 'withdrawn')),
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  constraint delivery_offers_answered check ((response is null) = (responded_at is null))
);
create index delivery_offers_job on public.delivery_offers (job_id);
create unique index delivery_offers_one_open_per_job on public.delivery_offers (job_id)
  where response is null;
create unique index delivery_offers_one_open_per_courier on public.delivery_offers (courier_id)
  where response is null;

create table private.courier_status (
  courier_id uuid primary key references public.profiles (id) on delete cascade,
  online boolean not null default false,
  last_point extensions.geography(Point, 4326),
  last_seen_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint courier_status_online_located check (not online or last_point is not null)
);
create index courier_status_online on private.courier_status using gist (last_point) where online;

-- Sampled courier positions. Precise location is sensitive: rows older than
-- 30 days are deleted by the worker.
create table private.courier_locations (
  id bigint generated always as identity primary key,
  courier_id uuid not null references public.profiles (id) on delete cascade,
  job_id uuid references public.delivery_jobs (id),
  point extensions.geography(Point, 4326) not null,
  accuracy_m real check (accuracy_m >= 0),
  recorded_at timestamptz not null default now()
);
create index courier_locations_courier on private.courier_locations (courier_id, recorded_at desc);
create index courier_locations_recorded on private.courier_locations (recorded_at);

-- ---------------------------------------------------------------------------
-- Outbox: leases and dead letters
-- ---------------------------------------------------------------------------

alter table private.outbox
  -- A worker holds a claimed row until then. If it dies, the row comes back.
  add column locked_until timestamptz,
  -- Set when a row has failed too often. It then waits for a person.
  add column dead_at timestamptz;
drop index private.outbox_pending;
create index outbox_due on private.outbox (available_at)
  where processed_at is null and dead_at is null;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

-- The balance check must count every line of an entry, whoever writes it, so
-- the ledger triggers run as their owner rather than as the writer.
alter function private.ledger_lines_balanced() security definer;
alter function private.ledger_entries_balanced() security definer;

create trigger zones_touch before update on public.zones
  for each row execute function private.touch_updated_at();
create trigger menu_categories_touch before update on public.menu_categories
  for each row execute function private.touch_updated_at();
create trigger store_items_touch before update on public.store_items
  for each row execute function private.touch_updated_at();
create trigger modifier_groups_touch before update on public.modifier_groups
  for each row execute function private.touch_updated_at();
create trigger modifier_options_touch before update on public.modifier_options
  for each row execute function private.touch_updated_at();
create trigger customer_addresses_touch before update on public.customer_addresses
  for each row execute function private.touch_updated_at();
create trigger payments_touch before update on private.payments
  for each row execute function private.touch_updated_at();
create trigger courier_status_touch before update on private.courier_status
  for each row execute function private.touch_updated_at();

create trigger order_lines_append_only before update or delete on public.order_lines
  for each row execute function private.reject_change();
create trigger order_lines_no_truncate before truncate on public.order_lines
  for each statement execute function private.reject_change();
create trigger webhook_events_append_only before update or delete on private.webhook_events
  for each row execute function private.reject_change();
create trigger webhook_events_no_truncate before truncate on private.webhook_events
  for each statement execute function private.reject_change();

-- ---------------------------------------------------------------------------
-- Service helpers
-- ---------------------------------------------------------------------------

-- The service broadcasts change hints through this one function, so it needs
-- no rights on the realtime schema. realtime.send turns its own errors into
-- warnings, so a failed broadcast never undoes the change it announces.
create function private.broadcast(p_topic text, p_event text, p_payload jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_topic !~ '^(order|store|courier):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'unknown realtime topic %', p_topic using errcode = '22023';
  end if;
  perform realtime.send(p_payload, p_event, p_topic, true);
end;
$$;

-- Staff grant roles by email address; the service cannot read auth.users.
create function private.user_id_by_email(p_email text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from auth.users where lower(email) = lower(p_email) limit 1
$$;

revoke all on function private.broadcast(text, text, jsonb) from public, anon, authenticated;
revoke all on function private.user_id_by_email(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Row-level security on every new table
-- ---------------------------------------------------------------------------

alter table public.zones enable row level security;
alter table public.store_hours enable row level security;
alter table public.menu_categories enable row level security;
alter table public.store_items enable row level security;
alter table public.modifier_groups enable row level security;
alter table public.modifier_options enable row level security;
alter table public.item_modifier_groups enable row level security;
alter table public.customer_addresses enable row level security;
alter table public.device_tokens enable row level security;
alter table public.order_lines enable row level security;
alter table public.delivery_offers enable row level security;
alter table private.order_quotes enable row level security;
alter table private.payments enable row level security;
alter table private.webhook_events enable row level security;
alter table private.courier_status enable row level security;
alter table private.courier_locations enable row level security;

revoke all on all tables in schema private from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Client reads
-- ---------------------------------------------------------------------------

-- The menu of any store the reader can see (active, or their own as staff).
grant select on
  public.store_hours,
  public.menu_categories,
  public.store_items,
  public.modifier_groups,
  public.modifier_options,
  public.item_modifier_groups
to anon, authenticated;

create policy store_hours_read on public.store_hours for select to anon, authenticated
  using (exists (select 1 from public.stores s where s.id = store_hours.store_id));
create policy menu_categories_read on public.menu_categories for select to anon, authenticated
  using (exists (select 1 from public.stores s where s.id = menu_categories.store_id));
create policy store_items_read on public.store_items for select to anon, authenticated
  using (exists (select 1 from public.stores s where s.id = store_items.store_id));
create policy modifier_groups_read on public.modifier_groups for select to anon, authenticated
  using (exists (select 1 from public.stores s where s.id = modifier_groups.store_id));
create policy modifier_options_read on public.modifier_options for select to anon, authenticated
  using (exists (select 1 from public.stores s where s.id = modifier_options.store_id));
create policy item_modifier_groups_read on public.item_modifier_groups for select to anon, authenticated
  using (exists (select 1 from public.stores s where s.id = item_modifier_groups.store_id));

grant select on
  public.customer_addresses,
  public.device_tokens,
  public.order_lines,
  public.delivery_offers
to authenticated;

create policy customer_addresses_read_own on public.customer_addresses for select to authenticated
  using (customer_id = (select auth.uid()));
create policy device_tokens_read_own on public.device_tokens for select to authenticated
  using (user_id = (select auth.uid()));
create policy order_lines_read on public.order_lines for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_lines.order_id));
create policy delivery_offers_read_own on public.delivery_offers for select to authenticated
  using (courier_id = (select auth.uid()));

-- A courier reads an order, and so its drop-off address, only while carrying
-- it. Once delivered, cancelled or handed to someone else, it is gone.
drop policy orders_read on public.orders;
create policy orders_read on public.orders
  for select to authenticated
  using (
    customer_id = (select auth.uid())
    or exists (
      select 1 from public.role_assignments ra
      where ra.store_id = orders.store_id
        and ra.user_id = (select auth.uid())
        and ra.role in ('merchant_owner', 'merchant_staff')
    )
    or exists (
      select 1 from public.delivery_jobs j
      where j.order_id = orders.id
        and j.courier_id = (select auth.uid())
        and j.state in ('assigned', 'at_pickup', 'picked_up', 'at_dropoff')
    )
  );

-- ---------------------------------------------------------------------------
-- Realtime: who may listen on which private topic
-- ---------------------------------------------------------------------------

-- order:<id>  the order's customer, its store's staff, and its courier
-- store:<id>  the store's staff (new orders arrive here)
-- courier:<id> that courier (offers arrive here)
-- There is no insert policy: clients cannot broadcast; only the service can.
create policy realtime_listen on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and case
      when (select realtime.topic()) ~ '^order:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        exists (
          select 1 from public.orders o
          where o.id = substr((select realtime.topic()), 7)::uuid
        )
      when (select realtime.topic()) ~ '^store:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        exists (
          select 1 from public.role_assignments ra
          where ra.user_id = (select auth.uid())
            and ra.role in ('merchant_owner', 'merchant_staff')
            and ra.store_id = substr((select realtime.topic()), 7)::uuid
        )
      when (select realtime.topic()) ~ '^courier:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        substr((select realtime.topic()), 9)::uuid = (select auth.uid())
      else false
    end
  );

-- ---------------------------------------------------------------------------
-- The service role: exactly what its code uses
-- ---------------------------------------------------------------------------

grant usage on schema private, extensions to service_api;

-- Geography and text-search functions, unless the role can already run them.
-- A grant that fails here fails the migration, rather than the service later.
do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
      from pg_proc p
      join pg_depend d on d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e'
      join pg_extension e on e.oid = d.refobjid
     where e.extname in ('postgis', 'pg_trgm')
  loop
    if not has_function_privilege('service_api', f, 'execute') then
      execute format('grant execute on function %s to service_api', f);
    end if;
  end loop;
end;
$$;

grant execute on function private.broadcast(text, text, jsonb) to service_api;
grant execute on function private.user_id_by_email(text) to service_api;

-- Reads.
grant select on
  public.profiles,
  public.merchants,
  public.stores,
  public.zones,
  public.store_hours,
  public.menu_categories,
  public.store_items,
  public.modifier_groups,
  public.modifier_options,
  public.item_modifier_groups,
  public.customer_addresses,
  public.device_tokens,
  public.orders,
  public.order_events,
  public.order_lines,
  public.delivery_jobs,
  public.delivery_offers,
  private.order_quotes,
  private.payments,
  private.webhook_events,
  private.courier_status,
  private.courier_locations,
  private.outbox,
  private.idempotency_keys,
  private.ledger_accounts,
  private.ledger_entries,
  private.ledger_lines,
  private.audit_log
to service_api;

-- Writes. Records that are history (events, lines, ledger, audit, webhooks)
-- are insert-only; updates are limited to the columns that may change.
grant insert on
  public.merchants,
  public.stores,
  public.zones,
  public.store_hours,
  public.role_assignments,
  public.customer_addresses,
  public.device_tokens,
  public.orders,
  public.order_events,
  public.order_lines,
  public.delivery_jobs,
  public.delivery_offers,
  private.order_quotes,
  private.payments,
  private.webhook_events,
  private.courier_status,
  private.courier_locations,
  private.outbox,
  private.idempotency_keys,
  private.ledger_entries,
  private.ledger_lines,
  private.audit_log
to service_api;

grant update (legal_name, status, commission_bps) on public.merchants to service_api;
grant update (
  name, status, timezone, zone_id, location, address_line1, address_line2, city,
  region, postal_code, delivery_radius_m, prep_minutes, accepting_orders, image_url
) on public.stores to service_api;
grant update (
  name, area, status, delivery_fee_cents, service_fee_bps, service_fee_min_cents,
  service_fee_max_cents, small_order_threshold_cents, small_order_fee_cents, tax_bps,
  courier_base_pay_cents, courier_pay_per_mile_cents, offer_radius_m
) on public.zones to service_api;
grant update (is_available) on public.store_items to service_api;
grant update (is_available) on public.modifier_options to service_api;
grant update (
  label, line1, line2, city, region, postal_code, location, instructions, dropoff
) on public.customer_addresses to service_api;
grant update (user_id, app, platform, last_seen_at) on public.device_tokens to service_api;
grant update (state, state_version, estimated_ready_at) on public.orders to service_api;
grant update (state, state_version, courier_id, offer_rounds) on public.delivery_jobs to service_api;
grant update (response, responded_at) on public.delivery_offers to service_api;
grant update (
  status, intent_id, captured_cents, refunded_cents, capture_before
) on private.payments to service_api;
grant update (online, last_point, last_seen_at) on private.courier_status to service_api;
grant update (
  available_at, attempts, processed_at, last_error, locked_until, dead_at
) on private.outbox to service_api;
grant update (status_code, response) on private.idempotency_keys to service_api;

grant delete on
  public.store_hours,
  public.role_assignments,
  public.customer_addresses,
  public.device_tokens,
  private.courier_locations,
  private.idempotency_keys
to service_api;

-- Row-level security still applies to service_api: it sees and writes every
-- row of the tables above, within the grants.
do $$
declare
  t text;
begin
  foreach t in array array[
    'public.profiles', 'public.merchants', 'public.stores', 'public.zones',
    'public.store_hours', 'public.menu_categories', 'public.store_items',
    'public.modifier_groups', 'public.modifier_options', 'public.item_modifier_groups',
    'public.role_assignments', 'public.customer_addresses', 'public.device_tokens',
    'public.orders', 'public.order_events', 'public.order_lines',
    'public.delivery_jobs', 'public.delivery_offers',
    'private.order_quotes', 'private.payments', 'private.webhook_events',
    'private.courier_status', 'private.courier_locations', 'private.outbox',
    'private.idempotency_keys', 'private.ledger_accounts', 'private.ledger_entries',
    'private.ledger_lines', 'private.audit_log'
  ]
  loop
    execute format(
      'create policy service_api_all on %s to service_api using (true) with check (true)',
      t
    );
  end loop;
end;
$$;
