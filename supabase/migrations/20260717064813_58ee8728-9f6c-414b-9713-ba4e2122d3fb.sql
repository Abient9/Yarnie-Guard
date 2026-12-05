CREATE OR REPLACE FUNCTION public.notify_custom_order_status_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  old_status_text text := OLD.status::text;
  new_status_text text := NEW.status::text;
  old_label text;
  new_label text;
  body_text text;
  title_text text;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  old_label := COALESCE(status_labels ->> old_status_text, old_status_text);
  new_label := COALESCE(status_labels ->> new_status_text, new_status_text);

  IF customer_titles ? new_status_text AND NEW.user_id IS NOT NULL THEN
    title_text := (customer_titles ->> new_status_text) || ' · ' || COALESCE(NEW.request_number, '');
    IF new_status_text = 'quoted' THEN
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

  IF admin_titles ? new_status_text THEN
    title_text := (admin_titles ->> new_status_text) || ' · ' || COALESCE(NEW.request_number, '');
    body_text := 'Customer ' || CASE WHEN new_status_text='approved' THEN 'approved' ELSE 'declined' END ||
      ' the quote for ' || COALESCE(NEW.request_number, 'a custom request') || '.' ||
      CASE WHEN new_status_text='rejected' AND NEW.customer_decision_notes IS NOT NULL AND NEW.customer_decision_notes <> ''
           THEN ' Reason: ' || NEW.customer_decision_notes
           ELSE '' END;
    INSERT INTO public.notifications (user_id, custom_order_id, type, title, body)
    SELECT ur.user_id, NEW.id, 'custom_order_status', title_text, body_text
    FROM public.user_roles ur
    WHERE ur.role = 'admin';
  END IF;

  RETURN NEW;
END;
$function$;