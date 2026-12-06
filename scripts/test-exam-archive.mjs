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
assert.equal(archive.exam_questions.length,0);
assert.equal(archive.learning_attempts.length,59);
// Live questions are empty; retain and validate the complete Nov 29 snapshot
// separately, and resolve surviving attempts against its historical questions.
const [historicalManifest, ...historicalRows] = (await readFile(new URL('../docs/archive/FRA-227-legacy-exams-20261129.jsonl', import.meta.url), 'utf8')).trim().split('\n').map(line => JSON.parse(line));
const historicalQuestions = historicalRows.filter(record => record.table === 'exam_questions').map(record => record.row);
const historicalAttempts = historicalRows.filter(record => record.table === 'learning_attempts').map(record => record.row);
assert.equal(historicalQuestions.length, 48);
assert.equal(historicalAttempts.length, 59);
assert.equal(hash(historicalQuestions), historicalManifest.questions_md5);
assert.equal(hash(historicalAttempts), historicalManifest.attempts_md5);
assert.equal(historicalManifest.questions_md5, '9ee37fcf3e86a32b8336798899b82cbc');
assert.equal(historicalManifest.attempts_md5, 'c13d734bcc135513a22689b7ab9083c6');
assert.deepEqual(archive.learning_attempts, historicalAttempts);
for (const [manifest, questions, attempts] of [[archive, archive.exam_questions, archive.learning_attempts], [historicalManifest, historicalQuestions, historicalAttempts]]) {
  assert.deepEqual(manifest.counts, { exam_questions: questions.length, learning_attempts: attempts.length });
  for (const tableRows of [questions, attempts]) {
    const ids = tableRows.map(row => row.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.deepEqual(ids, [...ids].sort());
  }
}
const migration = await readFile(new URL('../supabase/migrations/20261115220000_remove_legacy_exam_archive.sql', import.meta.url), 'utf8');
assert(migration.includes(`questions_hash='${archive.questions_md5}' AND attempts_hash='${archive.attempts_md5}'`));
const historicalIds = new Set(historicalQuestions.map(row => row.id));
assert.equal(historicalIds.size, 48);
const ids = new Set(archive.exam_questions.map(row => row.id));
assert.equal(ids.size,0);
assert.equal(new Set(archive.learning_attempts.map(row => row.id)).size,59);
for (const attempt of archive.learning_attempts) {
  assert.equal(attempt.item_kind,'exam_question');
  assert(historicalIds.has(attempt.legacy_ref),`Missing question for attempt ${attempt.id}`);
}
console.log('Archive integrity: live 0 questions / 59 attempts; historical 48 / 59; matching fingerprints, sorted rows and complete historical references');
