// FRA-247: lesson review schedule maths (shared/review-schedule.js) and the
// progress-row update rules (server/learn-progress.js), without a database.
// The API round trip runs in scripts/test-learn-progress-api.mjs (CI, Postgres).
import assert from 'node:assert/strict';
import { DEFAULT_REVIEW_POLICY, addDays, localDayEnd, reviewDays, scheduleAfterCompletion } from '../shared/review-schedule.js';
import { nextProgress, overallScore, stepScoresError } from '../server/learn-progress.js';

const now = new Date('2026-12-08T10:00:00Z');
const days = reviewDays(DEFAULT_REVIEW_POLICY);
const iso = date => date && date.toISOString();

// Policy: the pack's gaps, or the default for anything malformed.
assert.deepEqual(days, [1, 3, 7, 14, 30]);
assert.deepEqual(reviewDays({ initial_days: 2, subsequent_days: [5] }), [2, 5]);
for (const bad of [null, undefined, {}, { initial_days: 0, subsequent_days: [3] }, { initial_days: 1, subsequent_days: 'x' }, { initial_days: 1, subsequent_days: [3, -1] }, { initial_days: '1', subsequent_days: [3] }]) {
  assert.deepEqual(reviewDays(bad), [1, 3, 7, 14, 30], JSON.stringify(bad));
}

// First completion: due a day later.
let state = scheduleAfterCompletion(null, now, days);
assert.deepEqual({ ...state, next_review_at: iso(state.next_review_at) }, { review_step: 0, next_review_at: '2026-12-09T10:00:00.000Z', reviewed: false });
// Before it is due: unchanged.
assert.deepEqual(scheduleAfterCompletion(state, addDays(now, 0.5), days), { ...state });
// Each due review moves to the next gap: 3, 7, 14, 30, then nothing.
let at = now;
for (const [step, gap] of [[1, 3], [2, 7], [3, 14], [4, 30]]) {
  at = state.next_review_at;
  state = scheduleAfterCompletion(state, at, days);
  assert.equal(state.review_step, step);
  assert.equal(state.reviewed, true);
  assert.equal(iso(state.next_review_at), iso(addDays(at, gap)));
}
at = state.next_review_at;
state = scheduleAfterCompletion(state, at, days);
assert.deepEqual(state, { review_step: 5, next_review_at: null, reviewed: true });
// Every review done: more completions are practice only.
assert.deepEqual(scheduleAfterCompletion(state, addDays(at, 100), days), { review_step: 5, next_review_at: null, reviewed: false });
// A late review still counts once, and the next gap starts from the review.
state = scheduleAfterCompletion({ review_step: 1, next_review_at: '2026-12-01T00:00:00Z' }, now, days);
assert.equal(state.review_step, 2);
assert.equal(iso(state.next_review_at), '2026-12-15T10:00:00.000Z');

// The end of the learner's day: the next local midnight, DST included.
assert.equal(iso(localDayEnd(now, 'UTC')), '2026-12-09T00:00:00.000Z');
assert.equal(iso(localDayEnd(now, 'America/Toronto')), '2026-12-09T05:00:00.000Z');
assert.equal(iso(localDayEnd(new Date('2026-12-08T20:00:00Z'), 'Asia/Kolkata')), '2026-12-09T18:30:00.000Z');
assert.equal(iso(localDayEnd(new Date('2026-03-07T12:00:00Z'), 'America/Toronto')), '2026-03-08T05:00:00.000Z');
assert.equal(iso(localDayEnd(new Date('2026-03-08T12:00:00Z'), 'America/Toronto')), '2026-03-09T04:00:00.000Z');
assert.equal(iso(localDayEnd(new Date('2026-11-01T12:00:00Z'), 'America/Toronto')), '2026-11-02T05:00:00.000Z');
// A review due later today counts when completed today, as GET /api/me/learn/reviews?due=today lists it.
const laterToday = { review_step: 1, next_review_at: '2026-12-08T18:00:00Z' };
assert.equal(scheduleAfterCompletion(laterToday, now, days).reviewed, false);
assert.equal(scheduleAfterCompletion(laterToday, now, days, localDayEnd(now, 'UTC')).reviewed, true);
assert.equal(scheduleAfterCompletion(laterToday, now, days, localDayEnd(now, 'UTC')).review_step, 2);
// In Tokyo it is already 19:00, so 18:00 UTC is tomorrow there: not yet.
assert.equal(scheduleAfterCompletion(laterToday, now, days, localDayEnd(now, 'Asia/Tokyo')).reviewed, false);
// Due exactly at the day's end is tomorrow's review.
assert.equal(scheduleAfterCompletion({ review_step: 1, next_review_at: '2026-12-09T00:00:00Z' }, now, days, localDayEnd(now, 'UTC')).reviewed, false);
assert.equal(nextProgress({ status: 'completed', review_step: 1, next_review_at: '2026-12-08T18:00:00Z' }, { status: 'completed' }, now, days, localDayEnd(now, 'UTC')).reviewed, true);

// Step scores validation.
assert.equal(stepScoresError({ quick_check: { correct: 4, total: 5 }, your_turn: { correct: 0, total: 1 } }), null);
assert.equal(stepScoresError({}), null);
for (const [value, message] of [
  [[], /must be an object/],
  [null, /must be an object/],
  [{ 'Quick check': { correct: 1, total: 1 } }, /lowercase step id/],
  [{ quick_check: { correct: 1 } }, /total must be a whole number of at least 1/],
  [{ quick_check: { correct: 3, total: 2 } }, /correct must be a whole number from 0 to total/],
  [{ quick_check: { correct: -1, total: 2 } }, /correct must be/],
  [{ quick_check: { correct: 1, total: 2, bonus: 1 } }, /must be \{ correct, total \}/],
  [{ quick_check: [1, 2] }, /must be \{ correct, total \}/],
  [Object.fromEntries(Array.from({ length: 13 }, (_, i) => [`s${i}`, { correct: 0, total: 1 }])), /at most 12 steps/],
]) assert.match(stepScoresError(value) ?? '', message, JSON.stringify(value));
assert.equal(overallScore({ a: { correct: 4, total: 5 }, b: { correct: 1, total: 1 } }), 5 / 6);
assert.equal(overallScore({}), null);
// Completion markers are not answers: 5 of 7 questions right stays 5/7,
// not 8/10 with the three 1/1 "seen" markers folded in.
assert.equal(overallScore({ learn: { correct: 1, total: 1 }, read: { correct: 1, total: 1 }, watch_out: { correct: 1, total: 1 }, quick_check: { correct: 5, total: 7 } }), 5 / 7);
assert.equal(overallScore({ learn: { correct: 1, total: 1 }, read: { correct: 1, total: 1 }, watch_out: { correct: 1, total: 1 } }), null, 'markers alone are no score');

// Row updates.
const fresh = { status: 'in_progress', step_scores: {}, best_score: null, attempts: 0, completed_at: null, review_step: 0, next_review_at: null };
let { next, reviewed } = nextProgress(fresh, { status: 'in_progress', step_scores: { learn: { correct: 2, total: 2 } } }, now, days);
assert.deepEqual({ next, reviewed }, { next: { ...fresh, step_scores: { learn: { correct: 2, total: 2 } } }, reviewed: false });
({ next } = nextProgress(fresh, { status: 'completed', step_scores: { quick_check: { correct: 3, total: 4 } } }, now, days));
assert.equal(next.status, 'completed');
assert.equal(next.attempts, 1);
assert.equal(next.best_score, 0.75);
assert.equal(iso(next.completed_at), iso(now));
assert.equal(iso(next.next_review_at), '2026-12-09T10:00:00.000Z');
// Completion is sticky; a worse attempt keeps the best score; no scores keep the stored ones.
const completed = { ...next };
({ next } = nextProgress(completed, { status: 'in_progress' }, addDays(now, 0.1), days));
assert.equal(next.status, 'completed');
assert.deepEqual(next.step_scores, { quick_check: { correct: 3, total: 4 } });
({ next } = nextProgress(completed, { status: 'completed', step_scores: { quick_check: { correct: 1, total: 4 } } }, addDays(now, 0.1), days));
assert.equal(next.best_score, 0.75);
assert.equal(next.attempts, 2);
assert.equal(iso(next.completed_at), iso(now), 'first completion date kept');
assert.equal(next.review_step, 0, 'early completion is practice');
// Scores saved during the attempt count when the completion sends only a status.
({ next } = nextProgress({ ...fresh, step_scores: { quick_check: { correct: 4, total: 5 } } }, { status: 'completed' }, now, days));
assert.equal(next.best_score, 0.8);
assert.deepEqual(next.step_scores, { quick_check: { correct: 4, total: 5 } });
// Best score counts questions only: 5 of 7 right, not 8 of 10 with markers.
({ next } = nextProgress(fresh, { status: 'completed', step_scores: { learn: { correct: 1, total: 1 }, read: { correct: 1, total: 1 }, watch_out: { correct: 1, total: 1 }, quick_check: { correct: 3, total: 4 }, your_turn: { correct: 1, total: 2 }, master_it: { correct: 1, total: 1 } } }, now, days));
assert.equal(next.best_score, 5 / 7);

console.log('review schedule: ok (policy fallback, 1/3/7/14/30 steps, late reviews, step scores, row updates)');
