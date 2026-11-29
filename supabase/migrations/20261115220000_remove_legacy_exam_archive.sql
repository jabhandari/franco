-- FRA-227: archived in docs/archive/FRA-227-legacy-exams.jsonl before removal.
-- Stop legacy writers before applying. Any drift requires a fresh committed
-- archive and updated fingerprints below; never bypass this check.
BEGIN;
DO $$
DECLARE questions_hash TEXT; attempts_hash TEXT;
BEGIN
  IF to_regclass('public.exam_questions') IS NOT NULL THEN
    LOCK TABLE public.exam_questions, public.learning_attempts IN ACCESS EXCLUSIVE MODE;
    SELECT md5(COALESCE(jsonb_agg(to_jsonb(q) ORDER BY id)::text, '[]'))
      INTO questions_hash FROM public.exam_questions q;
    SELECT md5(COALESCE(jsonb_agg(to_jsonb(a) ORDER BY id)::text, '[]'))
      INTO attempts_hash FROM public.learning_attempts a WHERE item_kind='exam_question';
    -- Empty databases need no archive. Existing data must match the export.
    IF NOT ((questions_hash=md5('[]') AND attempts_hash=md5('[]')) OR
      (questions_hash='9ee37fcf3e86a32b8336798899b82cbc' AND attempts_hash='56a4bb39fa3af31634ac138db76d27a8')) THEN
      RAISE EXCEPTION 'FRA-227 archive is stale or belongs to another database. Export questions and attempts before dropping.';
    END IF;
    DROP TABLE public.exam_questions;
  END IF;
END $$;

-- Retire derived search entries so duplicate reviews cannot find dead targets.
DELETE FROM public.question_search_index WHERE kind='exam';
DELETE FROM public.question_index_state;

-- Existing rooms using the retired pool cannot be resumed with content rules.
UPDATE public.race_rooms SET status='expired'
WHERE status IN ('lobby','live') AND config_json->>'source' IS DISTINCT FROM 'lesson_exercises';
-- Historical learning_attempts and review records are deliberately retained.
COMMIT;
