// FRA-265: Play page display logic.
import assert from 'node:assert/strict';
import type { PuzzleRun, PuzzleSummary } from '../types';
import {
  EXPEDITION_ENCOUNTERS, EXPEDITION_PLACES, RUSH_LIVES, RUSH_MINUTES, comboMultiplier, expeditionPlace, expeditionRunState, personalBests,
  pointsLabel, raceCodeProblem, rushBest, rushLivesLabel, rushMinutesLabel, rushModeNote, rushOptionValue,
} from './play.presenter';

// Places: ten stops, clamped at both ends.
assert.equal(EXPEDITION_ENCOUNTERS, 10);
assert.equal(expeditionPlace(0), 'Trailhead');
assert.equal(expeditionPlace(6), 'Bridge');
assert.equal(expeditionPlace(9), 'Summit');
assert.equal(expeditionPlace(14), 'Summit', 'past the end');
assert.equal(expeditionPlace(-1), 'Trailhead');
assert.equal(EXPEDITION_PLACES[6], 'Bridge');

// Combo multiplier: ×2 from three in a row, ×3 from five (the run screen's rule).
assert.deepEqual([0, 2, 3, 4, 5, 9].map(comboMultiplier), [1, 1, 2, 2, 3, 3]);

const run = (over: Partial<PuzzleRun>): PuzzleRun => ({
  id: 'r1', game: 'french_expedition', combo: 0, best_combo: 0, expedition: null, lives: 3, lives_left: 3, minutes: null, score: 0, answered: 0,
  started_at: '2026-12-08T10:00:00Z', server_now: '2026-12-08T10:05:00Z', expires_at: null, ended_at: null, status: 'active', end_reason: null,
  ...over,
});
const progress = (step: number, combo: number): PuzzleRun['expedition'] => ({
  step, phase: 'fork', route: 'easy', reward: 1, combo, wager: false, provisions: { loupe: 1, second_chance: 1, dictionary: 1 },
  bounties: [], misses: [], bountiesCleared: 0, bossesBeaten: 0, trail: [],
});

// The hero's run state: encounter 7 of 10 at the Bridge, with the expedition's own combo.
assert.deepEqual(expeditionRunState(run({ expedition: progress(6, 3), lives_left: 2, score: 28 })), {
  encounter: 7, total: 10, place: 'Bridge', heading: 'Encounter 7 of 10 · The Bridge', livesLeft: 2, lives: 3, combo: 'Combo ×2', points: '28 pts',
});
const early = expeditionRunState(run({ expedition: progress(0, 1), score: 1 }));
assert.equal(early.combo, null, 'no multiplier, no combo line');
assert.equal(early.points, '1 pt');
assert.equal(early.heading, 'Encounter 1 of 10 · The Trailhead');
assert.equal(expeditionRunState(run({ expedition: null })).encounter, 1, 'a run without progress starts at the trailhead');
assert.equal(expeditionRunState(run({ expedition: progress(12, 0) })).encounter, 10, 'clamped to the summit');
assert.equal(pointsLabel(0), '0 pts');

// Rush rules.
assert.deepEqual(RUSH_LIVES.map(rushLivesLabel), ['1 life', '3 lives', '5 lives']);
assert.deepEqual(RUSH_MINUTES.map(rushMinutesLabel), ['3 min', '5 min', 'No clock']);
assert.deepEqual([...RUSH_LIVES, ...RUSH_MINUTES].map(rushOptionValue), ['1', '3', '5', '3', '5', 'none']);
assert.match(rushModeNote(1), /^Sudden death/);
assert.match(rushModeNote(3), /^Classic/);
assert.match(rushModeNote(5), /^Room to learn/);
const records: PuzzleSummary['records'] = [{ lives: 3, minutes: 5, best: 34 }, { lives: 1, minutes: null, best: 12 }];
assert.equal(rushBest(records, 3, 5), 34);
assert.equal(rushBest(records, 1, null), 12, 'no clock matches null minutes');
assert.equal(rushBest(records, 1, 3), null, 'never played with these rules');

// Personal bests: a dash for a game never played.
const summary: PuzzleSummary = { best: 34, active: null, records, verb_best: 0, verb_active: null, expedition_best: 46, expedition_active: null };
assert.deepEqual(personalBests(summary), [
  { game: 'rush', label: 'French Rush', value: '34' },
  { game: 'sprint', label: 'Verb Sprint', value: '—' },
  { game: 'expedition', label: 'Expedition', value: '46 pts' },
]);

// Race codes: 8 letters and digits, case kept; anything else is caught before a request.
assert.equal(raceCodeProblem('4kX9qZ2m'), null);
assert.equal(raceCodeProblem('  4kX9qZ2m  '), null, 'surrounding spaces are trimmed by the caller too');
assert.equal(raceCodeProblem(''), 'Enter the room code your friend sent.');
assert.equal(raceCodeProblem('   '), 'Enter the room code your friend sent.');
assert.equal(raceCodeProblem('4KX9'), 'Room codes are 8 letters and numbers.');
assert.equal(raceCodeProblem('4kX9-qZ2'), 'Room codes are 8 letters and numbers.');

console.log('play presenter: places, combo, run state, rush rules, bests, race codes passed.');
