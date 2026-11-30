import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const records = (await readFile(new URL('../docs/archive/FRA-227-legacy-exams.jsonl', import.meta.url), 'utf8')).trim().split('\n').map(line => JSON.parse(line));
const [manifest, ...rows] = records;
const archive = { ...manifest,
  exam_questions: rows.filter(record => record.table === 'exam_questions').map(record => record.row),
  learning_attempts: rows.filter(record => record.table === 'learning_attempts').map(record => record.row),
};
// PostgreSQL jsonb text sorts object keys by UTF-8 byte length, then bytes.
// Recompute the server-exported fingerprints so a truncated/edited file fails.
function jsonbText(value) {
  if (Array.isArray(value)) return `[${value.map(jsonbText).join(', ')}]`;
  if (value !== null && typeof value === 'object') {
    const keys = Object.keys(value).sort((a,b) => Buffer.byteLength(a)-Buffer.byteLength(b) || Buffer.compare(Buffer.from(a),Buffer.from(b)));
    return `{${keys.map(key => `${JSON.stringify(key)}: ${jsonbText(value[key])}`).join(', ')}}`;
  }
  return JSON.stringify(value);
}
const hash = rows => createHash('md5').update(jsonbText(rows)).digest('hex');
assert.equal(hash(archive.exam_questions), archive.questions_md5);
assert.equal(hash(archive.learning_attempts), archive.attempts_md5);
assert.equal(archive.exam_questions.length,48);
assert.equal(archive.learning_attempts.length,59);
const ids = new Set(archive.exam_questions.map(row => row.id));
assert.equal(ids.size,48);
assert.equal(new Set(archive.learning_attempts.map(row => row.id)).size,59);
for (const attempt of archive.learning_attempts) {
  assert.equal(attempt.item_kind,'exam_question');
  assert(ids.has(attempt.legacy_ref),`Missing question for attempt ${attempt.id}`);
}
console.log('Archive integrity: 48 questions, 59 attempts, matching export fingerprints and complete legacy references');
