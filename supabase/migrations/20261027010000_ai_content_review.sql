CREATE TABLE IF NOT EXISTS public.content_ai_reviews (
  id TEXT PRIMARY KEY,
  target_kind TEXT NOT NULL CHECK (target_kind IN ('content','lesson','exam','drill')),
  target_id TEXT NOT NULL,
  version TEXT NOT NULL,
  stage SMALLINT NOT NULL CHECK (stage IN (1,2)),
  verdict TEXT NOT NULL CHECK (verdict IN ('approve','reject')),
  model TEXT NOT NULL,
  findings JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(target_kind,target_id,version,stage)
);
CREATE INDEX IF NOT EXISTS content_ai_reviews_target_idx ON public.content_ai_reviews(target_kind,target_id,version);
ALTER TABLE public.content_ai_reviews ENABLE ROW LEVEL SECURITY;
CREATE TABLE IF NOT EXISTS public.content_ai_review_errors (
  target_kind TEXT NOT NULL,
  target_id TEXT NOT NULL,
  version TEXT NOT NULL,
  stage SMALLINT NOT NULL CHECK(stage IN (1,2)),
  attempts INTEGER NOT NULL DEFAULT 0,
  retry_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(target_kind,target_id,version,stage)
);
ALTER TABLE public.content_ai_review_errors ENABLE ROW LEVEL SECURITY;
CREATE TABLE IF NOT EXISTS public.content_ai_review_chunks (
  target_kind TEXT NOT NULL,
  target_id TEXT NOT NULL,
  version TEXT NOT NULL,
  stage SMALLINT NOT NULL CHECK(stage IN (1,2)),
  chunk_index INTEGER NOT NULL,
  verdict TEXT NOT NULL CHECK(verdict IN ('approve','reject')),
  model TEXT NOT NULL,
  findings JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(target_kind,target_id,version,stage,chunk_index)
);
ALTER TABLE public.content_ai_review_chunks ENABLE ROW LEVEL SECURITY;
CREATE TABLE IF NOT EXISTS public.content_final_reviews (
  id TEXT PRIMARY KEY,
  target_kind TEXT NOT NULL CHECK (target_kind IN ('content','lesson','exam','drill')),
  target_id TEXT NOT NULL,
  version TEXT NOT NULL,
  reviewer TEXT NOT NULL,
  note TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS content_final_reviews_target_idx ON public.content_final_reviews(target_kind,target_id,version);
ALTER TABLE public.content_final_reviews ENABLE ROW LEVEL SECURITY;

CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE TABLE IF NOT EXISTS public.question_search_index (
  kind TEXT NOT NULL CHECK (kind IN ('content','learn','exam','drill')),
  question_id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  level TEXT,
  status TEXT NOT NULL,
  prompt TEXT NOT NULL,
  context TEXT NOT NULL DEFAULT '',
  answer TEXT NOT NULL DEFAULT '',
  choices JSONB NOT NULL DEFAULT '[]'::jsonb,
  normalized_task TEXT NOT NULL,
  exact_hash TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(kind,question_id)
);
CREATE INDEX IF NOT EXISTS question_search_exact_idx ON public.question_search_index(exact_hash);
ALTER TABLE public.question_search_index ADD COLUMN IF NOT EXISTS choices JSONB NOT NULL DEFAULT '[]'::jsonb;
CREATE INDEX IF NOT EXISTS question_search_trgm_idx ON public.question_search_index USING GIN(normalized_task gin_trgm_ops);
ALTER TABLE public.question_search_index ENABLE ROW LEVEL SECURITY;
CREATE TABLE IF NOT EXISTS public.question_index_state (
  id SMALLINT PRIMARY KEY CHECK(id=1), completed_at TIMESTAMPTZ NOT NULL,
  question_count INTEGER NOT NULL
);
ALTER TABLE public.question_index_state ENABLE ROW LEVEL SECURITY;

-- Preserve the existing published legacy inventory, while requiring new
-- imported exam questions and drills to pass the same gate as content_items.
ALTER TABLE public.content_items ADD COLUMN IF NOT EXISTS review_cycle INTEGER NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS public.content_reports (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES public.content_items(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.content_reports ADD COLUMN IF NOT EXISTS review_cycle INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.content_reports DROP CONSTRAINT IF EXISTS content_reports_item_id_user_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS content_reports_cycle_user_idx ON public.content_reports(item_id,review_cycle,user_id);
ALTER TABLE public.content_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_questions ADD COLUMN IF NOT EXISTS review_status TEXT NOT NULL DEFAULT 'published';
ALTER TABLE public.exam_questions ALTER COLUMN review_status SET DEFAULT 'pending_review';
ALTER TABLE public.exercise_items ADD COLUMN IF NOT EXISTS review_status TEXT NOT NULL DEFAULT 'published';
ALTER TABLE public.exercise_items ALTER COLUMN review_status SET DEFAULT 'pending_review';
CREATE INDEX IF NOT EXISTS exam_questions_review_status_idx ON public.exam_questions(review_status);
CREATE INDEX IF NOT EXISTS exercise_items_review_status_idx ON public.exercise_items(review_status);
