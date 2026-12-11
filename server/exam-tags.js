// FRA-248: exam relevance tags, through the content pipeline. The import
// (scripts/import-exam-tags.mjs) files each topic's tags as pending_review; a
// content:review key publishes or returns them, one topic at a time. Learners
// only ever see published tags (server/curriculum-contract.js).
import { randomUUID } from 'node:crypto';
import { EXAM_TAGS, examTagErrors } from '../shared/exam-tags.js';

export const EXAM_TAG_STATES = Object.freeze(['pending_review', 'published', 'revision_needed']);
const ACTIONS = Object.freeze(['publish', 'return']);
const NOTE_MAX = 2000;
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const sameTags = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Files validated entries (see validateExamTagFile) for review. A new topic or
 * a higher version goes to pending_review; published tags stay live until the
 * new version is reviewed. The same version is left alone, and a same-version
 * edit is a conflict: bump the version to resubmit.
 * @param {(sql: string, params?: Array<string|number|null>) => Promise<object[]>} query one transaction's query
 */
export async function importExamTags(query, entries) {
  const existing = new Map((await query('SELECT topic_id,version,exam_tags,rationale FROM curriculum_exam_tags')).map(row => [row.topic_id, row]));
  const conflicts = [];
  const counts = { added: 0, updated: 0, unchanged: 0 };
  for (const entry of entries) {
    const row = existing.get(entry.topic_id);
    if (row && entry.version < row.version) conflicts.push(`${entry.topic_id}: version ${entry.version} is older than the filed version ${row.version}`);
    else if (row && entry.version === row.version) {
      if (sameTags(row.exam_tags, entry.exam_tags) && row.rationale === entry.rationale) counts.unchanged += 1;
      else conflicts.push(`${entry.topic_id}: changed without a version bump (filed version ${row.version})`);
    }
  }
  if (conflicts.length) return { ...counts, conflicts };
  for (const entry of entries) {
    const row = existing.get(entry.topic_id);
    if (row && entry.version === row.version) continue;
    await query(`INSERT INTO curriculum_exam_tags (topic_id,version,exam_tags,rationale,review_status)
      VALUES ($1,$2,$3::jsonb,$4,'pending_review')
      ON CONFLICT (topic_id) DO UPDATE SET version=EXCLUDED.version,exam_tags=EXCLUDED.exam_tags,
        rationale=EXCLUDED.rationale,review_status='pending_review',updated_at=NOW()`,
    [entry.topic_id, entry.version, JSON.stringify(entry.exam_tags), entry.rationale]);
    if (row) counts.updated += 1; else counts.added += 1;
  }
  return { ...counts, conflicts };
}

/** The review queue, with the vocabulary so a reviewer can read each tag. */
export async function examTagReviewQueue(query, status) {
  if (status !== undefined && !EXAM_TAG_STATES.includes(status)) return { status: 400, body: { error: `status must be one of ${EXAM_TAG_STATES.join(', ')}.` } };
  const topics = await query(`SELECT t.topic_id,c.title,c.level_code AS level,t.version,t.review_status,t.exam_tags,t.rationale,
      t.published_exam_tags,t.published_version,t.updated_at
    FROM curriculum_exam_tags t JOIN concepts c ON c.slug=t.topic_id
    WHERE ($1::text IS NULL OR t.review_status=$1) ORDER BY t.topic_id`, [status ?? null]);
  return { status: 200, body: { vocabulary: EXAM_TAGS, topics } };
}

export function examTagReviewInputErrors(input) {
  const errors = [];
  if (!ACTIONS.includes(input?.action)) errors.push('action must be publish or return.');
  if (!Number.isInteger(input?.version) || input.version < 1) errors.push('version must be the version under review.');
  if (!nonempty(input?.reviewer)) errors.push('reviewer is required.');
  if (!nonempty(input?.note) || input.note.length > NOTE_MAX) errors.push(`note is required (up to ${NOTE_MAX} characters): why the tags fit, or what to change.`);
  return errors;
}

/**
 * Publish or return one topic's pending tags. 404: no tags filed for the
 * topic. 409: the version changed, or it isn't waiting for review.
 * @param {import('pg').Pool} pool
 */
export async function reviewExamTags(pool, topicId, input, keyId) {
  const inputErrors = examTagReviewInputErrors(input);
  if (inputErrors.length) return { status: 400, body: { error: inputErrors.join(' '), errors: inputErrors } };
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const row = (await client.query('SELECT * FROM curriculum_exam_tags WHERE topic_id=$1 FOR UPDATE', [topicId])).rows[0];
    let outcome = null;
    if (!row) outcome = { status: 404, body: { error: 'No exam tags filed for this topic.' } };
    else if (row.version !== input.version) outcome = { status: 409, body: { error: `Version ${row.version} is the one filed. Reload before reviewing.` } };
    else if (row.review_status !== 'pending_review') outcome = { status: 409, body: { error: `These tags are ${row.review_status.replace('_', ' ')}, not waiting for review.` } };
    else if (input.action === 'publish' && examTagErrors(row.exam_tags).length) outcome = { status: 422, body: { error: examTagErrors(row.exam_tags).join(' ') } };
    if (outcome) {
      await client.query('ROLLBACK');
      return outcome;
    }
    await client.query(`INSERT INTO curriculum_exam_tag_reviews (id,topic_id,version,action,exam_tags,reviewer,note,key_id)
      VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8)`,
    [randomUUID(), topicId, row.version, input.action, JSON.stringify(row.exam_tags), input.reviewer.trim(), input.note.trim(), keyId]);
    const updated = input.action === 'publish'
      ? await client.query(`UPDATE curriculum_exam_tags SET review_status='published',published_exam_tags=exam_tags,
          published_version=version,updated_at=NOW() WHERE topic_id=$1 RETURNING *`, [topicId])
      : await client.query(`UPDATE curriculum_exam_tags SET review_status='revision_needed',updated_at=NOW()
          WHERE topic_id=$1 RETURNING *`, [topicId]);
    await client.query('COMMIT');
    const next = updated.rows[0];
    return { status: 200, body: {
      topic_id: next.topic_id, version: next.version, review_status: next.review_status,
      exam_tags: next.exam_tags, published_exam_tags: next.published_exam_tags, published_version: next.published_version,
    } };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
