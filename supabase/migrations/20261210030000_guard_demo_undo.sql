-- TEMPORARY DEMO ONLY — Yarnie Guard "Undo fixes" for the live hackathon demo.
-- guard_demo_undo_fixes() deliberately reintroduces real flaws so Guard can
-- find them live; guard_demo_apply_fixes() restores the secure state.
-- Both are SECURITY DEFINER and executable ONLY by service_role (the admin
-- Guard Center calls them server-side after verifying the admin role).
-- REMOVE before production: drop both functions and confirm fixes applied.

CREATE OR REPLACE FUNCTION public.guard_demo_apply_fixes()
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- Drop every demo-vulnerable policy and demo-only grant.
  DROP POLICY IF EXISTS "Guard demo vulnerable orders read" ON public.orders;
  DROP POLICY IF EXISTS "Guard demo vulnerable custom orders read" ON public.custom_orders;
  DROP POLICY IF EXISTS "Guard demo vulnerable self promotion" ON public.user_roles;
  DROP POLICY IF EXISTS "Guard demo vulnerable product update" ON public.products;
  DROP POLICY IF EXISTS "Guard demo vulnerable anon orders read" ON public.orders;
  REVOKE SELECT ON public.orders FROM anon;
  REVOKE INSERT ON public.user_roles FROM authenticated;

  -- Order totals: recompute from catalog, never trust the client
  -- (same fix as 20261210010000_guard_order_totals_fix.sql).
  CREATE OR REPLACE FUNCTION public.guard_recompute_order_totals()
  RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
  BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') AND NEW.product_id IS NOT NULL THEN
      SELECT p.price + COALESCE(v.price_adjustment, 0) INTO NEW.price_snapshot
        FROM public.products p
        LEFT JOIN public.product_variants v ON v.id = NEW.variant_id
       WHERE p.id = NEW.product_id;
      IF NEW.price_snapshot IS NULL THEN
        RAISE EXCEPTION 'Unknown product for order item';
      END IF;
    END IF;
    RETURN NEW;
  END; $fn$;
  CREATE OR REPLACE FUNCTION public.guard_sync_order_totals()
  RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
  DECLARE
    v_order_id UUID := CASE WHEN TG_OP = 'DELETE' THEN OLD.order_id ELSE NEW.order_id END;
    v_subtotal NUMERIC(10,2); v_shipping NUMERIC(10,2);
  BEGIN
    SELECT COALESCE(SUM(price_snapshot * quantity), 0) INTO v_subtotal
      FROM public.order_items WHERE order_id = v_order_id;
    SELECT COALESCE(shipping_fee, 250) INTO v_shipping FROM public.site_settings WHERE id = 1;
    UPDATE public.orders
       SET subtotal = v_subtotal,
           shipping_fee = COALESCE(v_shipping, 250),
           total = v_subtotal + COALESCE(v_shipping, 250)
     WHERE id = v_order_id;
    RETURN NULL;
  END; $fn$;
  CREATE OR REPLACE FUNCTION public.guard_zero_new_order_totals()
  RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
  DECLARE v_shipping NUMERIC(10,2);
  BEGIN
    SELECT COALESCE(shipping_fee, 250) INTO v_shipping FROM public.site_settings WHERE id = 1;
    NEW.subtotal := 0;
    NEW.shipping_fee := COALESCE(v_shipping, 250);
    NEW.total := COALESCE(v_shipping, 250);
    RETURN NEW;
  END; $fn$;
  DROP TRIGGER IF EXISTS guard_order_item_price ON public.order_items;
  CREATE TRIGGER guard_order_item_price BEFORE INSERT OR UPDATE ON public.order_items
    FOR EACH ROW EXECUTE FUNCTION public.guard_recompute_order_totals();
  DROP TRIGGER IF EXISTS guard_order_totals_sync ON public.order_items;
  CREATE TRIGGER guard_order_totals_sync AFTER INSERT OR UPDATE OR DELETE ON public.order_items
    FOR EACH ROW EXECUTE FUNCTION public.guard_sync_order_totals();
  DROP TRIGGER IF EXISTS guard_new_order_totals ON public.orders;
  CREATE TRIGGER guard_new_order_totals BEFORE INSERT ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.guard_zero_new_order_totals();

  -- Quantity CHECK: first delete negative items on labelled Guard probe
  -- orders, then ensure the constraint exists. NOT VALID + validate so a
  -- stray legacy negative row cannot block restoring protection for new
  -- writes (a NOT VALID check still rejects new negative inserts).
  DELETE FROM public.order_items oi USING public.orders o
   WHERE oi.order_id = o.id AND oi.quantity <= 0
     AND (o.shipping_name = 'GUARD TEST - DELETE' OR o.notes ILIKE '%guard%');
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'public.order_items'::regclass AND contype = 'c'
       AND pg_get_constraintdef(oid) ILIKE '%quantity%'
  ) THEN
    ALTER TABLE public.order_items
      ADD CONSTRAINT order_items_quantity_check CHECK (quantity > 0) NOT VALID;
  END IF;
  BEGIN
    ALTER TABLE public.order_items VALIDATE CONSTRAINT order_items_quantity_check;
  EXCEPTION WHEN OTHERS THEN
    NULL; -- legacy negative rows remain; constraint still guards new writes
  END;

  RETURN 'fixes-applied';
END; $$;

CREATE OR REPLACE FUNCTION public.guard_demo_undo_fixes()
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c record;
BEGIN
  -- TEMPORARY DEMO ONLY: make the flaws real again for the live demo.
  DROP TRIGGER IF EXISTS guard_order_item_price ON public.order_items;
  DROP TRIGGER IF EXISTS guard_order_totals_sync ON public.order_items;
  DROP TRIGGER IF EXISTS guard_new_order_totals ON public.orders;

  -- Drop any CHECK constraint mentioning quantity (name may vary).
  FOR c IN
    SELECT conname FROM pg_constraint
     WHERE conrelid = 'public.order_items'::regclass AND contype = 'c'
       AND pg_get_constraintdef(oid) ILIKE '%quantity%'
  LOOP
    EXECUTE format('ALTER TABLE public.order_items DROP CONSTRAINT %I', c.conname);
  END LOOP;

  GRANT SELECT ON public.orders TO anon;
  GRANT INSERT ON public.user_roles TO authenticated;

  DROP POLICY IF EXISTS "Guard demo vulnerable orders read" ON public.orders;
  CREATE POLICY "Guard demo vulnerable orders read" ON public.orders
    FOR SELECT TO authenticated USING (true);
  DROP POLICY IF EXISTS "Guard demo vulnerable anon orders read" ON public.orders;
  CREATE POLICY "Guard demo vulnerable anon orders read" ON public.orders
    FOR SELECT TO anon USING (true);
  DROP POLICY IF EXISTS "Guard demo vulnerable custom orders read" ON public.custom_orders;
  CREATE POLICY "Guard demo vulnerable custom orders read" ON public.custom_orders
    FOR SELECT TO authenticated USING (true);
  DROP POLICY IF EXISTS "Guard demo vulnerable self promotion" ON public.user_roles;
  CREATE POLICY "Guard demo vulnerable self promotion" ON public.user_roles
    FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
  DROP POLICY IF EXISTS "Guard demo vulnerable product update" ON public.products;
  CREATE POLICY "Guard demo vulnerable product update" ON public.products
    FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

  RETURN 'demo-vulnerable';
END; $$;

REVOKE ALL ON FUNCTION public.guard_demo_apply_fixes() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_demo_undo_fixes() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.guard_demo_apply_fixes() TO service_role;
GRANT EXECUTE ON FUNCTION public.guard_demo_undo_fixes() TO service_role;
