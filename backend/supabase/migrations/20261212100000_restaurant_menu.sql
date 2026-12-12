-- The restaurant panel: owners edit their menu, prices, options, hours and
-- photos; staff mark dishes sold out and pause new orders. The service makes
-- every change, scoped to the caller's own store, through service_api. The
-- tables and their service_api policies exist since 20261209150000; this
-- grants only the writes the panel needs.

-- ---------------------------------------------------------------------------
-- Menu writes
-- ---------------------------------------------------------------------------

grant insert, delete on public.menu_categories to service_api;
grant update (name, position) on public.menu_categories to service_api;

-- Items are written without restriction_class, so it keeps its default,
-- 'none': age-restricted goods wait for the checks they need (P3).
grant insert (
  store_id, category_id, name, description, price_cents, image_url, is_available, position
) on public.store_items to service_api;
grant update (
  category_id, name, description, price_cents, image_url, position
) on public.store_items to service_api;
grant delete on public.store_items to service_api;

grant insert, delete on public.modifier_groups to service_api;
grant update (name, min_choices, max_choices) on public.modifier_groups to service_api;

grant insert, delete on public.modifier_options to service_api;
grant update (name, price_cents, position) on public.modifier_options to service_api;

grant insert, delete on public.item_modifier_groups to service_api;

-- ---------------------------------------------------------------------------
-- Photos: Supabase Storage
-- ---------------------------------------------------------------------------

-- Store and dish photos, readable by anyone (menus are public). Storage
-- itself refuses anything over 5 MB or not declared as JPEG, PNG or WebP.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('store-photos', 'store-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- A store's owner may add files to that store's folder, named
-- <storeId>/<random uuid>.<jpg|png|webp>, and nothing else: no other folder,
-- no chosen names, no overwriting, renaming or deleting (no update or delete
-- policy). Staff, customers and signed-out visitors cannot upload at all.
-- The service then records a photo only if it lies in that store's folder.
create policy store_photos_owner_upload on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'store-photos'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
    and exists (
      select 1 from public.role_assignments ra
      where ra.user_id = (select auth.uid())
        and ra.role = 'merchant_owner'
        and ra.store_id::text = split_part(name, '/', 1)
    )
  );
