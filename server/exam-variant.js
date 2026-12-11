// An accent/context choice, independent of exam identity or score mapping.
export const EXAM_VARIANTS = ['france', 'quebec', 'mixed'];

export function validExamVariant(value) {
  return EXAM_VARIANTS.includes(value);
}

// Run selection before LIMIT: never relabel or mutate a France passage.
// Metadata is opt-in; unclassified content must not masquerade as regional.
export function examRegionWhere({ listeningPlayback = false } = {}) {
  // Default keeps main's exact predicate (pinned by test-exam-variant); the
  // playback form widens the listening branch for the exam engine only.
  const listeningClause = listeningPlayback
    ? "i.item_type IN ('listening', 'listen_repeat', 'multiple_choice')"
    : "i.item_type = 'listen_repeat'";
  return `r.metadata_json->>'practice_stage' = 'exam'
    AND r.metadata_json->>'context_region' = ?
    AND ((i.item_type NOT IN ('listening', 'listen_repeat') AND COALESCE(r.metadata_json->>'skill', '') <> 'listening') OR (
      ${listeningClause}
      AND r.metadata_json->>'listening_accent' = ?
      AND EXISTS (SELECT 1 FROM media_assets audio WHERE audio.item_id = i.id AND audio.kind = 'audio')
    ))`;
}

export async function loadExamVariant(variant, loadRegion, limit = 6) {
  if (!validExamVariant(variant)) throw new RangeError('Invalid exam variant');
  if (variant !== 'mixed') return loadRegion(variant, limit);
  const [france, quebec] = await Promise.all([loadRegion('france', limit), loadRegion('quebec', limit)]);
  const items = [];
  for (let index = 0; index < Math.max(france.items.length, quebec.items.length); index++) {
    if (france.items[index]) items.push(france.items[index]);
    if (quebec.items[index]) items.push(quebec.items[index]);
  }
  return { items: items.slice(0, limit), mediaByItem: { ...france.mediaByItem, ...quebec.mediaByItem } };
}
