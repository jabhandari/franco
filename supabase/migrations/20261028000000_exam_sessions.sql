CREATE TABLE IF NOT EXISTS public.exam_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  state JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS exam_sessions_user_idx ON public.exam_sessions(user_id, created_at DESC);
ALTER TABLE public.exam_sessions ENABLE ROW LEVEL SECURITY;
-- Learner access is exclusively through the API's owner-scoped transaction.
CREATE TABLE IF NOT EXISTS public.exam_recordings (
  session_id TEXT NOT NULL REFERENCES public.exam_sessions(id) ON DELETE CASCADE,
  task_id TEXT NOT NULL,
  chunk_id TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  audio BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(session_id,task_id,chunk_id)
);
ALTER TABLE public.exam_recordings ENABLE ROW LEVEL SECURITY;
-- Capture order: a take's segments (recording_id) decode only together, in
-- sequence order; captured_at (client ms) orders takes. Upload order and
-- created_at don't: a retry after a dropped connection sends them late.
ALTER TABLE public.exam_recordings ADD COLUMN IF NOT EXISTS recording_id TEXT;
ALTER TABLE public.exam_recordings ADD COLUMN IF NOT EXISTS sequence INTEGER;
ALTER TABLE public.exam_recordings ADD COLUMN IF NOT EXISTS captured_at BIGINT;
