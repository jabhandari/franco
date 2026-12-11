-- FRA-248: exam relevance tags per curriculum topic (which TCF / TEF / DELF
-- tasks it serves). Reviewed apart from the lesson packs, so tagging never
-- puts a published lesson back in review. `exam_tags` is the version waiting
-- for review; `published_exam_tags` is what learners see, and stays live
-- while a newer version waits.
CREATE TABLE IF NOT EXISTS public.curriculum_exam_tags (
  topic_id TEXT PRIMARY KEY REFERENCES public.concepts(slug) ON DELETE CASCADE,
  version INTEGER NOT NULL CHECK (version > 0),
  exam_tags JSONB NOT NULL CHECK (jsonb_typeof(exam_tags) = 'array'),
  rationale TEXT NOT NULL,
  review_status TEXT NOT NULL DEFAULT 'pending_review'
    CHECK (review_status IN ('pending_review','published','revision_needed')),
  published_exam_tags JSONB CHECK (published_exam_tags IS NULL OR jsonb_typeof(published_exam_tags) = 'array'),
  published_version INTEGER CHECK (published_version IS NULL OR published_version > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Every review action, with the tags it judged: the audit trail.
CREATE TABLE IF NOT EXISTS public.curriculum_exam_tag_reviews (
  id TEXT PRIMARY KEY,
  topic_id TEXT NOT NULL REFERENCES public.curriculum_exam_tags(topic_id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('publish','return')),
  exam_tags JSONB NOT NULL,
  reviewer TEXT NOT NULL,
  note TEXT NOT NULL,
  key_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS curriculum_exam_tag_reviews_topic_idx
  ON public.curriculum_exam_tag_reviews (topic_id, created_at);

-- Only the trusted API reads or writes these (content keys, not Supabase Auth).
ALTER TABLE public.curriculum_exam_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.curriculum_exam_tag_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.curriculum_exam_tags FROM PUBLIC;
REVOKE ALL ON public.curriculum_exam_tag_reviews FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON public.curriculum_exam_tags FROM anon;
    REVOKE ALL ON public.curriculum_exam_tag_reviews FROM anon;
  END IF;
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON public.curriculum_exam_tags FROM authenticated;
    REVOKE ALL ON public.curriculum_exam_tag_reviews FROM authenticated;
  END IF;
END $$;
