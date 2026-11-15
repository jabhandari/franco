CREATE TABLE IF NOT EXISTS public.content_ai_review_claims (
  target_kind TEXT NOT NULL CHECK(target_kind IN ('content','lesson','exam','drill')),
  target_id TEXT NOT NULL,
  version TEXT NOT NULL,
  stage SMALLINT NOT NULL CHECK(stage IN (1,2)),
  reviewer_key_id TEXT NOT NULL REFERENCES public.content_api_keys(id),
  reviewer_name TEXT NOT NULL,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY(target_kind,target_id,version,stage)
);
ALTER TABLE public.content_ai_review_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_batches ADD COLUMN IF NOT EXISTS creator TEXT DEFAULT 'human'
  CHECK(creator IN ('human','muse','codex'));
