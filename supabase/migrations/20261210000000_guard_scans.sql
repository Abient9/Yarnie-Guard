-- Yarnie Guard scan history.
--
-- Apply this when the shop's own Supabase backend is set up. Until then the
-- admin Guard Center keeps history in localStorage and scans run against
-- the sandbox shop. Guard scans are admin-only end to end: only admins can
-- read or write scan records.

CREATE TABLE public.guard_scans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_by UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  target TEXT NOT NULL DEFAULT 'sandbox' CHECK (target IN ('sandbox', 'live')),
  mode TEXT NOT NULL DEFAULT 'fixed' CHECK (mode IN ('vulnerable', 'fixed')),
  score INTEGER NOT NULL CHECK (score >= 0 AND score <= 100),
  passed_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  summary TEXT NOT NULL DEFAULT '',
  -- Full per-test results: title, severity, proof, explanation, fix.
  results JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- Gemini-suggested abuse hypotheses for this run, when available.
  hypotheses JSONB NOT NULL DEFAULT '[]'::jsonb,
  hypothesis_source TEXT NOT NULL DEFAULT 'built-in'
    CHECK (hypothesis_source IN ('gemini', 'built-in')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX guard_scans_created_at_idx ON public.guard_scans (created_at DESC);
CREATE INDEX guard_scans_run_by_idx ON public.guard_scans (run_by);

ALTER TABLE public.guard_scans ENABLE ROW LEVEL SECURITY;

-- Admins can read all scan history.
CREATE POLICY "Admins view guard scans"
  ON public.guard_scans
  FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Admins record scans they ran; nobody can forge another admin's scans.
CREATE POLICY "Admins insert own guard scans"
  ON public.guard_scans
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_role(auth.uid(), 'admin')
    AND run_by = auth.uid()
  );

-- Admins can clear history. No UPDATE policy: scan records are immutable.
CREATE POLICY "Admins delete guard scans"
  ON public.guard_scans
  FOR DELETE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
