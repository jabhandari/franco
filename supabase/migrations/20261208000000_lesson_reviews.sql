-- FRA-247: per-step lesson scores and the lesson review schedule
-- (shared/review-schedule.js). Lesson reviews stay separate from SM-2 item
-- state (learner_item_state). Existing rows keep working: every new column
-- is nullable or defaulted.
ALTER TABLE public.learner_subtopic_progress
  -- Latest attempt, step id -> { correct, total }.
  ADD COLUMN IF NOT EXISTS step_scores JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- Best share correct across completed attempts (0-1).
  ADD COLUMN IF NOT EXISTS best_score REAL CHECK (best_score BETWEEN 0 AND 1),
  -- Completed attempts, reviews included.
  ADD COLUMN IF NOT EXISTS attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ,
  -- Reviews done; next_review_at is NULL before the first completion and
  -- after the last review.
  ADD COLUMN IF NOT EXISTS review_step SMALLINT NOT NULL DEFAULT 0 CHECK (review_step >= 0),
  ADD COLUMN IF NOT EXISTS next_review_at TIMESTAMPTZ;

-- Completions recorded before this migration keep their date and start
-- their schedule at the next completion (no backlog of instant reviews).
UPDATE public.learner_subtopic_progress SET completed_at = updated_at
WHERE status = 'completed' AND completed_at IS NULL;

CREATE INDEX IF NOT EXISTS learner_subtopic_progress_due_idx
  ON public.learner_subtopic_progress (user_id, next_review_at)
  WHERE next_review_at IS NOT NULL;
