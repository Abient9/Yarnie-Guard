
-- 1. Add custom_order_id + widen type on notifications
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS custom_order_id uuid REFERENCES public.custom_orders(id) ON DELETE CASCADE;
ALTER TABLE public.custom_orders ADD COLUMN IF NOT EXISTS customer_decision_notes text;

-- 2. Trigger function for custom order status change notifications
CREATE OR REPLACE FUNCTION public.notify_custom_order_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  status_labels jsonb := jsonb_build_object(
    'pending', 'Pending',
    'quoted', 'Quoted',
    'approved', 'Approved',
    'rejected', 'Rejected',
    'in_progress', 'In progress',
    'completed', 'Completed',
    'cancelled', 'Cancelled'
  );
  customer_titles jsonb := jsonb_build_object(
    'quoted', 'Quote ready',
    'in_progress', 'Custom order in progress',
    'completed', 'Custom order completed',
    'cancelled', 'Custom order cancelled'
  );
  admin_titles jsonb := jsonb_build_object(
    'approved', 'Custom order approved',
    'rejected', 'Custom order rejected'
  );
  old_label text;
  new_label text;
  body_text text;
  title_text text;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  old_label := COALESCE(status_labels ->> OLD.status, OLD.status);
  new_label := COALESCE(status_labels ->> NEW.status, NEW.status);

  -- Notify customer
  IF customer_titles ? NEW.status AND NEW.user_id IS NOT NULL THEN
    title_text := (customer_titles ->> NEW.status) || ' · ' || COALESCE(NEW.request_number, '');
    IF NEW.status = 'quoted' THEN
      body_text := 'We have quoted ' ||
        CASE WHEN NEW.quoted_price IS NOT NULL
             THEN 'PKR ' || to_char(NEW.quoted_price, 'FM999,999,999') || ' '
             ELSE '' END ||
        'for your custom request. Open it to review and approve.';
    ELSE
      body_text := 'Your custom order status changed from ' || old_label || ' to ' || new_label || '.';
    END IF;
    INSERT INTO public.notifications (user_id, custom_order_id, type, title, body)
    VALUES (NEW.user_id, NEW.id, 'custom_order_status', title_text, body_text);
  END IF;

  -- Notify admins on approve/reject
  IF admin_titles ? NEW.status THEN
    title_text := (admin_titles ->> NEW.status) || ' · ' || COALESCE(NEW.request_number, '');
    body_text := 'Customer ' || CASE WHEN NEW.status='approved' THEN 'approved' ELSE 'declined' END ||
      ' the quote for ' || COALESCE(NEW.request_number, 'a custom request') || '.' ||
      CASE WHEN NEW.status='rejected' AND NEW.customer_decision_notes IS NOT NULL AND NEW.customer_decision_notes <> ''
           THEN ' Reason: ' || NEW.customer_decision_notes
           ELSE '' END;
    INSERT INTO public.notifications (user_id, custom_order_id, type, title, body)
    SELECT ur.user_id, NEW.id, 'custom_order_status', title_text, body_text
    FROM public.user_roles ur
    WHERE ur.role = 'admin';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_custom_order_status_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_notify_custom_order_status ON public.custom_orders;
CREATE TRIGGER trg_notify_custom_order_status
AFTER UPDATE ON public.custom_orders
FOR EACH ROW EXECUTE FUNCTION public.notify_custom_order_status_change();
