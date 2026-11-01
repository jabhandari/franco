import assert from 'node:assert/strict';
import { buildBatch, contrasts, validateAuthoredBatch } from './generate-quebec-vocab.mjs';

const batch = buildBatch();
validateAuthoredBatch(batch);
assert.deepEqual(buildBatch(), batch, 'Stable IDs and deterministic output are required for ingest replay');
assert.equal(batch.items.length, contrasts.length * 3);
for (const type of ['multiple_choice', 'cloze', 'word_order']) assert.equal(batch.items.filter(item => item.type === type).length, contrasts.length);
for (const mutate of [
  copy => { copy.items[0].tags = ['vocabulary']; },
  copy => { copy.items[0].response.answer = 'absent-choice'; },
  copy => { copy.items[1].response.answer = 'wrong-cloze-answer'; },
  copy => { copy.items[2].response.answer = 'wrong word order'; },
  copy => { copy.items[0].metadata.provenance = { kind: 'link_only' }; },
  copy => { copy.items[0].concepts = ['nonexistent']; },
  copy => { copy.items[0].external_id = copy.items[1].external_id; },
  copy => { copy.auto_publish = true; },
]) {
  const copy = structuredClone(batch);
  mutate(copy);
  assert.throws(() => validateAuthoredBatch(copy));
}
console.log(`Québec vocabulary: ${batch.items.length} items; deterministic output, grading, tags, provenance and negative validation checks passed.`);
