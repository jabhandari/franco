// FRA-343: the boot-time restore of the A1/A2/B1 v3 snapshot.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { restorePublishedLessons } from '../server/restore-published-lessons.js';

const data = JSON.parse(await readFile(new URL('../server/snapshots/published-v3-lessons.json', import.meta.url), 'utf8'));
const ids = Object.keys(data);
assert.equal(ids.length, 45, 'A1, A2 and B1: 45 topics');
assert.ok(ids.every(id => /^(A1|A2|B1)-\d{2}$/.test(id) && data[id].topic_id === id && data[id].version === 3 && data[id].subtopic_lessons));

// Only rows the SELECT returns (empty snapshot, past v3) are written, once.
const writes = [];
const fakePool = rows => ({ query: async (sql, params) => {
  if (sql.startsWith('SELECT')) {
    assert.match(sql, /published_pack_json IS NULL AND version > 3/);
    return { rows: rows.filter(row => params[0].includes(row.topic_id)) };
  }
  writes.push(params[0]);
  assert.match(sql, /WHERE topic_id=\$1 AND published_pack_json IS NULL/);
  assert.equal(JSON.parse(params[1]).version, 3);
  return { rowCount: 1 };
} });
const result = await restorePublishedLessons(fakePool([{ topic_id: 'A1-01' }, { topic_id: 'B2-01' }]));
assert.deepEqual(result.restored, ['A1-01']);
assert.deepEqual(writes, ['A1-01']);
assert.deepEqual((await restorePublishedLessons(fakePool([]))).restored, []);
// A failure never blocks boot.
const broken = await restorePublishedLessons({ query: async () => { throw new Error('db down'); } });
assert.deepEqual(broken, { restored: [], error: true });
console.log('Published snapshot restore: 45 A1/A2/B1 v3 packs; fills only empty snapshots past v3.');
