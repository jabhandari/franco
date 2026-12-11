-- Independent of FRA-188 deployment: no reference to its unmerged table.
CREATE TABLE IF NOT EXISTS public.exam_reports (
  session_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  report JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, session_id)
);
CREATE INDEX IF NOT EXISTS exam_reports_history_idx ON public.exam_reports(user_id, created_at DESC);
ALTER TABLE public.exam_reports ENABLE ROW LEVEL SECURITY;
-- Custom Bearer sessions: Node enforces ownership. No direct Data API access.
-- Guarded like the learner-progress migration: plain PostgreSQL has no
-- Supabase roles, and an unguarded REVOKE would abort server startup.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON public.exam_reports FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON public.exam_reports FROM authenticated; END IF;
END $$;
