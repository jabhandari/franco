// FRA-250: placement scoring. Run with tsx (in npm test).
import assert from 'node:assert/strict';
import { PLACEMENT_QUESTIONS, levelForScore, placementResult, questionLabel } from './placement.presenter';

assert.equal(PLACEMENT_QUESTIONS.length, 10);
for (const question of PLACEMENT_QUESTIONS) {
  assert.ok(question.choices.some(choice => choice.key === question.answer), `${question.prompt} has its answer among the choices`);
}
assert.deepEqual([0, 3, 4, 5, 6, 7, 8, 10].map(levelForScore), ['A1', 'A1', 'A2', 'A2', 'B1', 'B1', 'B2', 'B2']);
const allRight = PLACEMENT_QUESTIONS.map(question => question.answer);
assert.deepEqual(placementResult(allRight), { score: 10, total: 10, level: 'B2' });
assert.deepEqual(placementResult(allRight.slice(0, 5)), { score: 5, total: 10, level: 'A2' });
assert.deepEqual(placementResult([]), { score: 0, total: 10, level: 'A1' });
assert.equal(questionLabel(2), 'Question 3 of 10');

console.log('placement.presenter: ok (questions, scoring, levels)');
