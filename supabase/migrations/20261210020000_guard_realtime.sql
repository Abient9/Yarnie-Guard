-- Yarnie Guard realtime + deploy webhook.
--
-- What this adds:
--   1. guard_scans.trigger_source / change_summary — why each scan ran
--      (manual button, realtime database change, or deploy webhook) and
--      what changed, so history reads like a story instead of a pile of
--      scores.
--   2. guard_events — one row per external "please re-scan" signal. The
--      /api/guard/rescan webhook inserts here with the service role; the
--      admin Guard Center listens over Supabase Realtime and runs the
--      real (admin-only) scan when an event lands.
--   3. Realtime publication for the shop tables Guard watches plus the
--      Guard tables themselves, so product/price/role/order changes
--      trigger an automatic re-scan in the Guard Center.
--
-- Idempotent: safe to run more than once. Apply after
-- 20261210000000_guard_scans.sql.

-- ---------------------------------------------------------------------------
-- 1. Scan trigger metadata
-- ---------------------------------------------------------------------------

ALTER TABLE public.guard_scans
  ADD COLUMN IF NOT EXISTS trigger_source TEXT NOT NULL DEFAULT 'manual';

ALTER TABLE public.guard_scans
  ADD COLUMN IF NOT EXISTS change_summary TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'guard_scans_trigger_source_check'
      AND conrelid = 'public.guard_scans'::regclass
  ) THEN
    ALTER TABLE public.guard_scans
      ADD CONSTRAINT guard_scans_trigger_source_check
      CHECK (trigger_source IN ('manual', 'realtime', 'manual-demo', 'webhook'));
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 2. Guard events (deploy webhook inbox)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.guard_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source TEXT NOT NULL DEFAULT 'webhook'
    CHECK (source IN ('webhook', 'manual', 'realtime')),
  summary TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS guard_events_created_at_idx
  ON public.guard_events (created_at DESC);

ALTER TABLE public.guard_events ENABLE ROW LEVEL SECURITY;

-- The webhook writes with the service role (bypasses RLS, but needs the
-- grant). Signed-in users get table access only through the admin
-- policies below; normal customers can neither read nor write events.
GRANT ALL ON public.guard_events TO service_role;
GRANT SELECT, DELETE ON public.guard_events TO authenticated;

DROP POLICY IF EXISTS "Admins view guard events" ON public.guard_events;
CREATE POLICY "Admins view guard events"
  ON public.guard_events
  FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins delete guard events" ON public.guard_events;
CREATE POLICY "Admins delete guard events"
  ON public.guard_events
  FOR DELETE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- No INSERT/UPDATE policy for authenticated: events are written by the
-- service role only (the deploy webhook), never by a browser session.

-- ---------------------------------------------------------------------------
-- 3. Realtime publication (idempotent)
--
-- The Guard Center subscribes to postgres_changes on these tables. A
-- change to products/categories/site_settings/user_roles/orders/
-- custom_orders means the shop's attack surface just moved, so Guard
-- re-scans; guard_events carries deploy-webhook signals; guard_scans
-- lets other admin tabs see fresh history.
-- ---------------------------------------------------------------------------

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'products',
    'categories',
    'site_settings',
    'user_roles',
    'orders',
    'custom_orders',
    'guard_events',
    'guard_scans'
  ]
  LOOP
    IF to_regclass('public.' || t) IS NOT NULL
       AND NOT EXISTS (
         SELECT 1 FROM pg_publication_tables
         WHERE pubname = 'supabase_realtime'
           AND schemaname = 'public'
           AND tablename = t
       ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;
