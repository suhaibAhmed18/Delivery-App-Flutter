-- Demo data for local development only; `supabase db reset` loads it after
-- the migrations. It holds no users: sign up in an app, then grant roles
-- with backend/service/scripts/grant-role.mjs.

-- Central Austin. Fees: $2.99 delivery, 10% service ($1.99 to $8), $2 under
-- $10, 8.25% interim sales tax. Couriers: $4 plus $1 a mile.
insert into public.zones (
  id, name, area, delivery_fee_cents, service_fee_bps, service_fee_min_cents,
  service_fee_max_cents, small_order_threshold_cents, small_order_fee_cents, tax_bps,
  courier_base_pay_cents, courier_pay_per_mile_cents
) values (
  '5eed0000-0000-4000-8000-000000000001', 'Austin (demo)',
  'MULTIPOLYGON(((-97.85 30.15, -97.60 30.15, -97.60 30.45, -97.85 30.45, -97.85 30.15)))',
  299, 1000, 199, 800, 1000, 200, 825, 400, 100
);

insert into public.merchants (id, legal_name, status, commission_bps)
values ('5eed0000-0000-4000-8000-000000000101', 'Osteria Lucia LLC', 'active', 1500);

insert into public.stores (
  id, merchant_id, kind, name, timezone, status, zone_id, location,
  address_line1, city, region, postal_code, delivery_radius_m, prep_minutes, image_url
) values (
  '5eed0000-0000-4000-8000-000000000201', '5eed0000-0000-4000-8000-000000000101',
  'restaurant', 'Osteria Lucia', 'America/Chicago', 'active',
  '5eed0000-0000-4000-8000-000000000001', 'POINT(-97.7425 30.2685)',
  '600 Congress Ave', 'Austin', 'TX', '78701', 8000, 20,
  'https://images.unsplash.com/photo-1473093295043-cdd812d0e601?auto=format&fit=crop&w=1200&q=72'
);

-- Open almost around the clock, so the demo works from any time zone.
insert into public.store_hours (store_id, weekday, opens_at, closes_at)
select '5eed0000-0000-4000-8000-000000000201', d, '00:00', '23:59'
  from generate_series(0, 6) as d;

insert into public.menu_categories (id, store_id, name, position) values
  ('5eed0000-0000-4000-8000-000000000301', '5eed0000-0000-4000-8000-000000000201', 'Pasta', 1),
  ('5eed0000-0000-4000-8000-000000000302', '5eed0000-0000-4000-8000-000000000201', 'Mains', 2),
  ('5eed0000-0000-4000-8000-000000000303', '5eed0000-0000-4000-8000-000000000201', 'Dessert', 3),
  ('5eed0000-0000-4000-8000-000000000304', '5eed0000-0000-4000-8000-000000000201', 'Drinks', 4);

insert into public.store_items (
  id, store_id, category_id, name, description, price_cents, image_url,
  is_available, restriction_class, position
) values
  ('5eed0000-0000-4000-8000-000000000401', '5eed0000-0000-4000-8000-000000000201',
   '5eed0000-0000-4000-8000-000000000301', 'Tagliatelle al ragù',
   'Slow-cooked beef ragù, parmesan', 1800,
   'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?auto=format&fit=crop&w=600&q=72',
   true, 'none', 1),
  ('5eed0000-0000-4000-8000-000000000402', '5eed0000-0000-4000-8000-000000000201',
   '5eed0000-0000-4000-8000-000000000301', 'Cacio e pepe',
   'Pecorino romano, cracked black pepper', 1600, null, true, 'none', 2),
  ('5eed0000-0000-4000-8000-000000000403', '5eed0000-0000-4000-8000-000000000201',
   '5eed0000-0000-4000-8000-000000000302', 'Garden bowl',
   'Farro, roasted vegetables, herb dressing. Vegan; contains nuts.', 1150,
   'https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=600&q=72',
   true, 'none', 1),
  ('5eed0000-0000-4000-8000-000000000404', '5eed0000-0000-4000-8000-000000000201',
   '5eed0000-0000-4000-8000-000000000302', 'Chicken milanese',
   'Arugula, shaved parmesan, lemon', 2100, null, true, 'none', 2),
  ('5eed0000-0000-4000-8000-000000000405', '5eed0000-0000-4000-8000-000000000201',
   '5eed0000-0000-4000-8000-000000000303', 'Ricotta pancakes',
   'Berries, maple syrup', 900,
   'https://images.unsplash.com/photo-1567620905732-2d1ec7ab7445?auto=format&fit=crop&w=600&q=72',
   true, 'none', 1),
  -- Sold out, to show how the apps treat it.
  ('5eed0000-0000-4000-8000-000000000406', '5eed0000-0000-4000-8000-000000000201',
   '5eed0000-0000-4000-8000-000000000303', 'Tiramisù',
   'Mascarpone, espresso, cocoa', 850, null, false, 'none', 2),
  ('5eed0000-0000-4000-8000-000000000407', '5eed0000-0000-4000-8000-000000000201',
   '5eed0000-0000-4000-8000-000000000304', 'Sparkling water',
   '500 ml', 350, null, true, 'none', 1),
  -- Age-restricted: never listed or sold until the P3 ID checks.
  ('5eed0000-0000-4000-8000-000000000408', '5eed0000-0000-4000-8000-000000000201',
   '5eed0000-0000-4000-8000-000000000304', 'House red wine',
   'Glass, Montepulciano', 1200, null, true, 'age_21', 2);

insert into public.modifier_groups (id, store_id, name, min_choices, max_choices) values
  ('5eed0000-0000-4000-8000-000000000501', '5eed0000-0000-4000-8000-000000000201', 'Size', 1, 1),
  ('5eed0000-0000-4000-8000-000000000502', '5eed0000-0000-4000-8000-000000000201', 'Add on', 0, 3),
  ('5eed0000-0000-4000-8000-000000000503', '5eed0000-0000-4000-8000-000000000201', 'Protein', 1, 1);

insert into public.modifier_options (id, group_id, store_id, name, price_cents, position) values
  ('5eed0000-0000-4000-8000-000000000601', '5eed0000-0000-4000-8000-000000000501',
   '5eed0000-0000-4000-8000-000000000201', 'Regular', 0, 1),
  ('5eed0000-0000-4000-8000-000000000602', '5eed0000-0000-4000-8000-000000000501',
   '5eed0000-0000-4000-8000-000000000201', 'Large', 400, 2),
  ('5eed0000-0000-4000-8000-000000000603', '5eed0000-0000-4000-8000-000000000502',
   '5eed0000-0000-4000-8000-000000000201', 'Extra parmesan', 150, 1),
  ('5eed0000-0000-4000-8000-000000000604', '5eed0000-0000-4000-8000-000000000502',
   '5eed0000-0000-4000-8000-000000000201', 'Burrata', 450, 2),
  ('5eed0000-0000-4000-8000-000000000605', '5eed0000-0000-4000-8000-000000000502',
   '5eed0000-0000-4000-8000-000000000201', 'Chili flakes', 0, 3),
  ('5eed0000-0000-4000-8000-000000000606', '5eed0000-0000-4000-8000-000000000503',
   '5eed0000-0000-4000-8000-000000000201', 'Crispy tofu', 0, 1),
  ('5eed0000-0000-4000-8000-000000000607', '5eed0000-0000-4000-8000-000000000503',
   '5eed0000-0000-4000-8000-000000000201', 'Grilled chicken', 300, 2);

insert into public.item_modifier_groups (item_id, group_id, store_id, position) values
  ('5eed0000-0000-4000-8000-000000000401', '5eed0000-0000-4000-8000-000000000501',
   '5eed0000-0000-4000-8000-000000000201', 1),
  ('5eed0000-0000-4000-8000-000000000401', '5eed0000-0000-4000-8000-000000000502',
   '5eed0000-0000-4000-8000-000000000201', 2),
  ('5eed0000-0000-4000-8000-000000000402', '5eed0000-0000-4000-8000-000000000501',
   '5eed0000-0000-4000-8000-000000000201', 1),
  ('5eed0000-0000-4000-8000-000000000402', '5eed0000-0000-4000-8000-000000000502',
   '5eed0000-0000-4000-8000-000000000201', 2),
  ('5eed0000-0000-4000-8000-000000000403', '5eed0000-0000-4000-8000-000000000503',
   '5eed0000-0000-4000-8000-000000000201', 1);
