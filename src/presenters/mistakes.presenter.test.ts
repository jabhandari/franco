import assert from 'node:assert/strict';
import {
  deckCounts, dueRows, isMistakesPath, MISTAKES_PATH, mistakeChips, mistakeLessonHref, mistakeNote, mistakePosition,
  mistakesCalloutCopy, mistakesLede, mistakesPath, missedOnLabel, nextBatchSummary, nextLabel, roundSummary,
} from './mistakes.presenter';
import type { MistakeItem, MistakesResponse } from '../api/client';

// Where the review lives: a Practice sub-page, with or without a trailing slash.
assert.equal(MISTAKES_PATH, '/app/practice/mistakes');
assert.equal(isMistakesPath('/app/practice/mistakes'), true);
assert.equal(isMistakesPath('/app/practice/mistakes/'), true);
assert.equal(isMistakesPath('/app/practice'), false);
assert.equal(mistakesPath(null), '/api/me/mistakes');
assert.equal(mistakesPath('ecrire'), '/api/me/mistakes?skill=ecrire');

// The Practice callout: a button only when something is due; one or many.
assert.deepEqual(mistakesCalloutCopy(0), { text: 'Nothing to review. Questions you miss come back here on a spaced schedule until they stick.', action: null });
assert.deepEqual(mistakesCalloutCopy(null), mistakesCalloutCopy(0));
assert.deepEqual(mistakesCalloutCopy(1), {
  text: '1 question you missed is due again. They come back on a spaced schedule until they stick.',
  action: { label: 'Review 1 mistake', href: '/app/practice/mistakes' },
});
assert.equal(mistakesCalloutCopy(13).text.startsWith('13 questions you missed are due again.'), true);
assert.equal(mistakesCalloutCopy(13).action?.label, 'Review 13 mistakes');
assert.equal(mistakesLede(13), '13 due today, from past sessions. Spaced repetition decides when each one comes back.');
assert.equal(mistakesLede(0).startsWith('Nothing is due.'), true);

// Fixture: a deck of three, two topics and one question with no topic.
const entry = (id: string): MistakeItem['entry'] => ({ id, queue_kind: 'review', item_kind: 'content_item', level: 'B1', type: 'multiple_choice', media: [], evaluation_mode: 'exact' });
const subj = { slug: 'b1-subjunctive', title: 'The subjunctive', level: 'B1' };
const item = (id: string, skill: MistakeItem['skill'], topic: MistakeItem['topic']): MistakeItem => ({
  entry: entry(id), skill, topic, missed_at: '2026-12-02T09:00:00Z', missed_answer: 'finissons', last_result: 'incorrect', due_at: '2026-12-08T09:00:00Z',
});
const deck: MistakesResponse = {
  total: 3,
  skills: [{ skill: 'ecouter', count: 0 }, { skill: 'lire', count: 2 }, { skill: 'ecrire', count: 1 }, { skill: 'parler', count: 0 }],
  topics: [{ ...subj, count: 2 }, { slug: null, title: null, level: null, count: 1 }],
  items: [item('a', 'lire', subj), item('b', 'lire', subj), item('c', 'ecrire', null)],
};

// Chips: All, then only the skills with something due, in exam order.
assert.deepEqual(mistakeChips(deck), [{ value: 'all', label: 'All · 3' }, { value: 'lire', label: 'Reading · 2' }, { value: 'ecrire', label: 'Writing · 1' }]);

// Position: the count, then the skill and topic when known.
assert.equal(mistakePosition(0, 3, deck.items[0]), '1 of 3 · Reading · The subjunctive');
assert.equal(mistakePosition(2, 3, deck.items[2]), '3 of 3 · Writing');
assert.equal(mistakePosition(1, 14, { skill: null, topic: null }), '2 of 14');

// Missed on: day and month this year, the year otherwise, a fallback without a date.
const now = new Date('2026-12-08T12:00:00Z');
assert.equal(missedOnLabel('2026-12-02T09:00:00Z', now, 'UTC'), 'Missed on 2 December');
assert.equal(missedOnLabel('2025-11-30T09:00:00Z', now, 'UTC'), 'Missed on 30 November 2025');
assert.equal(missedOnLabel('2026-12-01T23:30:00Z', now, 'Europe/Paris'), 'Missed on 2 December', 'the learner’s day, not UTC’s');
assert.equal(missedOnLabel(null, now, 'UTC'), 'Missed earlier');
assert.equal(missedOnLabel('not a date', now, 'UTC'), 'Missed earlier');

// The note: the wrong answer, struck; after a right answer it is about the miss.
assert.deepEqual(mistakeNote({ missed_answer: 'finissons', last_result: 'incorrect' }), { title: 'Last time', wrong: 'finissons', why: 'Try again before you see the answer.' });
assert.equal(mistakeNote({ missed_answer: 'finissons', last_result: 'correct' }).title, 'When you missed it');
assert.equal(mistakeNote({ missed_answer: null, last_result: null }).wrong, null);

// The lesson: My path at the topic, only with a CEFR level.
assert.equal(mistakeLessonHref(subj), '/app/path?level=B1&topic=b1-subjunctive');
assert.equal(mistakeLessonHref({ ...subj, level: null }), null);
assert.equal(mistakeLessonHref({ ...subj, level: 'Z9' }), null);
assert.equal(mistakeLessonHref(null), null);

// Due today: named topics most first; past max the tail folds; untitled ones last.
const topic = (title: string, count: number) => ({ slug: title.toLowerCase(), title, level: 'B1', count });
assert.deepEqual(dueRows(deck.topics), [{ label: 'The subjunctive', count: 2 }, { label: 'Other questions', count: 1 }]);
assert.deepEqual(dueRows([topic('A', 4), topic('B', 3), topic('C', 2)], 3), [{ label: 'A', count: 4 }, { label: 'B', count: 3 }, { label: 'C', count: 2 }], 'exactly max: nothing folds');
assert.deepEqual(dueRows([topic('A', 4), topic('B', 3), topic('C', 2), topic('D', 1)], 3), [{ label: 'A', count: 4 }, { label: 'B', count: 3 }, { label: '2 more topics', count: 3 }]);
assert.deepEqual(dueRows([topic('A', 4), topic('B', 3), topic('C', 2), topic('D', 1)], 2), [{ label: 'A', count: 4 }, { label: '3 more topics', count: 6 }]);
assert.deepEqual(dueRows([]), []);

// Counts after right answers this visit: total, skills and topics count down; empty topics drop.
assert.deepEqual(deckCounts(deck, new Set()), { total: 3, skills: deck.skills, topics: deck.topics });
const afterC = deckCounts(deck, new Set(['c']));
assert.equal(afterC.total, 2);
assert.deepEqual(afterC.skills.find(row => row.skill === 'ecrire'), { skill: 'ecrire', count: 0 });
assert.deepEqual(afterC.topics, [{ ...subj, count: 2 }], 'the untitled row is gone');
const afterAB = deckCounts(deck, new Set(['a', 'b', 'zzz']));
assert.equal(afterAB.total, 1, 'an id outside the deck changes nothing');
assert.deepEqual(afterAB.topics, [{ slug: null, title: null, level: null, count: 1 }]);

// Next: skip quietly, then move on, then finish.
assert.equal(nextLabel(false, false), 'Skip for now');
assert.equal(nextLabel(false, true), 'Skip for now');
assert.equal(nextLabel(true, false), 'Next mistake');
assert.equal(nextLabel(true, true), 'Finish this round');

// The end of a round.
assert.equal(roundSummary(3, 3, 0).title, 'All caught up');
assert.deepEqual(roundSummary(1, 3, 2), { title: 'Round done', text: '1 of 3 right this round. 2 mistakes are still due today.' });
assert.deepEqual(roundSummary(0, 0, 1), { title: 'Round done', text: '1 mistake is still due today.' }, 'all skipped: no score line');

// The fetched page is done but more mistakes are still due: the next batch.
assert.deepEqual(nextBatchSummary(1), { title: 'Round done', text: '1 mistake is still due today. Keep going with the next batch.' });
assert.deepEqual(nextBatchSummary(50), { title: 'Round done', text: '50 mistakes are still due today. Keep going with the next batch.' });

console.log('mistakes presenter: ok');
