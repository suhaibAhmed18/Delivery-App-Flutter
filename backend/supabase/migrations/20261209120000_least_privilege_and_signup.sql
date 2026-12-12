-- Least privilege for every database role, and what signing up creates.
--
-- Supabase grants the client roles (anon, authenticated) write, truncate,
-- references and trigger rights on every new table in public, and Postgres
-- lets everyone execute every new function. Row-level security stops writes
-- made through the Data API, but not truncate, and not SQL that runs as a
-- client role. So client roles get exactly the reads their policies allow,
-- and nothing else, now and for every object later migrations create.

-- ---------------------------------------------------------------------------
-- Client roles: take the defaults back
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

-- Objects that later migrations create start with no client access at all.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
-- Postgres's own "everyone may execute" default is global; a per-schema
-- revoke cannot remove it.
alter default privileges revoke execute on functions from public;

-- Reads only, matching the policies in the core schema.
grant select on public.stores to anon, authenticated;
grant select on
  public.profiles,
  public.role_assignments,
  public.merchants,
  public.orders,
  public.order_events,
  public.delivery_jobs
to authenticated;

-- Signed-out visitors read stores. Their policy must not mention
-- role_assignments, which they cannot read, so the staff case moves to a
-- policy for signed-in users only.
drop policy stores_read on public.stores;

create policy stores_read_active on public.stores
  for select to anon, authenticated
  using (status = 'active');

create policy stores_read_staff on public.stores
  for select to authenticated
  using (
    exists (
      select 1 from public.role_assignments ra
      where ra.store_id = stores.id
        and ra.user_id = (select auth.uid())
        and ra.role in ('merchant_owner', 'merchant_staff')
    )
  );

-- ---------------------------------------------------------------------------
-- The service's own role
-- ---------------------------------------------------------------------------

-- The service connects as a login role that is a member of service_api, never
-- as postgres or service_role. It gets only what its code uses; each feature
-- adds its grants here, in a migration, so every right is reviewed.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'service_api') then
    create role service_api nologin;
  end if;
end;
$$;

grant usage on schema public to service_api;

-- Authorisation: the service reads a user's roles on every request, so a
-- revoked role stops working at once rather than when a token expires.
grant select on public.role_assignments to service_api;
create policy role_assignments_service_read on public.role_assignments
  for select to service_api
  using (true);

-- ---------------------------------------------------------------------------
-- Signing up
-- ---------------------------------------------------------------------------

-- Every new account gets a profile and the customer role, nothing more.
-- Courier and merchant roles are granted by staff through the service after
-- checks, never by the user. Nothing user-supplied (user metadata) is copied.
create function private.handle_new_user() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  insert into public.role_assignments (user_id, role) values (new.id, 'customer');
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();
