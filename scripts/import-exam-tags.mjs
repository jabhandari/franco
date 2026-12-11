// FRA-248: files content/curriculum/exam-tags.json for review. Validates the
// whole file against the 90 curriculum topics first, then files new topics and
// higher versions as pending_review in one transaction. Never publishes:
// publish through POST /api/content/v1/curriculum/exam-tags/:topic_id/review.
import { readFile } from 'node:fs/promises';
import { migrate, pool, transaction } from '../server/database.js';
import { validateExamTagFile } from '../server/curriculum-contract.js';
import { importExamTags } from '../server/exam-tags.js';

const read = async path => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
const topics = await read('../content/curriculum/topics.json');
const entries = await read('../content/curriculum/exam-tags.json');
const check = validateExamTagFile(entries, topics);
if (!check.valid) {
  console.error(`exam-tags.json is invalid:\n- ${check.errors.join('\n- ')}`);
  process.exit(1);
}
try {
  await migrate();
  const result = await transaction(async query => {
    const known = new Set((await query("SELECT slug FROM concepts WHERE slug = ANY($1::text[])", [entries.map(entry => entry.topic_id)])).map(row => row.slug));
    const missing = entries.filter(entry => !known.has(entry.topic_id)).map(entry => entry.topic_id);
    if (missing.length) throw new Error(`Run npm run seed:concepts first; these topics are missing: ${missing.join(', ')}`);
    const filed = await importExamTags(query, entries);
    if (filed.conflicts.length) throw new Error(`Nothing filed:\n- ${filed.conflicts.join('\n- ')}`);
    return filed;
  });
  console.log(`Exam tags filed for review: ${result.added} new, ${result.updated} new versions, ${result.unchanged} unchanged.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
