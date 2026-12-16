// FRA-343: one-time restore, run at boot after the snapshot migration.
//
// The December 2026 seed overwrote A1, A2 and B1 (pack_json, version, and
// review_status reset to 'generated') before published_pack_json existed, so
// those 45 topics went blank for learners. Every one of them was live at v3,
// and git history holds exactly one v3 pack per topic (the seed only writes a
// higher version), so snapshots/published-v3-lessons.json is the content that was
// published. This fills the snapshot for those topics only, only where it is
// still empty and the row has moved past v3. Later runs change nothing.
import { readFile } from 'node:fs/promises';

// Never blocks boot: a failure is logged and the API starts anyway.
export async function restorePublishedLessons(pool, packs = null) {
  try {
    return await restore(pool, packs);
  } catch (error) {
    console.error(`FRA-343: published snapshot restore skipped: ${error instanceof Error ? error.message : error}`);
    return { restored: [], error: true };
  }
}

async function restore(pool, packs) {
  const snapshot = packs ?? JSON.parse(await readFile(new URL('./snapshots/published-v3-lessons.json', import.meta.url), 'utf8'));
  const ids = Object.keys(snapshot);
  if (!ids.length) return { restored: [] };
  const { rows } = await pool.query(`SELECT topic_id FROM curriculum_lessons
    WHERE topic_id = ANY($1::text[]) AND published_pack_json IS NULL AND version > 3`, [ids]);
  const restored = [];
  for (const { topic_id: topicId } of rows) {
    const pack = snapshot[topicId];
    if (pack?.topic_id !== topicId || pack.version !== 3) continue;
    const result = await pool.query(`UPDATE curriculum_lessons SET published_pack_json=$2, published_version=3
      WHERE topic_id=$1 AND published_pack_json IS NULL`, [topicId, JSON.stringify(pack)]);
    if (result.rowCount) restored.push(topicId);
  }
  if (restored.length) console.log(`FRA-343: restored the published v3 snapshot for ${restored.length} topic(s): ${restored.join(', ')}`);
  return { restored };
}
