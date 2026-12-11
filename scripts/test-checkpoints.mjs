// FRA-257: level checkpoint selection and scoring (server/checkpoints.js).
// The database half (no downgrade, no reviews) is in test-checkpoints-api.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildCheckpoint, checkableQuestion, checkpointResult, gradeItem, itemAnswer, lessonsToMark,
  pickTopicItems, publicChoiceId, publicItem, questionCount, topicQuestions,
} from '../server/checkpoints.js';

// A fixed sequence, so picks are repeatable.
const seeded = (seed = 7) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const choice = (id, right = '0') => ({ id, prompt: `Pick ${id}`, choices: [{ id: '0', text: `${id} right` }, { id: '1', text: `${id} wrong` }, { id: '2', text: `${id} other` }], correct_answers: [right], feedback: { rule: `Rule ${id}` } });
const typed = (id, answer = 'Je suis allée') => ({ id, prompt: `Write ${id}`, correct_answers: [answer], feedback: { rule: `Rule ${id}` } });

// Gradable questions only.
assert.equal(checkableQuestion(choice('a')), 'choice');
assert.equal(checkableQuestion(typed('b')), 'typed');
assert.equal(checkableQuestion({ ...choice('c'), correct_answers: ['9'] }), null, 'the right answer must be a choice');
assert.equal(checkableQuestion({ ...choice('d'), choices: [{ id: '0', text: 'only' }] }), null, 'one choice is no choice');
assert.equal(checkableQuestion({ ...typed('e'), correct_answers: [] }), null);
assert.equal(checkableQuestion({ ...typed('f'), prompt: ' ' }), null);
assert.equal(questionCount(5), 3);
assert.equal(questionCount(4), 3);
assert.equal(questionCount(3), 2);

// The pool takes the topic's own questions and each lesson's, once each.
const pack = {
  recognition: [choice('t-r1')], guided_production: [typed('t-g1')],
  subtopic_lessons: {
    's1': { recognition: [choice('s1-r1'), choice('t-r1')], guided_production: [typed('s1-g1')] },
    's2': { recognition: [choice('s2-r1'), { id: 'broken' }], guided_production: [] },
  },
};
const pool = topicQuestions(pack);
assert.deepEqual(pool.choice.map(e => e.question.id), ['t-r1', 's1-r1', 's2-r1']);
assert.deepEqual(pool.typed.map(e => e.question.id), ['t-g1', 's1-g1']);
assert.equal(pool.choice[1].subtopic_id, 's1');

// Picks: one typed, the rest multiple choice, no repeats.
for (let seed = 1; seed < 40; seed += 1) {
  const three = pickTopicItems(topicQuestions(pack), 3, seeded(seed));
  assert.equal(three.length, 3);
  assert.equal(three.filter(e => !e.question.choices).length, 1, 'exactly one typed question');
  assert.equal(new Set(three.map(e => e.question.id)).size, 3);
  const two = pickTopicItems(topicQuestions(pack), 2, seeded(seed));
  assert.deepEqual(two.map(e => Boolean(e.question.choices)).sort(), [false, true]);
}
// Lessons spread: with a question from each lesson, a pick of 3 covers 3 sources.
const spread = { recognition: [], guided_production: [], subtopic_lessons: { a: { recognition: [choice('a1'), choice('a2')], guided_production: [typed('a3')] }, b: { recognition: [choice('b1')], guided_production: [] }, c: { recognition: [choice('c1')], guided_production: [] } } };
for (let seed = 1; seed < 40; seed += 1) {
  const picked = pickTopicItems(topicQuestions(spread), 3, seeded(seed));
  assert.equal(new Set(picked.map(e => e.subtopic_id)).size, 3, 'one question per lesson when there are enough');
}
// No typed questions: all choice. Fewer than 2 gradable: not checked.
assert.equal(pickTopicItems(topicQuestions({ recognition: [choice('x'), choice('y'), choice('z')] }), 3, seeded()).length, 3);
assert.deepEqual(pickTopicItems(topicQuestions({ recognition: [choice('x')] }), 2, seeded()), []);
assert.equal(pickTopicItems(topicQuestions({ recognition: [choice('x')], guided_production: [typed('y')] }), 3, seeded()).length, 2, 'takes what there is');

// Topics: done ones aren't asked; packless or empty ones aren't checked.
const topics = [
  { topic_id: 'T1', title: 'Done', subtopics: [{ subtopic_id: 'T1-1' }, { subtopic_id: 'T1-2' }], pack },
  { topic_id: 'T2', title: 'Big', subtopics: ['1', '2', '3', '4'].map(n => ({ subtopic_id: `T2-${n}` })), pack },
  { topic_id: 'T3', title: 'Small', subtopics: [{ subtopic_id: 'T3-1' }, { subtopic_id: 'T3-2' }], pack },
  { topic_id: 'T4', title: 'Draft', subtopics: [{ subtopic_id: 'T4-1' }], pack: null },
];
const completed = [{ topic_id: 'T1', subtopic_id: 'T1-1' }, { topic_id: 'T1', subtopic_id: 'T1-2' }, { topic_id: 'T3', subtopic_id: 'T3-1' }];
const built = buildCheckpoint(topics, completed, seeded());
assert.deepEqual(built.topics.map(t => t.state), ['already_done', 'checking', 'checking', 'not_checked']);
assert.deepEqual(built.topics[2].lessons, ['T3-2'], 'only the lessons not done yet');
assert.equal(built.items.filter(i => i.topic_id === 'T2').length, 3, '4 lessons: 3 questions');
assert.equal(built.items.filter(i => i.topic_id === 'T3').length, 2, '2 lessons: 2 questions');
assert.equal(built.items.some(i => i.topic_id === 'T1' || i.topic_id === 'T4'), false);
assert.deepEqual(built.items.map(i => i.id), ['q1', 'q2', 'q3', 'q4', 'q5']);
assert.ok(built.items.every(i => i.question.correct_answers.length && i.question.rule), 'the snapshot keeps the answer keys');

// Public items carry no answers, and their choice ids don't give the answer away.
const secret = 'secret-1';
const item = { id: 'q1', topic_id: 'T2', kind: 'choice', question: { id: 'x', prompt: 'Pick', choices: [{ id: '0', text: 'Right' }, { id: '1', text: 'Wrong' }, { id: '2', text: 'Other' }], correct_answers: ['0'], rule: 'R' } };
const shown = publicItem(item, secret);
assert.deepEqual(Object.keys(shown).sort(), ['choices', 'id', 'kind', 'prompt', 'topic_id']);
assert.equal(JSON.stringify(shown).includes('correct'), false);
assert.equal(shown.choices.some(c => ['0', '1', '2'].includes(c.id)), false, 'opaque ids');
assert.notEqual(publicChoiceId(secret, 'q1', '0'), publicChoiceId('secret-2', 'q1', '0'), 'ids differ per checkpoint');
assert.deepEqual(new Set(shown.choices.map(c => c.text)), new Set(['Right', 'Wrong', 'Other']));
let firstRight = 0;
for (let n = 0; n < 60; n += 1) if (publicItem(item, `s${n}`).choices[0].text === 'Right') firstRight += 1;
assert.ok(firstRight > 5 && firstRight < 40, `the right choice isn't always first (${firstRight}/60)`);
const typedItem = { id: 'q2', topic_id: 'T2', kind: 'typed', question: { id: 'y', prompt: 'Write', correct_answers: ['Je suis allée'], rule: 'R' } };
assert.deepEqual(Object.keys(publicItem(typedItem, secret)).sort(), ['id', 'kind', 'prompt', 'topic_id']);

// Grading.
const idFor = text => shown.choices.find(c => c.text === text).id;
assert.deepEqual(gradeItem(item, idFor('Right'), secret), { correct: true, accents_missed: null });
assert.deepEqual(gradeItem(item, idFor('Wrong'), secret), { correct: false, accents_missed: null });
assert.equal(gradeItem(item, '0', secret), null, 'raw pack ids are not answers');
assert.equal(gradeItem(item, idFor('Right'), 'other-secret'), null);
assert.deepEqual(gradeItem(typedItem, 'je suis allée', secret), { correct: true, accents_missed: null });
assert.deepEqual(gradeItem(typedItem, 'Je suis allee', secret), { correct: true, accents_missed: 'Je suis allée' }, 'a missed accent still counts');
assert.deepEqual(gradeItem(typedItem, 'Je suis allé', secret), { correct: false, accents_missed: null });
assert.equal(gradeItem(typedItem, '   ', secret), null);
assert.equal(gradeItem(typedItem, 'x'.repeat(501), secret), null);
assert.equal(gradeItem(typedItem, 42, secret), null);
assert.equal(itemAnswer(item), 'Right');
assert.equal(itemAnswer(typedItem), 'Je suis allée');

// Mastery: every question asked right. Unanswered counts as not right.
const states = [
  { topic_id: 'A', title: 'A', state: 'checking', lessons: ['A-1', 'A-2'] },
  { topic_id: 'B', title: 'B', state: 'checking', lessons: ['B-1'] },
  { topic_id: 'C', title: 'C', state: 'checking', lessons: ['C-1'] },
  { topic_id: 'D', title: 'D', state: 'already_done', lessons: [] },
  { topic_id: 'E', title: 'E', state: 'not_checked', lessons: ['E-1'] },
];
const items = [
  { id: 'q1', topic_id: 'A' }, { id: 'q2', topic_id: 'A' }, { id: 'q3', topic_id: 'A' },
  { id: 'q4', topic_id: 'B' }, { id: 'q5', topic_id: 'B' },
  { id: 'q6', topic_id: 'C' }, { id: 'q7', topic_id: 'C' },
];
const right = { correct: true, accents_missed: null };
const wrong = { correct: false, accents_missed: null };
const result = checkpointResult(states, items, { q1: right, q2: right, q3: right, q4: right, q5: wrong, q6: right });
assert.deepEqual(result.topics.map(t => [t.topic_id, t.state, t.right, t.asked]), [
  ['A', 'skipped', 3, 3], ['B', 'not_yet', 1, 2], ['C', 'not_yet', 1, 2], ['D', 'already_done', 0, 0], ['E', 'not_checked', 0, 0],
]);
assert.deepEqual({ asked: result.asked, right: result.right, skipped: result.skipped, topics_done: result.topics_done, topics_total: result.topics_total }, { asked: 7, right: 5, skipped: 1, topics_done: 2, topics_total: 5 });
assert.deepEqual(lessonsToMark(states, result), [{ topic_id: 'A', subtopic_ids: ['A-1', 'A-2'] }], 'only mastered topics, only their remaining lessons');
assert.equal(checkpointResult(states, items, {}).skipped, 0, 'nothing answered, nothing skipped');

// Real content: every published B1 topic can be checked, in about 15 minutes.
const packs = JSON.parse(readFileSync(new URL('../content/curriculum/B1.lessons.json', import.meta.url), 'utf8'));
const curriculum = JSON.parse(readFileSync(new URL('../content/curriculum/topics.json', import.meta.url), 'utf8')).filter(t => t.level === 'B1');
const real = buildCheckpoint(curriculum.map(t => ({ topic_id: t.topic_id, title: t.topic_title, subtopics: t.subtopics, pack: packs.find(p => p.topic_id === t.topic_id) ?? null })), [], seeded());
assert.ok(real.topics.every(t => t.state === 'checking'), 'B1 topics all checkable');
assert.ok(real.items.length >= 30 && real.items.length <= 45, `${real.items.length} questions`);
assert.ok(real.items.every(i => i.kind === 'choice' ? i.question.choices.length >= 2 : i.question.correct_answers.length >= 1));

console.log(`checkpoints: ok (selection, grading, mastery; B1 has ${real.items.length} questions)`);
