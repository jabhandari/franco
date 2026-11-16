-- Explicit human actions remain private under content_final_reviews' existing RLS.
ALTER TABLE public.content_final_reviews
  ADD COLUMN IF NOT EXISTS action TEXT NOT NULL DEFAULT 'publish',
  ADD COLUMN IF NOT EXISTS overridden_reviews JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS override_note TEXT;

-- Older returns used a recognizable note but had no explicit action column.
UPDATE public.content_final_reviews SET action='return'
WHERE action='publish' AND note LIKE 'Returned for revision: %';
