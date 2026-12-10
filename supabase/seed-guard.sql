-- Yarnie Guard seed data: shop catalog + Guard test accounts' data.
--
-- Run this in the Supabase SQL Editor of YOUR OWN Supabase project after
-- the schema migrations (including the Guard migrations) are applied.
-- It is idempotent — running it again updates the catalog in place and
-- does not duplicate test orders.
--
-- BEFORE the test-data section can run you must:
--   1. Create three users in Supabase Dashboard → Authentication → Users:
--        - your real admin account
--        - Guard test customer A  (e.g. guard-test-a@yourdomain)
--        - Guard test customer B  (e.g. guard-test-b@yourdomain)
--      A and B are throwaway customers Guard signs in as to try cheating
--      tricks (reading each other's orders, tampering with prices...).
--      Never use real customer accounts for this.
--   2. Copy their UUIDs from the Auth dashboard and replace the three
--      placeholder UUIDs in the DO block at the bottom of this file.
--      Until you do, that section only raises a NOTICE and inserts
--      nothing — the catalog seed above it still runs.
--   3. Set these environment variables in Vercel (and .env locally):
--        GUARD_TEST_A_EMAIL / GUARD_TEST_A_PASSWORD
--        GUARD_TEST_B_EMAIL / GUARD_TEST_B_PASSWORD
--      matching the A/B users you created. The admin role grant for your
--      admin account happens in the DO block below (user_roles insert).
--
-- Prices are PKR. Product images point at the files already in
-- public/products/.

-- ---------------------------------------------------------------------------
-- Categories
-- ---------------------------------------------------------------------------

INSERT INTO public.categories (name, slug, description, sort_order)
VALUES
  ('Bags', 'bags', 'Hand-crocheted totes, net bags and pouches.', 1),
  ('Wearables', 'wearables', 'Cardigans, beanies and hats, stitched to order.', 2),
  ('Home Decor', 'home-decor', 'Coasters, cushions and bouquets that never wilt.', 3),
  ('Accessories', 'accessories', 'Charms, scrunchies and little cases.', 4)
ON CONFLICT (slug) DO UPDATE
  SET name = EXCLUDED.name,
      description = EXCLUDED.description,
      sort_order = EXCLUDED.sort_order;

-- ---------------------------------------------------------------------------
-- Products (12, matching public/products/*.jpg)
-- ---------------------------------------------------------------------------

INSERT INTO public.products
  (slug, name, description, price, stock, category_id, images, is_featured, is_active)
SELECT
  v.slug,
  v.name,
  v.description,
  v.price,
  v.stock,
  c.id,
  ARRAY['/products/' || v.image_file],
  v.is_featured,
  true
FROM (VALUES
  ('blush-rose-tote',       'Blush Rose Tote',       'Roomy everyday tote with blush rose stitching.',        4500, 8,  'bags',       'blush-rose-tote.jpg',       true),
  ('meadow-net-bag',        'Meadow Net Bag',        'Stretchy market net bag in meadow green.',              2800, 12, 'bags',       'meadow-net-bag.jpg',        false),
  ('lavender-pouch',        'Lavender Pouch',        'Drawstring pouch for bits and bobs, lavender yarn.',    1200, 20, 'bags',       'lavender-pouch.jpg',        false),
  ('buttercream-cardigan',  'Buttercream Cardigan',  'Soft oversized cardigan in buttercream.',               6500, 5,  'wearables',  'buttercream-cardigan.jpg',  true),
  ('oatmeal-beanie',        'Oatmeal Beanie',        'Warm ribbed beanie in oatmeal.',                        1800, 15, 'wearables',  'oatmeal-beanie.jpg',        false),
  ('strawberry-bucket-hat', 'Strawberry Bucket Hat', 'Bucket hat with strawberry spots and a leaf brim.',     2400, 10, 'wearables',  'strawberry-bucket-hat.jpg', true),
  ('daisy-scrunchies',      'Daisy Scrunchies',      'Set of daisy scrunchies, gentle on hair.',               600, 30, 'accessories','daisy-scrunchies.jpg',      false),
  ('cherry-charm',          'Cherry Charm',          'Bag charm with twin cherries.',                          800, 25, 'accessories','cherry-charm.jpg',          false),
  ('mini-frog-case',        'Mini Frog Case',        'Tiny frog case for earbuds and coins.',                 1500, 14, 'accessories','mini-frog-case.jpg',        false),
  ('sage-daisy-coasters',   'Sage Daisy Coasters',   'Set of four sage coasters with daisy centres.',         1600, 18, 'home-decor', 'sage-daisy-coasters.jpg',   false),
  ('sunflower-cushion',     'Sunflower Cushion',     'Sunflower cushion cover, sunshine included.',           3200, 6,  'home-decor', 'sunflower-cushion.jpg',     true),
  ('pastel-tulip-bouquet',  'Pastel Tulip Bouquet',  'Pastel tulips that never need water.',                  3800, 7,  'home-decor', 'pastel-tulip-bouquet.jpg',  false)
) AS v(slug, name, description, price, stock, category_slug, image_file, is_featured)
JOIN public.categories c ON c.slug = v.category_slug
ON CONFLICT (slug) DO UPDATE
  SET name = EXCLUDED.name,
      description = EXCLUDED.description,
      price = EXCLUDED.price,
      stock = EXCLUDED.stock,
      category_id = EXCLUDED.category_id,
      images = EXCLUDED.images,
      is_featured = EXCLUDED.is_featured,
      is_active = true;

-- ---------------------------------------------------------------------------
-- Guard test data (admin grant + A/B orders)
--
-- REPLACE the three placeholder UUIDs below with the real Auth user ids
-- (Dashboard → Authentication → Users). While any placeholder is still
-- in place this block raises a NOTICE and inserts nothing.
-- ---------------------------------------------------------------------------

DO $$
DECLARE
  -- >>> REPLACE THESE with real UUIDs from the Auth dashboard <<<
  admin_uuid UUID := '00000000-0000-0000-0000-00000000000a';
  test_a_uuid UUID := '00000000-0000-0000-0000-00000000000b';
  test_b_uuid UUID := '00000000-0000-0000-0000-00000000000c';
BEGIN
  IF admin_uuid = '00000000-0000-0000-0000-00000000000a'
     OR test_a_uuid = '00000000-0000-0000-0000-00000000000b'
     OR test_b_uuid = '00000000-0000-0000-0000-00000000000c' THEN
    RAISE NOTICE 'Guard seed: placeholder UUIDs not replaced yet — skipping admin grant and test orders. Create Admin/A/B in Authentication, paste their UUIDs into seed-guard.sql, then re-run.';
    RETURN;
  END IF;

  -- Profiles (the sign-up trigger usually creates these; harmless if so).
  INSERT INTO public.profiles (id, email, full_name)
  VALUES
    (admin_uuid, 'admin@guard-seed.invalid', 'Shop Admin'),
    (test_a_uuid, 'guard-test-a@guard-seed.invalid', 'Guard Test A'),
    (test_b_uuid, 'guard-test-b@guard-seed.invalid', 'Guard Test B')
  ON CONFLICT (id) DO NOTHING;

  -- Grant admin to your account. A and B stay plain customers on purpose:
  -- Guard attacks the shop as them.
  INSERT INTO public.user_roles (user_id, role)
  VALUES (admin_uuid, 'admin')
  ON CONFLICT (user_id, role) DO NOTHING;

  -- One real order each for A and B, so cross-customer read probes have
  -- something worth stealing. Marked in notes for idempotency.
  INSERT INTO public.orders
    (user_id, status, subtotal, shipping_fee, total, payment_method,
     shipping_name, shipping_phone, shipping_address, shipping_city, notes)
  SELECT test_a_uuid, 'pending', 4500, 250, 4750, 'cod',
         'Guard Test A', '0300-0000000', 'Guard seed address A', 'Lahore',
         'guard-seed-test-order-a'
  WHERE NOT EXISTS (
    SELECT 1 FROM public.orders WHERE notes = 'guard-seed-test-order-a'
  );

  INSERT INTO public.orders
    (user_id, status, subtotal, shipping_fee, total, payment_method,
     shipping_name, shipping_phone, shipping_address, shipping_city, notes)
  SELECT test_b_uuid, 'pending', 2400, 250, 2650, 'cod',
         'Guard Test B', '0300-0000000', 'Guard seed address B', 'Karachi',
         'guard-seed-test-order-b'
  WHERE NOT EXISTS (
    SELECT 1 FROM public.orders WHERE notes = 'guard-seed-test-order-b'
  );

  -- One custom order each, same idea.
  INSERT INTO public.custom_orders
    (user_id, contact_name, contact_phone, description, size, color, budget, status)
  SELECT test_a_uuid, 'Guard Test A', '0300-0000000',
         'guard-seed-test-custom-order-a: crochet tote in blush pink',
         'Medium', 'Blush pink', 5000, 'pending'
  WHERE NOT EXISTS (
    SELECT 1 FROM public.custom_orders
    WHERE description LIKE 'guard-seed-test-custom-order-a%'
  );

  INSERT INTO public.custom_orders
    (user_id, contact_name, contact_phone, description, size, color, budget, status)
  SELECT test_b_uuid, 'Guard Test B', '0300-0000000',
         'guard-seed-test-custom-order-b: bucket hat in sage green',
         'One size', 'Sage green', 3000, 'pending'
  WHERE NOT EXISTS (
    SELECT 1 FROM public.custom_orders
    WHERE description LIKE 'guard-seed-test-custom-order-b%'
  );

  RAISE NOTICE 'Guard seed: admin granted, test orders for A and B are in place.';
END $$;
