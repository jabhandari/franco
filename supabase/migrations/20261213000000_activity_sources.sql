-- FRA-292: record which kinds of activity lit each streak day
-- (practice, race, lesson, story, game, mock_exam, placement, conversation).
ALTER TABLE public.learner_activity_days ADD COLUMN IF NOT EXISTS sources TEXT[] NOT NULL DEFAULT '{}';
