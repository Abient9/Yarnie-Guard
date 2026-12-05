-- Notifications table + trigger for order status/payment changes
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  order_id uuid REFERENCES public.orders(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  body text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_user_created ON public.notifications(user_id, created_at DESC);
CREATE INDEX idx_notifications_user_unread ON public.notifications(user_id) WHERE read_at IS NULL;

GRANT SELECT, UPDATE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own notifications"
  ON public.notifications FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users mark own notifications read"
  ON public.notifications FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;

-- Trigger function
CREATE OR REPLACE FUNCTION public.notify_order_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  status_titles jsonb := jsonb_build_object(
    'confirmed', 'Order confirmed',
    'in_progress', 'Order in progress',
    'shipped', 'Order shipped',
    'delivered', 'Order delivered',
    'cancelled', 'Order cancelled'
  );
  status_bodies jsonb := jsonb_build_object(
    'confirmed', 'Aap ka order confirm ho gaya hai. Shukriya!',
    'in_progress', 'Aap ka order tayyar kiya ja raha hai.',
    'shipped', 'Aap ka order shipped ho gaya hai — jald aap tak pohanchega.',
    'delivered', 'Aap ka order deliver ho gaya hai. Enjoy!',
    'cancelled', 'Aap ka order cancel kar diya gaya hai.'
  );
  payment_titles jsonb := jsonb_build_object(
    'paid', 'Payment received',
    'refunded', 'Payment refunded'
  );
  payment_bodies jsonb := jsonb_build_object(
    'paid', 'Aap ki payment receive ho gayi hai.',
    'refunded', 'Aap ki payment refund kar di gayi hai.'
  );
BEGIN
  IF NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
     AND status_titles ? NEW.status THEN
    INSERT INTO public.notifications (user_id, order_id, type, title, body)
    VALUES (
      NEW.user_id,
      NEW.id,
      'order_status',
      (status_titles ->> NEW.status) || ' · ' || COALESCE(NEW.order_number, ''),
      status_bodies ->> NEW.status
    );
  END IF;

  IF NEW.payment_status IS DISTINCT FROM OLD.payment_status
     AND payment_titles ? NEW.payment_status THEN
    INSERT INTO public.notifications (user_id, order_id, type, title, body)
    VALUES (
      NEW.user_id,
      NEW.id,
      'payment_status',
      (payment_titles ->> NEW.payment_status) || ' · ' || COALESCE(NEW.order_number, ''),
      payment_bodies ->> NEW.payment_status
    );
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notify_order_status_change
AFTER UPDATE ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.notify_order_status_change();