-- FRA-246: why someone is learning and how much time they have. Onboarding,
-- Today, Exam prep and Profile read these. Every column is nullable, so
-- existing profiles keep working. The API owns access (no RLS change).
--
-- learning_goal: exam | everyday. goal_detail names the exam or the reason
-- and must fit the goal. Exam timing and target only exist for the exam goal.
-- target_score is an NCLC level (1-12) for TCF/TEF Canada, or a CEFR index
-- (1 = A1 ... 6 = C2) for DELF/DALF. server/learner-goals.js mirrors these
-- rules with readable errors; the CHECKs are the backstop.
ALTER TABLE learner_profiles
  ADD COLUMN IF NOT EXISTS goal_detail TEXT
    CHECK (goal_detail IN ('tcf_canada', 'tef_canada', 'delf_dalf', 'travel', 'move', 'fun')),
  ADD COLUMN IF NOT EXISTS exam_window TEXT
    CHECK (exam_window IN ('lt_1m', '1_3m', '3_6m', 'none')),
  ADD COLUMN IF NOT EXISTS exam_date DATE,
  ADD COLUMN IF NOT EXISTS target_score SMALLINT
    CHECK (target_score BETWEEN 1 AND 12),
  ADD COLUMN IF NOT EXISTS daily_minutes SMALLINT
    CHECK (daily_minutes IN (5, 10, 20, 30)),
  ADD COLUMN IF NOT EXISTS onboarding_completed_at TIMESTAMPTZ;

-- learning_goal predates this migration, and the cross-column rules need the
-- new columns, so these are added once by name. COALESCE keeps a NULL from
-- passing a rule it should fail (a CHECK that evaluates to NULL passes).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'learner_profiles_learning_goal_check') THEN
    ALTER TABLE learner_profiles ADD CONSTRAINT learner_profiles_learning_goal_check
      CHECK (learning_goal IN ('exam', 'everyday'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'learner_profiles_goal_detail_fits_goal') THEN
    ALTER TABLE learner_profiles ADD CONSTRAINT learner_profiles_goal_detail_fits_goal CHECK (
      goal_detail IS NULL
      OR (COALESCE(learning_goal, '') = 'exam' AND goal_detail IN ('tcf_canada', 'tef_canada', 'delf_dalf'))
      OR (COALESCE(learning_goal, '') = 'everyday' AND goal_detail IN ('travel', 'move', 'fun'))
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'learner_profiles_exam_fields_need_exam') THEN
    ALTER TABLE learner_profiles ADD CONSTRAINT learner_profiles_exam_fields_need_exam CHECK (
      (exam_window IS NULL AND exam_date IS NULL AND target_score IS NULL)
      OR COALESCE(learning_goal, '') = 'exam'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'learner_profiles_target_score_scale') THEN
    ALTER TABLE learner_profiles ADD CONSTRAINT learner_profiles_target_score_scale CHECK (
      target_score IS NULL
      OR (COALESCE(goal_detail, '') IN ('tcf_canada', 'tef_canada') AND target_score BETWEEN 1 AND 12)
      OR (COALESCE(goal_detail, '') = 'delf_dalf' AND target_score BETWEEN 1 AND 6)
    );
  END IF;
END $$;
