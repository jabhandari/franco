-- FRA-257: the level checkpoint (server/checkpoints.js). A learner answers
-- 2-3 questions per topic of a level; topics answered all right are marked
-- done on My path with source 'checkpoint'. Checkpoint completions schedule
-- no lesson reviews (next_review_at stays NULL) and never undo a completion.
ALTER TABLE public.learner_subtopic_progress
  -- Who marked the lesson: taking it ('lesson') or a checkpoint.
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'lesson'
    CHECK (source IN ('lesson', 'checkpoint'));

-- One row per checkpoint taken. topics and items are a snapshot of what was
-- asked, answer keys included, so grading never depends on later edits to
-- the lesson packs. The API never returns items as stored: choices go out
-- under opaque ids derived from choice_secret.
CREATE TABLE IF NOT EXISTS public.learner_checkpoints (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  level_code TEXT NOT NULL CHECK (level_code IN ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'finished', 'abandoned')),
  choice_secret TEXT NOT NULL,
  -- [{ topic_id, title, state, lessons: [subtopic_id] }] in path order.
  topics JSONB NOT NULL,
  -- [{ id, topic_id, subtopic_id, kind, question }] with the answer keys.
  items JSONB NOT NULL,
  -- item id -> { correct, accents_missed }: one graded answer per item.
  answers JSONB NOT NULL DEFAULT '{}'::jsonb,
  result JSONB,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS learner_checkpoints_user_idx
  ON public.learner_checkpoints (user_id, started_at DESC);
-- At most one checkpoint in progress per learner.
CREATE UNIQUE INDEX IF NOT EXISTS learner_checkpoints_active_idx
  ON public.learner_checkpoints (user_id) WHERE status = 'active';

-- Franco uses opaque sessions through the API, not Supabase Auth: direct
-- Data API access has no policy; the trusted server scopes every query.
ALTER TABLE public.learner_checkpoints ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.learner_checkpoints FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON public.learner_checkpoints FROM anon; END IF;
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON public.learner_checkpoints FROM authenticated; END IF;
END $$;
