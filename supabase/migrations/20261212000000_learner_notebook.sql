-- FRA-263: the language-tools notebook, synced across devices. One row per
-- saved phrase and direction; saving the same phrase again, in any letter
-- case, updates that row. Limits mirror POST /api/me/translate (server/translation.js).
CREATE TABLE IF NOT EXISTS public.learner_notebook_entries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  text TEXT NOT NULL CHECK (char_length(text) BETWEEN 1 AND 240),
  translation TEXT NOT NULL CHECK (char_length(translation) BETWEEN 1 AND 1200),
  source TEXT NOT NULL CHECK (source IN ('fr', 'en')),
  target TEXT NOT NULL CHECK (target IN ('fr', 'en') AND target <> source),
  saved_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS learner_notebook_entries_phrase_idx
  ON public.learner_notebook_entries (user_id, lower(text), source);
CREATE INDEX IF NOT EXISTS learner_notebook_entries_recent_idx
  ON public.learner_notebook_entries (user_id, saved_at DESC);

-- Franco uses opaque server sessions, not Supabase Auth JWTs. Only the trusted
-- backend connection reads or writes this table.
ALTER TABLE public.learner_notebook_entries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.learner_notebook_entries FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON public.learner_notebook_entries FROM anon;
  END IF;
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON public.learner_notebook_entries FROM authenticated;
  END IF;
END $$;
