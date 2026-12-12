-- Restaurant onboarding: a restaurant applies on the website, pays a one-time
-- activation fee, and the operations team approves or declines it. Approval
-- grants the merchant_owner role, which opens the restaurant panel; a
-- declined application that was paid is refunded in full.
--
-- One row per applying merchant. Written only by the service; clients read
-- it through the service, so no client policies.

create table private.merchant_applications (
  merchant_id uuid primary key references public.merchants (id),
  store_id uuid not null unique references public.stores (id),
  -- Who applied. An account that has applied is a business record and is
  -- closed by an admin, not self-deleted (see delete_customer_account below).
  applicant_id uuid not null references public.profiles (id),
  state text not null default 'awaiting_payment'
    check (state in ('awaiting_payment', 'in_review', 'approved', 'declined')),
  contact_name text not null check (char_length(contact_name) between 1 and 120),
  -- US numbers only, stored as E.164: +1 then ten digits.
  phone text not null check (phone ~ '^\+1[2-9][0-9]{2}[2-9][0-9]{6}$'),
  cuisine text not null check (char_length(cuisine) between 1 and 60),

  -- The fee, fixed when the checkout is created, so a later price change
  -- never alters what this restaurant was shown.
  fee_cents integer check (fee_cents between 50 and 10000000),
  currency public.currency_code not null default 'USD',
  checkout_session_id text unique check (checkout_session_id ~ '^cs_(test|live)_[A-Za-z0-9]+$'),
  payment_intent_id text unique check (payment_intent_id ~ '^pi_[A-Za-z0-9]+$'),
  paid_at timestamptz,

  decided_at timestamptz,
  decided_by uuid references public.profiles (id) on delete set null,
  decline_reason text check (char_length(decline_reason) between 1 and 500),
  -- A declined, paid application owes a refund: pending until Stripe says.
  refund_status text check (refund_status in ('pending', 'succeeded', 'failed')),
  refund_id text unique check (refund_id ~ '^re_[A-Za-z0-9]+$'),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Review starts only once the fee is paid.
  constraint merchant_applications_paid_before_review
    check (state = 'awaiting_payment' or state = 'declined' or paid_at is not null),
  constraint merchant_applications_payment_recorded
    check (paid_at is null or (payment_intent_id is not null and fee_cents is not null)),
  constraint merchant_applications_decision_recorded
    check ((state in ('approved', 'declined')) = (decided_at is not null)),
  constraint merchant_applications_decline_reason
    check ((state = 'declined') = (decline_reason is not null)),
  -- Paid and declined means a refund is owed; nothing else has one.
  constraint merchant_applications_refund_owed
    check ((refund_status is not null) = (state = 'declined' and paid_at is not null))
);

-- One open application per person at a time.
create unique index merchant_applications_one_open
  on private.merchant_applications (applicant_id)
  where state in ('awaiting_payment', 'in_review');
create index merchant_applications_state on private.merchant_applications (state, created_at);

create trigger merchant_applications_touch before update on private.merchant_applications
  for each row execute function private.touch_updated_at();

alter table private.merchant_applications enable row level security;
create policy service_api_all on private.merchant_applications
  to service_api using (true) with check (true);

grant select, insert on private.merchant_applications to service_api;
grant update (
  state, fee_cents, currency, checkout_session_id, payment_intent_id, paid_at,
  decided_at, decided_by, decline_reason, refund_status, refund_id
) on private.merchant_applications to service_api;

-- The webhook inbox stays append-only: what Stripe sent, as sent. Which
-- events have been fully processed is kept beside it, so an event stored
-- but not processed (a crash part-way) is processed again on Stripe's retry.
create table private.webhook_events_processed (
  provider text not null,
  event_id text not null,
  processed_at timestamptz not null default now(),
  primary key (provider, event_id),
  foreign key (provider, event_id)
    references private.webhook_events (provider, event_id)
);
alter table private.webhook_events_processed enable row level security;
create policy service_api_all on private.webhook_events_processed
  to service_api using (true) with check (true);
grant select, insert on private.webhook_events_processed to service_api;

-- Self-service deletion refuses an account that has applied as a restaurant,
-- as it does for store staff: the application, its payment and any refund
-- are business records. Otherwise unchanged from 20261211120000.
create or replace function private.delete_customer_account(p_user uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Waits for, then blocks, anything else changing this account.
  perform 1 from public.profiles where id = p_user for update;
  if not found then
    return 'not_found';
  end if;

  if exists (
       select 1 from public.role_assignments
        where user_id = p_user and role <> 'customer'
     )
     or exists (select 1 from public.delivery_jobs where courier_id = p_user)
     or exists (select 1 from public.delivery_offers where courier_id = p_user)
     or exists (
       select 1 from private.merchant_applications where applicant_id = p_user
     )
  then
    return 'staff_account';
  end if;

  -- Delivered and collected orders are over for the customer; the rest are
  -- still moving and need someone to hand them to.
  if exists (
       select 1 from public.orders
        where customer_id = p_user
          and state not in ('delivered', 'collected', 'completed', 'cancelled',
                            'rejected', 'expired', 'returned')
     )
  then
    return 'open_orders';
  end if;

  update public.orders
     set dropoff_address = (
           select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
             from jsonb_each(dropoff_address)
            where key in ('city', 'region', 'postalCode', 'postal_code')
         ),
         dropoff_point = extensions.st_snaptogrid(
           dropoff_point::extensions.geometry, 0.01
         )::extensions.geography,
         updated_at = now()
   where customer_id = p_user
     and dropoff_address is not null;

  -- Cascades to the profile and everything that hangs off it; orders keep
  -- their rows with customer_id set to null.
  delete from auth.users where id = p_user;
  return 'deleted';
end;
$$;
