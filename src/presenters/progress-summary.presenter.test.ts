// FRA-266: Progress copy. Run with tsx (in npm test).
import assert from 'node:assert/strict';
import type { ProgressWeakConcept } from '../types';
import {
  answersLabel, bestStreakNote, DEFAULT_PROGRESS_RANGE, firstTryNote, heatmapFrom, heatmapTitle, isProgressRange,
  learnedNote, PROGRESS_RANGE_OPTIONS, progressSummaryPath, rangePhrase, reviewsValue, topicsNote, weakConceptRows,
  weakConceptsEmpty,
} from './progress-summary.presenter';

// Ranges: the three the API takes, 7 days first.
assert.deepEqual(PROGRESS_RANGE_OPTIONS.map(option => option.value), ['7d', '12w', 'all']);
assert.equal(DEFAULT_PROGRESS_RANGE, '7d');
assert.ok(isProgressRange('12w'));
assert.ok(!isProgressRange('1y'));
assert.ok(!isProgressRange(null));
assert.equal(progressSummaryPath('12w', 'America/Toronto'), '/api/me/progress/summary?range=12w&tz=America%2FToronto');
assert.equal(progressSummaryPath('all', ''), '/api/me/progress/summary?range=all&tz=UTC');
assert.deepEqual(['7d', '12w', 'all'].filter(isProgressRange).map(rangePhrase), ['last 7 days', 'last 12 weeks', 'all time']);

// Tiles.
assert.equal(topicsNote({ level: 'B1', topics_mastered: 8, topics_total: 15 }), '8 of 15 topics mastered');
assert.equal(topicsNote({ level: 'B1', topics_mastered: 0, topics_total: 1 }), '0 of 1 topic mastered');
assert.equal(topicsNote({ level: 'C2', topics_mastered: 0, topics_total: 0 }), 'No C2 topics yet');
assert.equal(bestStreakNote({ streak: { current: 6, best: 11, studied_today: true } }), 'Best: 11 days');
assert.equal(bestStreakNote({ streak: { current: 1, best: 1, studied_today: true } }), 'Best: 1 day');
assert.equal(answersLabel('7d'), 'Answers, last 7 days');
assert.equal(answersLabel('all'), 'Answers, all time');
assert.equal(firstTryNote({ first_tries: 300, first_try_accuracy: 0.74 }), '74% correct first time');
assert.equal(firstTryNote({ first_tries: 0, first_try_accuracy: null }), 'No first tries yet');
assert.equal(reviewsValue({ reviews_due: { total: 14, items: 12, lessons: 2 } }), '14 due');
assert.equal(learnedNote({ items_learned: 186 }), '186 learned so far');

// Heatmap: the range's days, at most 12 weeks.
assert.equal(heatmapTitle('7d'), 'Your last 7 days');
assert.equal(heatmapTitle('12w'), 'Your last 12 weeks');
assert.equal(heatmapTitle('all'), 'Your last 12 weeks', 'all time is capped at 12 weeks');
assert.equal(heatmapFrom({ heatmap: [{ date: '2026-12-02', attempts: 0 }, { date: '2026-12-03', attempts: 4 }], today: '2026-12-08' }), '2026-12-02');
assert.equal(heatmapFrom({ heatmap: [], today: '2026-12-08' }), '2026-12-08');

// Concepts to strengthen: under half right is warm, links pass through.
const weak: ProgressWeakConcept[] = [
  { slug: 'B1-09', title: 'Subjunctive', level: 'B1', right: 5, total: 12, accuracy: 0.42, link: '/app/path?level=B1&topic=B1-09' },
  { slug: 'pronouns', title: 'Pronouns', level: 'B1', right: 6, total: 10, accuracy: 0.6, link: null },
  { slug: 'B1-10', title: 'Relatives', level: 'B1', right: 5, total: 10, accuracy: 0.5, link: '/app/path?level=B1&topic=B1-10' },
];
assert.deepEqual(weakConceptRows(weak), [
  { id: 'B1-09', title: 'Subjunctive', right: 5, total: 12, tone: 'warm', href: '/app/path?level=B1&topic=B1-09' },
  { id: 'pronouns', title: 'Pronouns', right: 6, total: 10, tone: 'neutral', href: null },
  { id: 'B1-10', title: 'Relatives', right: 5, total: 10, tone: 'neutral', href: '/app/path?level=B1&topic=B1-10' },
], 'exactly half right is not warm');
assert.match(weakConceptsEmpty({ answers: 0, range: '7d' }), /^No answers in the last 7 days\./);
assert.match(weakConceptsEmpty({ answers: 40, range: 'all' }), /^Nothing to strengthen here\./);

console.log('Progress summary presenter: ranges, tiles, heatmap and concepts to strengthen.');
