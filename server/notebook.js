// FRA-263: the notebook (phrases saved from the language tools), synced
// across devices. GET lists a learner's entries, POST upserts one or more
// (a live save, or the one-time import of a browser's local notebook) and
// DELETE removes one. Rows are keyed by (user, lower(text), source), so
// saving a phrase again or importing twice never adds a duplicate. Limits
// mirror POST /api/me/translate (server/translation.js) and the CHECKs in
// supabase/migrations/20261212000000_learner_notebook.sql.
import { randomUUID } from 'node:crypto';

export const MAX_TEXT = 240;
export const MAX_TRANSLATION = 1200;
// The most entries one POST takes: room for a long local notebook in one import.
export const MAX_BATCH = 500;
const LANGUAGES = ['fr', 'en'];
const COLUMNS = 'id,text,translation,source,target,saved_at';

// One entry from a request body: { entry } or { error }. `saved_at` is kept
// only for imports (a live save is stamped by the database); a future time
// is clamped to `now` so an import cannot pin an entry to the top.
export function notebookEntry(input, now = new Date()) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { error: 'Each entry needs text, translation, source and target.' };
  const text = typeof input.text === 'string' ? input.text.trim() : '';
  const translation = typeof input.translation === 'string' ? input.translation.trim() : '';
  if (!text || text.length > MAX_TEXT) return { error: `Entry text must be 1 to ${MAX_TEXT} characters.` };
  if (!translation || translation.length > MAX_TRANSLATION) return { error: `Entry translation must be 1 to ${MAX_TRANSLATION} characters.` };
  if (!LANGUAGES.includes(input.source) || !LANGUAGES.includes(input.target) || input.source === input.target) {
    return { error: 'Entry source and target must be "fr" and "en", one of each.' };
  }
  let savedAt = null;
  if (input.saved_at !== undefined && input.saved_at !== null) {
    const date = typeof input.saved_at === 'string' ? new Date(input.saved_at) : null;
    if (!date || Number.isNaN(date.getTime())) return { error: 'Entry saved_at must be an ISO date-time.' };
    savedAt = (date > now ? now : date).toISOString();
  }
  return { entry: { text, translation, source: input.source, target: input.target, saved_at: savedAt } };
}

// A POST body: { entries: [...] }. Returns { entries } or { error }.
export function notebookBatch(body, now = new Date()) {
  const list = body && typeof body === 'object' && Array.isArray(body.entries) ? body.entries : null;
  if (!list || list.length === 0 || list.length > MAX_BATCH) return { error: `Send entries: a list of 1 to ${MAX_BATCH} notebook entries.` };
  const entries = [];
  for (const [index, raw] of list.entries()) {
    const result = notebookEntry(raw, now);
    if (result.error) return { error: list.length > 1 ? `Entry ${index + 1}: ${result.error}` : result.error };
    entries.push(result.entry);
  }
  return { entries };
}

export function listNotebook(query, userId) {
  return query(`SELECT ${COLUMNS} FROM learner_notebook_entries WHERE user_id=? ORDER BY saved_at DESC, id`, [userId]);
}

// Upserts each entry in order, inside the caller's transaction. A row only
// changes when the incoming entry is at least as recent as the stored one,
// so an old local copy never overwrites a newer save from another device.
// Returns the stored row for each entry.
export async function saveNotebook(query, userId, entries) {
  const saved = [];
  for (const entry of entries) {
    const rows = await query(
      `INSERT INTO learner_notebook_entries (id,user_id,text,translation,source,target,saved_at)
       VALUES (?,?,?,?,?,?,COALESCE(?::timestamptz, NOW()))
       ON CONFLICT (user_id, lower(text), source) DO UPDATE
         SET text=EXCLUDED.text, translation=EXCLUDED.translation, target=EXCLUDED.target, saved_at=EXCLUDED.saved_at
         WHERE EXCLUDED.saved_at >= learner_notebook_entries.saved_at
       RETURNING ${COLUMNS}`,
      [randomUUID(), userId, entry.text, entry.translation, entry.source, entry.target, entry.saved_at],
    );
    const row = rows[0] ?? (await query(
      `SELECT ${COLUMNS} FROM learner_notebook_entries WHERE user_id=? AND lower(text)=lower(?) AND source=?`,
      [userId, entry.text, entry.source],
    ))[0];
    if (row) saved.push(row);
  }
  return saved;
}

// Deletes one of the learner's own entries. False when there is no such
// entry for this learner: someone else's id reads the same as a missing one.
export async function deleteNotebookEntry(query, userId, id) {
  const rows = await query('DELETE FROM learner_notebook_entries WHERE id=? AND user_id=? RETURNING id', [id, userId]);
  return rows.length > 0;
}
