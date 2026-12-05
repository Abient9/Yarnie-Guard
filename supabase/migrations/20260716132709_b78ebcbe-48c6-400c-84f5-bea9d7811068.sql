CREATE OR REPLACE FUNCTION public.notify_order_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  status_labels jsonb := jsonb_build_object(
    'pending', 'Pending',
    'confirmed', 'Confirmed',
    'in_progress', 'In progress',
    'shipped', 'Shipped',
    'delivered', 'Delivered',
    'cancelled', 'Cancelled'
  );
  status_titles jsonb := jsonb_build_object(
    'confirmed', 'Order confirmed',
    'in_progress', 'Order in progress',
    'shipped', 'Order shipped',
    'delivered', 'Order delivered',
    'cancelled', 'Order cancelled'
  );
  payment_labels jsonb := jsonb_build_object(
    'unpaid', 'Unpaid',
    'awaiting_confirmation', 'Awaiting confirmation',
    'paid', 'Paid',
    'refunded', 'Refunded'
  );
  payment_titles jsonb := jsonb_build_object(
    'paid', 'Payment received',
    'refunded', 'Payment refunded'
  );
  old_label text;
  new_label text;
BEGIN
  IF NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
     AND status_titles ? NEW.status THEN
    old_label := COALESCE(status_labels ->> OLD.status, OLD.status);
    new_label := COALESCE(status_labels ->> NEW.status, NEW.status);
    INSERT INTO public.notifications (user_id, order_id, type, title, body)
    VALUES (
      NEW.user_id,
      NEW.id,
      'order_status',
      (status_titles ->> NEW.status) || ' · ' || COALESCE(NEW.order_number, ''),
      'Your order status changed from ' || old_label || ' to ' || new_label || '.'
    );
  END IF;

  IF NEW.payment_status IS DISTINCT FROM OLD.payment_status
     AND payment_titles ? NEW.payment_status THEN
    old_label := COALESCE(payment_labels ->> OLD.payment_status, OLD.payment_status);
    new_label := COALESCE(payment_labels ->> NEW.payment_status, NEW.payment_status);
    INSERT INTO public.notifications (user_id, order_id, type, title, body)
    VALUES (
      NEW.user_id,
      NEW.id,
      'payment_status',
      (payment_titles ->> NEW.payment_status) || ' · ' || COALESCE(NEW.order_number, ''),
      'Payment status updated from ' || old_label || ' to ' || new_label || '.'
    );
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.notify_order_status_change() FROM PUBLIC, anon, authenticated;