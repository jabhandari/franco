import assert from 'node:assert/strict';
import { buildBatch, loadCorpus, validateAuthoredBatch } from './generate-varied-questions.mjs';

const batch = buildBatch();
assert.deepEqual(buildBatch(), batch, 'Seeded generation must be reproducible');
const corpus = loadCorpus();
assert.deepEqual(validateAuthoredBatch(batch, corpus.questions).dropped, []);

const badMode = structuredClone(batch);
badMode.items[60].evaluation.mode = 'normalized_text';
assert.throws(() => validateAuthoredBatch(badMode), /AssertionError/);

const badBank = structuredClone(batch);
badBank.items[60].response.tokens[0] = 'intrus';
assert.throws(() => validateAuthoredBatch(badBank), /AssertionError/);

const badLevel = structuredClone(batch);
badLevel.items[0].cefr.level = 'C1';
assert.throws(() => validateAuthoredBatch(badLevel), /AssertionError/);

const duplicateSentence = structuredClone(batch);
duplicateSentence.items[1].metadata.example = duplicateSentence.items[0].metadata.example;
assert.throws(() => validateAuthoredBatch(duplicateSentence), /Duplicate sentence/);

// An identical task with a different ID or answer must still be rejected.
const existing = { ...batch.items[0], external_id: 'existing-pending',
  response: { answer: 'wrong' }, status: 'pending_review' };
assert.throws(() => validateAuthoredBatch(batch, [existing]), /Duplicates dropped/);

// Changed instructions cannot disguise a near-identical original sentence.
const near = { prompt: 'Autre consigne', context: 'Sans contexte',
  metadata: { example: 'Le bébé boit du lait frais.' } };
assert.throws(() => validateAuthoredBatch(batch, [near]), /Duplicates dropped/);
console.log(`Varied questions: deterministic generation, ${batch.items.length} graded items, local corpus dedup and rejection cases PASS.`);
