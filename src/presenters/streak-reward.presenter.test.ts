// FRA-292: streak reward display logic and the reward channel. Run with tsx (in npm test).
import assert from 'node:assert/strict';
import type { StreakReward } from '../types';
import { claimRecentStreakReward, emitStreakReward, FLAME_WINDOW_MS, isStreakReward, onStreakReward, resetStreakEvents } from '../api/streak-events';
import { celebrationCopy, celebrationKey, confettiCount, dayLabel, freezeLine, rewardMoment, rewardNote, toastTitle } from './streak-reward.presenter';

const week = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((label, index) => ({
  date: `2026-12-${String(7 + index).padStart(2, '0')}`, label, active: index <= 3, today: index === 3, future: index > 3,
}));
const base: StreakReward = {
  current: 4, best: 4, studied_today: true, extended_today: true, milestone: null, freeze_used: false,
  freezes: 0, source: 'practice', finish: false, today: '2026-12-10', week,
};

// rewardMoment: a finish celebrates once a day; an answer that lights the day toasts.
assert.equal(rewardMoment({ ...base, finish: true, source: 'lesson' }, false), 'celebrate');
assert.equal(rewardMoment({ ...base, finish: true, source: 'lesson' }, true), 'toast', 'second finish of a lit day still toasts the day it lit');
assert.equal(rewardMoment({ ...base, finish: true, extended_today: false }, true), null);
assert.equal(rewardMoment(base, false), 'toast');
assert.equal(rewardMoment({ ...base, extended_today: false }, false), null, 'later answers stay quiet');

// Copy.
assert.equal(dayLabel(1), '1-day streak'); assert.equal(dayLabel(12), '12-day streak');
assert.equal(celebrationCopy('lesson').title, 'Lesson complete!');
assert.equal(celebrationCopy('story').title, 'Story finished!');
assert.equal(celebrationCopy('practice').title, 'Nice work!', 'unknown finish sources fall back');
assert.equal(toastTitle({ ...base, current: 1 }), 'Day 1 — streak started');
assert.equal(toastTitle(base), 'Day 4 — streak lit');
assert.equal(toastTitle({ ...base, current: 7, milestone: 7 }), '7-day milestone!');
assert.equal(rewardNote(base), null);
assert.equal(rewardNote({ ...base, freeze_used: true }), 'A streak freeze covered yesterday.');
assert.equal(rewardNote({ ...base, milestone: 30 }), '30 days in a row. Chapeau !');
assert.equal(freezeLine(0), 'Every 7 days you study earns a streak freeze.');
assert.equal(freezeLine(1), '1 streak freeze banked'); assert.equal(freezeLine(2), '2 streak freezes banked');
assert.equal(confettiCount(base), 24); assert.equal(confettiCount({ ...base, milestone: 7 }), 48);
assert.equal(celebrationKey('user-1', '2026-12-10'), 'franco-streak-celebration:user-1:2026-12-10');
assert.notEqual(celebrationKey('user-1', '2026-12-10'), celebrationKey('user-2', '2026-12-10'), 'each learner has their own daily gate');

// isStreakReward: the response guard.
assert.equal(isStreakReward(JSON.parse(JSON.stringify(base))), true);
assert.equal(isStreakReward(undefined), false);
assert.equal(isStreakReward({ ...JSON.parse(JSON.stringify(base)), source: 'words' }), false, 'unknown sources are rejected');
assert.equal(isStreakReward({ ...JSON.parse(JSON.stringify(base)), week: [{ date: 'x' }] }), false);

// Channel: listeners hear every reward; the flame is claimed once, only while fresh.
resetStreakEvents();
const heard: number[] = [];
const off = onStreakReward((reward) => heard.push(reward.current));
emitStreakReward(base, 1000);
assert.deepEqual(heard, [4]);
assert.equal(claimRecentStreakReward(1000 + FLAME_WINDOW_MS)?.current, 4);
assert.equal(claimRecentStreakReward(1001 + FLAME_WINDOW_MS), null, 'claimed once');
emitStreakReward(base, 5000);
assert.equal(claimRecentStreakReward(5001 + FLAME_WINDOW_MS), null, 'stale rewards are not claimed');
off(); emitStreakReward(base, 9000); assert.deepEqual(heard, [4, 4]);
resetStreakEvents();
assert.equal(claimRecentStreakReward(9000), null);

console.log('streak reward presenter checks passed');
