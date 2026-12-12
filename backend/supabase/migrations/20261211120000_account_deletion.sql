-- Customers delete their own account from the app (App Store guideline
-- 5.1.1(v), Google Play's account deletion policy) or from the website.
--
-- Deleting means deleting: the sign-in, profile, saved addresses, device
-- tokens and role grants go. Past orders stay, because sales tax and payment
-- disputes need them, but they no longer point at the person and keep only
-- the city, state and ZIP of the drop-off, with its point rounded to about a
-- kilometre.

alter table public.orders
  alter column customer_id drop not null,
  drop constraint orders_customer_id_fkey,
  add constraint orders_customer_id_fkey
    foreign key (customer_id) references public.profiles (id) on delete set null;

-- One transaction, so an account is never half deleted. Answers:
--   'deleted'        done;
--   'not_found'      no such account (already deleted);
--   'open_orders'    an order is still on its way; try again once it ends;
--   'staff_account'  the account has worked for a store, as a courier or as
--                    staff, and is closed by an admin instead.
create function private.delete_customer_account(p_user uuid)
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

revoke all on function private.delete_customer_account(uuid) from public, anon, authenticated;
grant execute on function private.delete_customer_account(uuid) to service_api;
