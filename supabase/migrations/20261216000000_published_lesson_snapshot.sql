-- FRA-343: learners see the last published version of a topic while a newer
-- version waits for review. A reseed overwrites pack_json and resets
-- review_status to 'generated'; published_pack_json keeps serving the
-- approved version until the new one is published. Same pattern as
-- curriculum_exam_tags.published_exam_tags.
ALTER TABLE public.curriculum_lessons ADD COLUMN IF NOT EXISTS published_pack_json JSONB;
ALTER TABLE public.curriculum_lessons ADD COLUMN IF NOT EXISTS published_version INTEGER
  CHECK (published_version IS NULL OR published_version > 0);
-- Backfill: a published row's snapshot is its current pack. Idempotent.
UPDATE public.curriculum_lessons SET published_pack_json=pack_json, published_version=version
  WHERE review_status='published' AND published_version IS DISTINCT FROM version;
