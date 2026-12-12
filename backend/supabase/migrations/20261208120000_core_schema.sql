-- Core schema v0.
--
-- Identity and roles, merchants and stores, orders with their history,
-- delivery jobs, the money ledger, and service plumbing (outbox, idempotency
-- keys, audit log). Zones and geo queries (PostGIS) arrive in P2.
--
-- Rules:
-- * Clients only read, under row-level security. Every write goes through
--   the service, which decides state transitions (one place) and relies on
--   the version columns here for optimistic locking.
-- * Money is integer cents. The ledger is double-entry and append-only; the
--   database refuses an unbalanced entry at commit.
-- * Everything in schema "private" is unreachable from client apps: it is not
--   exposed by the API and no client role is granted anything on it.

create schema private;
revoke all on schema private from public;

-- ---------------------------------------------------------------------------
-- Shared types
-- ---------------------------------------------------------------------------

create domain public.currency_code as text
  check (value ~ '^[A-Z]{3}$');

create domain public.order_kind as text
  check (value in ('restaurant', 'retail', 'parcel'));

create domain public.fulfilment as text
  check (value in ('delivery', 'pickup'));

create domain public.order_state as text
  check (value in (
    'pending_payment', 'placed', 'accepted', 'picking', 'packed', 'ready',
    'courier_assigned', 'picked_up', 'delivered', 'collected',
    'undeliverable', 'returning', 'returned',
    'completed', 'cancelled', 'rejected', 'expired'
  ));

create domain public.actor_role as text
  check (value in ('customer', 'merchant', 'courier', 'provider', 'system', 'admin'));

create domain public.delivery_job_state as text
  check (value in (
    'unassigned', 'offered', 'assigned', 'at_pickup', 'picked_up',
    'at_dropoff', 'delivered', 'failed', 'cancelled'
  ));

create domain public.delivery_provider as text
  check (value in ('own_fleet', 'uber_direct', 'doordash_drive'));

create function private.touch_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create function private.reject_change() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception '%.% is append-only', tg_table_schema, tg_table_name
    using errcode = '55000';
end;
$$;

-- ---------------------------------------------------------------------------
-- Identity and roles
-- ---------------------------------------------------------------------------

-- One row per signed-in user, guests included. Orders reference profiles
-- without cascading, so account deletion goes through the service, which
-- removes personal data and keeps the order records the law requires.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.merchants (
  id uuid primary key default gen_random_uuid(),
  legal_name text not null check (char_length(legal_name) between 1 and 200),
  is_platform_owned boolean not null default false,
  status text not null default 'onboarding'
    check (status in ('onboarding', 'active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.stores (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.merchants (id),
  kind text not null check (kind in ('restaurant', 'platform_store', 'shop')),
  name text not null check (char_length(name) between 1 and 200),
  -- IANA time zone name, e.g. America/Chicago. The service checks it is real.
  timezone text not null check (timezone ~ '^[A-Za-z_]+(/[A-Za-z0-9_+-]+)+$'),
  status text not null default 'draft'
    check (status in ('draft', 'active', 'paused', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index stores_merchant_id on public.stores (merchant_id);

create table public.role_assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in (
    'customer', 'courier', 'merchant_owner', 'merchant_staff', 'support', 'admin'
  )),
  -- Merchant roles are scoped to one store; every other role is platform-wide.
  store_id uuid references public.stores (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint role_assignments_scope
    check ((role in ('merchant_owner', 'merchant_staff')) = (store_id is not null)),
  constraint role_assignments_unique unique nulls not distinct (user_id, role, store_id)
);
create index role_assignments_user_id on public.role_assignments (user_id);
create index role_assignments_store_id on public.role_assignments (store_id);

-- ---------------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------------

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  kind public.order_kind not null,
  fulfilment public.fulfilment not null,
  customer_id uuid not null references public.profiles (id),
  -- A parcel is an order without a store.
  store_id uuid references public.stores (id),
  state public.order_state not null default 'pending_payment',
  -- Incremented on every transition; writers update only the version they read.
  state_version integer not null default 0 check (state_version >= 0),
  currency public.currency_code not null default 'USD',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint orders_store_by_kind check ((kind = 'parcel') = (store_id is null)),
  constraint orders_parcel_is_delivery check (kind <> 'parcel' or fulfilment = 'delivery')
);
create index orders_customer on public.orders (customer_id, created_at desc);
create index orders_store on public.orders (store_id, created_at desc);
create index orders_open_by_state on public.orders (state)
  where state not in ('completed', 'cancelled', 'rejected', 'expired', 'returned');

-- Append-only history: one row per transition.
create table public.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id),
  from_state public.order_state not null,
  to_state public.order_state not null,
  actor_role public.actor_role not null,
  -- Null for the system and for third-party fleets.
  actor_id uuid,
  -- The version the order reached with this transition.
  state_version integer not null check (state_version > 0),
  reason text check (char_length(reason) <= 500),
  occurred_at timestamptz not null default now(),
  constraint order_events_one_per_version unique (order_id, state_version)
);

-- ---------------------------------------------------------------------------
-- Delivery jobs: the logistics record, separate from the order
-- ---------------------------------------------------------------------------

create table public.delivery_jobs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id),
  provider public.delivery_provider not null default 'own_fleet',
  -- Our courier. Third-party fleets use their own couriers.
  courier_id uuid references public.profiles (id),
  state public.delivery_job_state not null default 'unassigned',
  state_version integer not null default 0 check (state_version >= 0),
  -- A return trip (goods back to the store or sender) is a separate job.
  is_return boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint delivery_jobs_own_fleet_courier check (
    provider <> 'own_fleet'
    or state not in ('assigned', 'at_pickup', 'picked_up', 'at_dropoff', 'delivered')
    or courier_id is not null
  )
);
create index delivery_jobs_order on public.delivery_jobs (order_id);
create index delivery_jobs_courier on public.delivery_jobs (courier_id) where courier_id is not null;
create unique index delivery_jobs_one_active_per_direction
  on public.delivery_jobs (order_id, is_return)
  where state not in ('delivered', 'failed', 'cancelled');

-- ---------------------------------------------------------------------------
-- Money ledger (private)
-- Sign convention: positive = debit, negative = credit.
-- ---------------------------------------------------------------------------

create table private.ledger_accounts (
  code text primary key check (code ~ '^[a-z][a-z0-9_]*$'),
  type text not null check (type in ('asset', 'liability', 'revenue', 'expense')),
  created_at timestamptz not null default now()
);

-- Restaurant flow. Retail, parcel and deal accounts arrive with those verticals.
-- Must match LEDGER_ACCOUNTS in backend/service (a database test checks it).
insert into private.ledger_accounts (code, type) values
  ('stripe_balance', 'asset'),
  ('order_clearing', 'liability'),
  ('merchant_payable', 'liability'),
  ('courier_payable', 'liability'),
  ('courier_tips_payable', 'liability'),
  ('sales_tax_payable', 'liability'),
  ('provider_payable', 'liability'),
  ('revenue_commission', 'revenue'),
  ('revenue_delivery_fee', 'revenue'),
  ('revenue_service_fee', 'revenue'),
  ('expense_courier_pay', 'expense'),
  ('expense_promo', 'expense'),
  ('expense_processing', 'expense'),
  ('expense_provider_delivery', 'expense'),
  ('expense_refund_loss', 'expense'),
  ('expense_dispute_loss', 'expense');

create table private.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders (id),
  kind text not null check (char_length(kind) between 1 and 64),
  -- Posting the same business event twice is a no-op, not a double charge.
  idempotency_key text not null unique check (char_length(idempotency_key) between 8 and 200),
  memo text check (char_length(memo) <= 500),
  occurred_at timestamptz not null default now()
);
create index ledger_entries_order on private.ledger_entries (order_id) where order_id is not null;

create table private.ledger_lines (
  id bigint generated always as identity primary key,
  entry_id uuid not null references private.ledger_entries (id),
  account_code text not null references private.ledger_accounts (code),
  amount_cents bigint not null check (amount_cents <> 0),
  currency public.currency_code not null
);
create index ledger_lines_entry on private.ledger_lines (entry_id);
create index ledger_lines_account on private.ledger_lines (account_code);

create function private.check_ledger_entry(p_entry uuid) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_lines integer;
  v_sum numeric;
  v_currencies integer;
begin
  select count(*), coalesce(sum(amount_cents), 0), count(distinct currency)
    into v_lines, v_sum, v_currencies
    from private.ledger_lines
    where entry_id = p_entry;

  if v_lines < 2 then
    raise exception 'ledger entry % has % line(s); at least 2 are required', p_entry, v_lines
      using errcode = '23514';
  end if;
  if v_currencies <> 1 then
    raise exception 'ledger entry % mixes currencies', p_entry
      using errcode = '23514';
  end if;
  if v_sum <> 0 then
    raise exception 'ledger entry % is unbalanced by % cents', p_entry, v_sum
      using errcode = '23514';
  end if;
end;
$$;

create function private.ledger_lines_balanced() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform private.check_ledger_entry(new.entry_id);
  return null;
end;
$$;

create function private.ledger_entries_balanced() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform private.check_ledger_entry(new.id);
  return null;
end;
$$;

-- Checked at commit, once all lines of the entry have been written.
create constraint trigger ledger_lines_balanced
  after insert on private.ledger_lines
  deferrable initially deferred
  for each row execute function private.ledger_lines_balanced();

create constraint trigger ledger_entries_balanced
  after insert on private.ledger_entries
  deferrable initially deferred
  for each row execute function private.ledger_entries_balanced();

-- ---------------------------------------------------------------------------
-- Service plumbing (private)
-- ---------------------------------------------------------------------------

-- Events and timers written in the same transaction as the state change.
create table private.outbox (
  id bigint generated always as identity primary key,
  topic text not null check (char_length(topic) between 1 and 100),
  payload jsonb not null,
  -- A timer is a row whose available_at is in the future.
  available_at timestamptz not null default now(),
  attempts integer not null default 0 check (attempts >= 0),
  processed_at timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);
create index outbox_pending on private.outbox (available_at) where processed_at is null;

create table private.idempotency_keys (
  scope text not null check (char_length(scope) between 1 and 100),
  key text not null check (char_length(key) between 8 and 200),
  request_hash text not null,
  status_code integer,
  response jsonb,
  created_at timestamptz not null default now(),
  primary key (scope, key)
);

create table private.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  actor_role text not null,
  action text not null check (char_length(action) between 1 and 100),
  target_table text not null,
  target_id text,
  before jsonb,
  after jsonb,
  occurred_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Triggers: updated_at and append-only tables
-- ---------------------------------------------------------------------------

create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();
create trigger merchants_touch before update on public.merchants
  for each row execute function private.touch_updated_at();
create trigger stores_touch before update on public.stores
  for each row execute function private.touch_updated_at();
create trigger orders_touch before update on public.orders
  for each row execute function private.touch_updated_at();
create trigger delivery_jobs_touch before update on public.delivery_jobs
  for each row execute function private.touch_updated_at();

create trigger order_events_append_only before update or delete on public.order_events
  for each row execute function private.reject_change();
create trigger order_events_no_truncate before truncate on public.order_events
  for each statement execute function private.reject_change();
create trigger ledger_entries_append_only before update or delete on private.ledger_entries
  for each row execute function private.reject_change();
create trigger ledger_entries_no_truncate before truncate on private.ledger_entries
  for each statement execute function private.reject_change();
create trigger ledger_lines_append_only before update or delete on private.ledger_lines
  for each row execute function private.reject_change();
create trigger ledger_lines_no_truncate before truncate on private.ledger_lines
  for each statement execute function private.reject_change();
create trigger audit_log_append_only before update or delete on private.audit_log
  for each row execute function private.reject_change();
create trigger audit_log_no_truncate before truncate on private.audit_log
  for each statement execute function private.reject_change();

-- ---------------------------------------------------------------------------
-- Access: row-level security on every table; reads only
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.merchants enable row level security;
alter table public.stores enable row level security;
alter table public.role_assignments enable row level security;
alter table public.orders enable row level security;
alter table public.order_events enable row level security;
alter table public.delivery_jobs enable row level security;
alter table private.ledger_accounts enable row level security;
alter table private.ledger_entries enable row level security;
alter table private.ledger_lines enable row level security;
alter table private.outbox enable row level security;
alter table private.idempotency_keys enable row level security;
alter table private.audit_log enable row level security;

revoke all on all tables in schema private from anon, authenticated;
revoke all on all sequences in schema private from anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

create policy profiles_read_own on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

create policy role_assignments_read_own on public.role_assignments
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Anyone can browse active stores; staff also see their own store in any status.
create policy stores_read on public.stores
  for select to anon, authenticated
  using (
    status = 'active'
    or exists (
      select 1 from public.role_assignments ra
      where ra.store_id = stores.id
        and ra.user_id = (select auth.uid())
        and ra.role in ('merchant_owner', 'merchant_staff')
    )
  );

-- Legal entities are visible only to their own staff.
create policy merchants_read_own on public.merchants
  for select to authenticated
  using (
    exists (
      select 1
      from public.stores s
      join public.role_assignments ra on ra.store_id = s.id
      where s.merchant_id = merchants.id
        and ra.user_id = (select auth.uid())
        and ra.role in ('merchant_owner', 'merchant_staff')
    )
  );

-- Couriers see only their own jobs. This policy must not read orders:
-- the orders policy reads delivery_jobs, and a cycle is an error.
create policy delivery_jobs_read_own on public.delivery_jobs
  for select to authenticated
  using (courier_id = (select auth.uid()));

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
    )
  );

-- History follows the order it belongs to.
create policy order_events_read on public.order_events
  for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_events.order_id));
