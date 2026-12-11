// FRA-256: lesson results presenter. Run with tsx (in npm test).
import assert from 'node:assert/strict';
import { reviewDays, scheduleAfterCompletion } from '../../shared/review-schedule.js';
import type { CurriculumQuestion, LearnProgressRow, LearnTopicCard } from '../types';
import { playerSteps } from './lesson-player.presenter';
import {
  minutesNote, nextLessonAfter, type LevelCards, type NextLesson, nextLessonLabel, ordinal, resultEyebrow, resultLessons, resultLine, resultScores, resultTitle, reviewSummary, whenLabel,
} from './lesson-result.presenter';

const q = (id: string): CurriculumQuestion => ({
  id, prompt: 'What does this mean? Bonjour.', correct_answers: ['0'], choices: [{ id: '0', text: 'Hello' }],
  feedback: { rule: '', error: '', remediation: '' },
  provenance: { kind: 'original', source_url: null, source_author: 'Franco', license_id: 'original', attribution_text: 'Franco' },
});

// Hero copy.
assert.equal(resultEyebrow(2, 5), 'Lesson 2 of 5 complete');
assert.equal(resultEyebrow(1, 1), 'Lesson complete');
assert.equal(resultTitle('wishes'), 'Wishes: done.');
assert.equal(resultLine('I can recognise and use wishes in French.'), 'You can now recognise and use wishes in French.');
assert.equal(resultLine('  i can tell a story. '), 'You can now tell a story.');
assert.equal(resultLine('Greetings and introductions.'), '');
assert.deepEqual([1, 2, 3, 4, 5, 11, 12, 13, 21, 22, 101].map(ordinal), ['1st', '2nd', '3rd', '4th', '5th', '11th', '12th', '13th', '21st', '22nd', '101st']);

// One tile per step with questions, from first tries; Learn and Read have none.
const steps = playerSteps({ recognition: [q('r1'), q('r2'), q('r3')], guided_production: [q('g1'), q('g2')], mastery: [q('m1')] });
const seen = { correct: 1, total: 1 };
assert.deepEqual(resultScores(steps, { learn: seen, quick_check: { correct: 3, total: 3 }, your_turn: { correct: 1, total: 2 }, read: seen, watch_out: seen, master_it: { correct: 0, total: 1 } }), [
  { label: 'Quick check', value: '3 / 3', note: 'All right first time' },
  { label: 'Your turn', value: '1 / 2', note: '1 missed on the first try' },
  { label: 'Master it', value: '0 / 1', note: '1 missed on the first try' },
]);
assert.deepEqual(resultScores(steps, { learn: seen }), []);

// Calendar days where the learner is, not 24-hour windows.
const now = new Date('2026-12-08T22:30:00Z');
assert.equal(whenLabel(new Date('2026-12-08T23:00:00Z'), now, 'UTC'), 'Today');
assert.equal(whenLabel(new Date('2026-12-09T01:00:00Z'), now, 'UTC'), 'Tomorrow');
// 22:30 UTC is already the 9th in Tokyo: a due date on the 9th there is today.
assert.equal(whenLabel(new Date('2026-12-09T01:00:00Z'), now, 'Asia/Tokyo'), 'Today');
assert.equal(whenLabel(new Date('2026-12-11T22:30:00Z'), now, 'UTC'), 'In 3 days');

// The timeline follows the server's schedule (shared/review-schedule.js).
const days = reviewDays(null);
const after = (state: { review_step: number; next_review_at: string | null } | null, at: Date) => {
  const next = scheduleAfterCompletion(state, at, days);
  return { review_step: next.review_step, next_review_at: next.next_review_at ? next.next_review_at.toISOString() : null, reviewed: next.reviewed };
};
// First completion: the 1st review tomorrow, then the later gaps.
const first = after(null, now);
let summary = reviewSummary({ ...first, attempts: 1, reviewDays: days }, now, 'UTC');
assert.equal(summary.title, 'We’ll bring this back');
assert.deepEqual(summary.items, [
  { label: 'Tomorrow', detail: '1st review · Wed\u00a09\u00a0Dec', state: 'next' },
  { label: '+3 days', detail: '2nd review', state: 'later' },
  { label: '+7 days', detail: '3rd review', state: 'later' },
  { label: '+14 days', detail: '4th review', state: 'later' },
  { label: '+30 days', detail: '5th review', state: 'later' },
]);
// A review completion shows the next interval, not 1 day.
const reviewAt = new Date('2026-12-09T23:00:00Z');
const second = after(first, reviewAt);
assert.equal(second.reviewed, true);
summary = reviewSummary({ ...second, attempts: 2, reviewDays: days }, reviewAt, 'UTC');
assert.equal(summary.title, 'Review done');
assert.match(summary.lede, /review 1 of 5/);
assert.deepEqual(summary.items.slice(0, 3), [
  { label: 'Done', detail: '1st review', state: 'done' },
  { label: 'In 3 days', detail: '2nd review · Sat\u00a012\u00a0Dec', state: 'next' },
  { label: '+7 days', detail: '3rd review', state: 'later' },
]);
// Practising before a review is due leaves the schedule, and says so.
const practice = after(second, new Date('2026-12-10T09:00:00Z'));
summary = reviewSummary({ ...practice, attempts: 3, reviewDays: days }, new Date('2026-12-10T09:00:00Z'), 'UTC');
assert.equal(summary.title, 'Extra practice');
assert.match(summary.lede, /still in 2 days\.$/);
assert.equal(summary.items[1].label, 'In 2 days');
// After the last review nothing more is scheduled.
summary = reviewSummary({ review_step: 5, next_review_at: null, reviewed: true, attempts: 6, reviewDays: days }, now, 'UTC');
assert.equal(summary.title, 'Every review done');
assert.ok(summary.items.every(item => item.state === 'done'));
assert.match(reviewSummary({ review_step: 5, next_review_at: null, reviewed: false, attempts: 7, reviewDays: days }, now, 'UTC').lede, /Practise it any time/);
// A pack's own policy (2 then 5 days).
assert.deepEqual(reviewSummary({ review_step: 0, next_review_at: '2026-12-10T22:30:00Z', reviewed: false, attempts: 1, reviewDays: [2, 5] }, now, 'UTC').items.map(item => item.label), ['In 2 days', '+5 days']);

// Next lesson: the topic's next, else the next topic's first, across levels.
const card = (slug: string, ids: string[], states: LearnTopicCard['state'][] = [], unplayable: readonly string[] = []): LearnTopicCard => ({
  slug, topicId: slug, title: `Topic ${slug}`, description: '', examTags: [], subtopicCount: ids.length, doneCount: 0, state: 'not_started',
  subtopics: ids.map((id, index) => ({ subtopicId: id, title: `lesson ${id}`, state: states[index] ?? 'not_started', playable: !unplayable.includes(id) })),
});
const levels: LevelCards[] = [
  { level: 'A1', cards: [card('t1', ['a', 'b']), card('t2', ['c'])] },
  { level: 'A2', cards: [card('t3', [])] },
  { level: 'B1', cards: [card('t4', ['d'])] },
];
const row = (topic: string, subtopic: string, status: LearnProgressRow['status']): LearnProgressRow => ({
  topic_id: topic, subtopic_id: subtopic, status, updated_at: '2026-12-08T00:00:00Z', step_scores: { learn: seen, quick_check: seen }, best_score: null, attempts: 0, completed_at: null, review_step: 0, next_review_at: null,
});
const labelOf = (value: NextLesson | null) => (value ? nextLessonLabel(value) : '');
let next = nextLessonAfter(levels, [], 't1', 'a');
assert.deepEqual(next, { level: 'A1', slug: 't1', subtopicId: 'b', title: 'Lesson b', topicTitle: 'Topic t1', sameTopic: true, minutes: 6 });
assert.equal(labelOf(next), 'Next lesson: Lesson b');
next = nextLessonAfter(levels, [row('t2', 'c', 'in_progress')], 't1', 'b');
assert.equal(next?.slug, 't2');
assert.equal(next?.sameTopic, false);
assert.equal(next?.minutes, 4);
assert.equal(labelOf(next), 'Next topic: Topic t2');
// A topic without lessons is skipped; the path carries on into the next level.
assert.equal(nextLessonAfter(levels, [], 't2', 'c')?.level, 'B1');
assert.equal(nextLessonAfter(levels, [], 't4', 'd'), null);
assert.equal(nextLessonAfter(levels, [], 'missing', 'x'), null);
// An unplayable lesson is skipped for the next playable one; when none
// follows, there is no next lesson.
assert.equal(nextLessonAfter([{ level: 'A1', cards: [card('t1', ['a', 'b', 'c'], [], ['b'])] }], [], 't1', 'a')?.subtopicId, 'c');
assert.equal(nextLessonAfter([{ level: 'A1', cards: [card('t1', ['a', 'b'], [], ['b'])] }], [], 't1', 'a'), null);
assert.equal(minutesNote(7), 'About 7 minutes');
assert.equal(minutesNote(1), 'About 1 minute');

// The topic list: done (server, path), this lesson "Just now", the next "Up next".
const topic = card('t5', ['p', 'q', 'r', 's'], ['completed', 'not_started', 'not_started', 'not_started']);
const following = nextLessonAfter([{ level: 'B1', cards: [topic] }], [], 't5', 'q');
assert.deepEqual(resultLessons(topic, ['s'], 'q', following), {
  count: '3 of 4 done',
  lessons: [
    { id: 'p', title: 'Lesson p', state: 'done', stateLabel: 'Done' },
    { id: 'q', title: 'Lesson q', state: 'current', stateLabel: 'Just now' },
    { id: 'r', title: 'Lesson r', state: 'next', stateLabel: 'Up next' },
    { id: 's', title: 'Lesson s', state: 'done', stateLabel: 'Done' },
  ],
});
assert.equal(resultLessons(topic, null, 'p', null).count, '1 of 4 done');

console.log('lesson-result.presenter: ok (hero copy, scores, review timeline from the server schedule, next lesson, topic list)');
