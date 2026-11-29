// Unit checks for shared/speaking-lessons.js: getSpeakingLesson lookups
// by external id and by legacy item id. No DB, no network — the lessons
// are static authored content.
import assert from 'node:assert/strict';
import { getSpeakingLesson } from '../shared/speaking-lessons.js';

const expected = {
  orig_speaking_a1: { itemId: 'it_orig_0007', focus: 'Introduce yourself with short, useful sentences.', phrases: ['intro', 'likes'] },
  orig_speaking_a2: { itemId: 'it_orig_0008', focus: 'Tell a simple story about a past trip.', phrases: ['trip', 'favorite'] },
  orig_speaking_b1: { itemId: 'it_orig_0009', focus: 'Give an opinion and support it with reasons.', phrases: ['balance', 'opinion'] },
  orig_speaking_b2: { itemId: 'it_orig_0010', focus: 'Build an argument and consider a counterpoint.', phrases: ['position', 'nuance'] },
  orig_speaking_c1: { itemId: 'it_orig_0011', focus: 'Develop a nuanced reflection about freedom.', phrases: ['thesis', 'nuance'] },
  orig_speaking_c2: { itemId: 'it_orig_0012', focus: 'Weigh competing ideas about scientific progress.', phrases: ['thesis', 'nuance'] },
};

// Every external id returns its own lesson, fully shaped.
const seenFocus = new Set();
for (const [externalId, { focus, phrases }] of Object.entries(expected)) {
  const lesson = getSpeakingLesson(externalId);
  assert.ok(lesson, `${externalId} returns a lesson`);
  assert.equal(lesson.focus, focus);
  assert.equal(typeof lesson.strategy, 'string');
  assert.ok(lesson.strategy.length > 0, `${externalId} strategy is non-empty`);
  assert.equal(lesson.phrases.length, 2, `${externalId} has exactly 2 phrases`);
  assert.deepEqual(lesson.phrases.map((phrase) => phrase.id), phrases);
  for (const phrase of lesson.phrases) {
    for (const field of ['id', 'french', 'english', 'tip']) {
      assert.equal(typeof phrase[field], 'string', `${externalId} phrase ${field} is a string`);
      assert.ok(phrase[field].length > 0, `${externalId} phrase ${field} is non-empty`);
    }
  }
  seenFocus.add(lesson.focus);
}
assert.equal(seenFocus.size, 6, 'all six lessons have distinct focus text');

// Legacy item ids fall back to the same lessons, with or without an
// external id — including when the external id is unknown.
for (const [externalId, { itemId }] of Object.entries(expected)) {
  const byExternal = getSpeakingLesson(externalId);
  assert.equal(getSpeakingLesson(undefined, itemId), byExternal);
  assert.equal(getSpeakingLesson('unknown-id', itemId), byExternal);
}

// An external id takes precedence over the item id.
assert.equal(
  getSpeakingLesson('orig_speaking_a2', 'it_orig_0007').focus,
  expected.orig_speaking_a2.focus,
);
assert.equal(
  getSpeakingLesson('orig_speaking_a1', 'it_orig_0012').focus,
  expected.orig_speaking_a1.focus,
);

// Unknown ids, and no ids at all, return null.
assert.equal(getSpeakingLesson('nope', 'it_nope'), null);
assert.equal(getSpeakingLesson(undefined, undefined), null);
assert.equal(getSpeakingLesson(null, null), null);
assert.equal(getSpeakingLesson('', ''), null);

console.log('ok - speaking lessons');
