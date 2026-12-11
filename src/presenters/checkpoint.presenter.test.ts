// FRA-257: the level checkpoint presenter. Run with tsx (in npm test).
import assert from 'node:assert/strict';
import type { CheckpointResult, CheckpointStart, LearnTopicCard } from '../types';
import { checkpointIntroMeta, checkpointOffer, checkpointPosition, checkpointResultView, correctChoiceId } from './checkpoint.presenter';

const card = (slug: string, states: Array<[LearnTopicCard['state'], boolean]>): LearnTopicCard => ({
  slug, topicId: slug, title: slug, description: '', examTags: [], subtopicCount: states.length, doneCount: states.filter(([state]) => state === 'completed').length,
  state: 'not_started', subtopics: states.map(([state, playable], index) => ({ subtopicId: `${slug}-${index + 1}`, title: `lesson ${index + 1}`, state, playable })),
});

// The offer: a playable lesson left, once progress has loaded.
const open = [card('B1-01', [['completed', true], ['not_started', true]])];
assert.equal(checkpointOffer(open, 'ready'), true);
assert.equal(checkpointOffer(open, 'pending'), false);
assert.equal(checkpointOffer(open, 'unavailable'), false);
assert.equal(checkpointOffer([card('B1-01', [['completed', true], ['completed', true]])], 'ready'), false, 'every lesson done');
assert.equal(checkpointOffer([card('B1-01', [['not_started', false]])], 'ready'), false, 'nothing playable');
assert.equal(checkpointOffer([], 'ready'), false);

// Positions: the topic among those asked, the question within it.
const start: CheckpointStart = {
  checkpoint: { id: 'c1', level: 'B1', status: 'active', started_at: '2026-12-08T10:00:00Z', finished_at: null, minutes: 15, total: 5, answered: 0 },
  topics: [
    { topic_id: 'T1', title: 'Done before', state: 'already_done', questions: 0 },
    { topic_id: 'T2', title: 'Wishes', state: 'checking', questions: 3 },
    { topic_id: 'T3', title: 'Relative pronouns', state: 'checking', questions: 2 },
    { topic_id: 'T4', title: 'Draft', state: 'not_checked', questions: 0 },
  ],
  items: [
    { id: 'q1', topic_id: 'T2', kind: 'typed', prompt: 'Write it' },
    { id: 'q2', topic_id: 'T2', kind: 'choice', prompt: 'Pick', choices: [{ id: 'x1', text: 'Wrong' }, { id: 'x2', text: 'Right' }] },
    { id: 'q3', topic_id: 'T2', kind: 'choice', prompt: 'Pick', choices: [] },
    { id: 'q4', topic_id: 'T3', kind: 'typed', prompt: 'Write it' },
    { id: 'q5', topic_id: 'T3', kind: 'choice', prompt: 'Pick', choices: [] },
  ],
};
assert.deepEqual(checkpointPosition(start, 0), { eyebrow: 'Topic 1 of 2 · Wishes', count: { index: 0, total: 3 }, last: false });
assert.deepEqual(checkpointPosition(start, 2), { eyebrow: 'Topic 1 of 2 · Wishes', count: { index: 2, total: 3 }, last: false });
assert.deepEqual(checkpointPosition(start, 4), { eyebrow: 'Topic 2 of 2 · Relative pronouns', count: { index: 1, total: 2 }, last: true });
assert.equal(checkpointIntroMeta('B1', 15, start), 'About 15 minutes · 2 B1 topics');
assert.equal(checkpointIntroMeta('B1', 15, null), 'About 15 minutes');

// The right choice, by the text the server returns.
const answer = { item_id: 'q2', correct: false, accents_missed: null, answer: 'Right', rule: 'R', answered: 2, total: 5 };
assert.equal(correctChoiceId(start.items[1], answer), 'x2');
assert.equal(correctChoiceId(start.items[1], undefined), undefined);

// Results.
const result: CheckpointResult = {
  level: 'B1', asked: 30, right: 26, skipped: 6, topics_done: 9, topics_total: 15, minutes: 13,
  topics: [
    { topic_id: 'T1', title: 'Imparfait', state: 'already_done', asked: 0, right: 0 },
    { topic_id: 'T2', title: 'Wishes', state: 'skipped', asked: 3, right: 3 },
    { topic_id: 'T3', title: 'Relative pronouns', state: 'not_yet', asked: 2, right: 1 },
    { topic_id: 'T4', title: 'Passive voice', state: 'not_yet', asked: 3, right: 2 },
    { topic_id: 'T5', title: 'Draft', state: 'not_checked', asked: 0, right: 0 },
  ],
  next: { level: 'B1', topic_id: 'T3', topic_title: 'Relative pronouns', subtopic_id: 'T3-1', title: 'qui and que' },
};
const view = checkpointResultView(result);
assert.equal(view.eyebrow, 'B1 checkpoint complete');
assert.equal(view.title, 'You skipped 6 B1 topics');
assert.equal(view.line, 'Your path now picks up at Qui and que.');
assert.deepEqual(view.scores.map(score => [score.label, score.value, score.note]), [
  ['Answers right', '26 of 30', 'A topic needs every answer right'],
  ['Topics done', '9 of 15', '6 skipped just now'],
  ['Time', '13 min', 'About 15 planned'],
]);
assert.deepEqual(view.topics.lessons.map(row => [row.id, row.state, row.stateLabel]), [
  ['T1', 'done', 'Already done'], ['T2', 'skipped', 'Skipped'], ['T3', 'next', '1 of 2 right'], ['T4', 'todo', '2 of 3 right'], ['T5', 'todo', 'Not checked'],
]);
assert.equal(view.topics.count, '9 of 15 done');
assert.equal(view.nextLabel, 'Start Qui and que');
// One topic, none, and nothing left.
assert.equal(checkpointResultView({ ...result, skipped: 1 }).title, 'You skipped 1 B1 topic');
const none = checkpointResultView({ ...result, skipped: 0 });
assert.equal(none.title, 'No B1 topics skipped this time');
assert.equal(none.line, 'Your path stays as it was. Pick up at Qui and que.');
assert.equal(none.scores[1].note, 'None skipped this time');
const finished = checkpointResultView({ ...result, next: null, topics_done: 15 });
assert.equal(finished.line, 'Every B1 topic is done. On to the next level.');
assert.equal(finished.nextLabel, null);
assert.equal(checkpointResultView({ ...result, next: null }).line, 'No B1 lessons are left to take for now.');

console.log('checkpoint presenter: ok (offer, positions, right choice, results)');
