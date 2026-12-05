CREATE OR REPLACE FUNCTION public.notify_order_status_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  old_status text := OLD.status::text;
  new_status text := NEW.status::text;
  old_pay text := OLD.payment_status::text;
  new_pay text := NEW.payment_status::text;
  old_label text;
  new_label text;
BEGIN
  IF NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF new_status IS DISTINCT FROM old_status
     AND status_titles ? new_status THEN
    old_label := COALESCE(status_labels ->> old_status, old_status);
    new_label := COALESCE(status_labels ->> new_status, new_status);
    INSERT INTO public.notifications (user_id, order_id, type, title, body)
    VALUES (
      NEW.user_id,
      NEW.id,
      'order_status',
      (status_titles ->> new_status) || ' · ' || COALESCE(NEW.order_number, ''),
      'Your order status changed from ' || old_label || ' to ' || new_label || '.'
    );
  END IF;

  IF new_pay IS DISTINCT FROM old_pay
     AND payment_titles ? new_pay THEN
    old_label := COALESCE(payment_labels ->> old_pay, old_pay);
    new_label := COALESCE(payment_labels ->> new_pay, new_pay);
    INSERT INTO public.notifications (user_id, order_id, type, title, body)
    VALUES (
      NEW.user_id,
      NEW.id,
      'payment_status',
      (payment_titles ->> new_pay) || ' · ' || COALESCE(NEW.order_number, ''),
      'Payment status updated from ' || old_label || ' to ' || new_label || '.'
    );
  END IF;

  RETURN NEW;
END;
$function$;