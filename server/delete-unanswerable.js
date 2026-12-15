// FRA-301: delete, once, the published UD-GSD items a learner can't answer.
// A one-time import in September published them with no contract or review:
// reading items with no question, word banks that can't build the answer, and
// free-text rows the FRA-126 cleanup left without a revision. The serve guard
// already hides them; this removes them from the database.
//
// Every row that points at them goes too, using the table set of the review
// studio's delete (deleteContentReview), plus what that delete refuses to
// touch: learner attempts on these items (all failed attempts at questions
// nobody could answer), review schedules and puzzle-run history; a race that
// pinned one ends as expired. Speech transcriptions keep their row and lose
// the item link, as the foreign key does. Child rows are deleted explicitly, so it also works where the schema
// of record defines the foreign keys without cascades.
//
// It runs once (schema_migrations): from then on the import contract and the
// publish guard keep unanswerable items out.
import { answerableSql } from './item-integrity.js';

export const DELETE_VERSION = 'fra-301-delete-unanswerable';
export const DELETE_SOURCE = 'ud-fr-gsd';

const ids = 'SELECT id FROM fra301_gone';

export function deleteUnanswerableSql() {
  // The advisory lock makes a second process that boots at the same time wait,
  // then find the version recorded and skip, instead of failing its boot.
  // FOR UPDATE holds the items, so no learner attempt can reference one
  // between its delete below and the item's own.
  return `DO $fra301$ DECLARE deleted integer; attempts integer; BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('${DELETE_VERSION}'));
  IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE version='${DELETE_VERSION}') THEN
    CREATE TEMP TABLE fra301_gone (id TEXT PRIMARY KEY) ON COMMIT DROP;
    INSERT INTO fra301_gone(id)
      SELECT i.id FROM content_items i
      LEFT JOIN content_revisions r ON r.item_id = i.id AND r.revision = i.current_revision
      WHERE i.status = 'published' AND i.source_id = '${DELETE_SOURCE}'
        AND (r.item_id IS NULL OR NOT ${answerableSql()})
      FOR UPDATE OF i;
    GET DIAGNOSTICS deleted = ROW_COUNT;
    DELETE FROM learning_attempts WHERE item_id IN (${ids});
    GET DIAGNOSTICS attempts = ROW_COUNT;
    DELETE FROM content_ai_review_errors WHERE target_kind = 'content' AND target_id IN (${ids});
    DELETE FROM content_ai_review_chunks WHERE target_kind = 'content' AND target_id IN (${ids});
    DELETE FROM content_ai_reviews WHERE target_kind = 'content' AND target_id IN (${ids});
    DELETE FROM content_ai_review_claims WHERE target_kind = 'content' AND target_id IN (${ids});
    DELETE FROM content_fix_proposals WHERE target_kind = 'content' AND target_id IN (${ids});
    DELETE FROM content_final_reviews WHERE target_kind = 'content' AND target_id IN (${ids});
    DELETE FROM question_search_index WHERE question_id IN (${ids});
    DELETE FROM question_search_index WHERE owner_id IN (${ids});
    DELETE FROM content_revisions WHERE item_id IN (${ids});
    DELETE FROM content_concepts WHERE item_id IN (${ids});
    DELETE FROM content_tags WHERE item_id IN (${ids});
    DELETE FROM media_assets WHERE item_id IN (${ids});
    DELETE FROM content_duplicates WHERE item_id IN (${ids}) OR candidate_item_id IN (${ids});
    DELETE FROM content_reviews WHERE item_id IN (${ids});
    DELETE FROM content_reports WHERE item_id IN (${ids});
    DELETE FROM learner_item_state WHERE item_id IN (${ids});
    UPDATE speech_transcriptions SET item_id = NULL WHERE item_id IN (${ids});
    UPDATE puzzle_runs SET current_item_id = NULL WHERE current_item_id IN (${ids});
    UPDATE puzzle_runs SET seen_item_ids = ARRAY(
        SELECT seen.id FROM unnest(seen_item_ids) WITH ORDINALITY AS seen(id, position)
        WHERE seen.id NOT IN (${ids}) ORDER BY seen.position)
      WHERE seen_item_ids && ARRAY(${ids});
    -- A race pins its questions at start; one that pins a deleted item could
    -- not go on, so it ends the way an expired room does.
    UPDATE race_rooms SET status = 'expired', question_ids = '[]'::jsonb
      WHERE EXISTS (SELECT 1 FROM jsonb_array_elements(question_ids) AS pinned(ref)
        WHERE pinned.ref->>'kind' = 'content_item' AND pinned.ref->>'id' IN (${ids}));
    DELETE FROM content_items WHERE id IN (${ids});
    INSERT INTO schema_migrations(version) VALUES('${DELETE_VERSION}');
    RAISE NOTICE 'FRA-301 deleted % unanswerable items and % learner attempts on them', deleted, attempts;
  END IF;
END $fra301$;`;
}

// Runs the migration on one connection so its notice reaches the boot log.
export async function deleteUnanswerable(pool) {
  const client = await pool.connect();
  const log = (notice) => { if (notice.message?.startsWith('FRA-301')) console.log(notice.message); };
  client.on('notice', log);
  try {
    await client.query(deleteUnanswerableSql());
  } finally {
    client.off('notice', log);
    client.release();
  }
}
