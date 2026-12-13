// One content item as the learner's exercise renderers take it: the session
// plan, the published item list and the mistake review (FRA-51) all shape
// rows with this, so an item renders the same wherever it comes from.
export function shapeContentItem(row, queueKind, mediaByItem) {
  const ev = row.evaluation_json || {};
  const resp = row.response_json || {};
  const entry = {
    external_id: row.external_id, queue_kind: queueKind, item_kind: 'content_item', id: row.id,
    level: row.cefr_level, type: row.item_type,
    tags: row.tags || [],
    title: row.title, prompt: row.prompt, instructions: row.instructions, context: row.context,
    media: mediaByItem[row.id] || [],
    evaluation_mode: ev.mode || null,
  };
  // Reading items render with the multiple-choice card too (FRA-301).
  if (['multiple_choice', 'reading', 'listening'].includes(row.item_type) && Array.isArray(resp.choices)) entry.choices = resp.choices;
  if (row.item_type === 'word_order' && Array.isArray(resp.tokens)) entry.tokens = resp.tokens;
  if (ev.rubric) entry.rubric = ev.rubric;
  if (ev.expected_points) entry.expected_points = ev.expected_points;
  if (ev.follow_up_questions) entry.follow_up_questions = ev.follow_up_questions;
  if (resp.expected !== undefined) entry.expected = resp.expected;
  else if (ev.expected !== undefined) entry.expected = ev.expected;
  else if (typeof resp.answer === 'string') entry.expected = resp.answer;
  else if (typeof ev.answer === 'string') entry.expected = ev.answer;
  if (row.item_type === 'free_text' && typeof resp.example === 'string') entry.example = resp.example;
  return entry;
}

// Media for a page of items, keyed by item id.
export async function mediaByItemId(query, ids) {
  const byItem = {};
  if (!ids.length) return byItem;
  const media = await query('SELECT item_id, kind, url, duration_seconds, transcript FROM media_assets WHERE item_id = ANY($1)', [ids]);
  for (const m of media) (byItem[m.item_id] = byItem[m.item_id] || []).push({ kind: m.kind, url: m.url, duration_seconds: m.duration_seconds, transcript: m.transcript });
  return byItem;
}
