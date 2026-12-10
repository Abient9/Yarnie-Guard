-- Yarnie Guard fix proposal: never trust client-supplied order totals.
-- Recompute order_items.price_snapshot from the catalog (product price +
-- variant adjustment) and orders.subtotal / shipping_fee / total from the
-- items and site_settings, inside the database, on every write.
-- Guard proposes this; an admin reviews and applies it. Guard never
-- applies database changes by itself.

CREATE OR REPLACE FUNCTION public.guard_recompute_order_totals()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Correct the snapshot price from the catalog, ignoring client values.
  IF TG_OP IN ('INSERT', 'UPDATE') AND NEW.product_id IS NOT NULL THEN
    SELECT p.price + COALESCE(v.price_adjustment, 0)
      INTO NEW.price_snapshot
      FROM public.products p
      LEFT JOIN public.product_variants v ON v.id = NEW.variant_id
     WHERE p.id = NEW.product_id;
    IF NEW.price_snapshot IS NULL THEN
      RAISE EXCEPTION 'Unknown product for order item';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_sync_order_totals()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order_id UUID := CASE WHEN TG_OP = 'DELETE' THEN OLD.order_id ELSE NEW.order_id END;
  v_subtotal NUMERIC(10,2);
  v_shipping NUMERIC(10,2);
BEGIN
  SELECT COALESCE(SUM(price_snapshot * quantity), 0)
    INTO v_subtotal
    FROM public.order_items
   WHERE order_id = v_order_id;
  SELECT COALESCE(shipping_fee, 250) INTO v_shipping
    FROM public.site_settings WHERE id = 1;
  UPDATE public.orders
     SET subtotal = v_subtotal,
         shipping_fee = COALESCE(v_shipping, 250),
         total = v_subtotal + COALESCE(v_shipping, 250)
   WHERE id = v_order_id;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS guard_order_item_price ON public.order_items;
CREATE TRIGGER guard_order_item_price
  BEFORE INSERT OR UPDATE ON public.order_items
  FOR EACH ROW EXECUTE FUNCTION public.guard_recompute_order_totals();

DROP TRIGGER IF EXISTS guard_order_totals_sync ON public.order_items;
CREATE TRIGGER guard_order_totals_sync
  AFTER INSERT OR UPDATE OR DELETE ON public.order_items
  FOR EACH ROW EXECUTE FUNCTION public.guard_sync_order_totals();

-- Orders with no items yet cannot carry a client-invented total either:
-- totals start at the shipping fee and are recomputed as items land.
CREATE OR REPLACE FUNCTION public.guard_zero_new_order_totals()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_shipping NUMERIC(10,2);
BEGIN
  SELECT COALESCE(shipping_fee, 250) INTO v_shipping
    FROM public.site_settings WHERE id = 1;
  NEW.subtotal := 0;
  NEW.shipping_fee := COALESCE(v_shipping, 250);
  NEW.total := COALESCE(v_shipping, 250);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_new_order_totals ON public.orders;
CREATE TRIGGER guard_new_order_totals
  BEFORE INSERT ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.guard_zero_new_order_totals();
