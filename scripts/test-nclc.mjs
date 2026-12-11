// FRA-269: section score → NCLC (shared/nclc.js) and the practice-grade
// estimate (shared/practice-estimate.js).
//
// The edge table below is typed out separately from the module, from IRCC's
// "Language test equivalency charts" as checked on 2026-12-09 (TEF: chart A,
// "tests taken before September 30, 2019"; TCF Canada: the single chart).
// Every band is tested at its first score, its last score, and the scores
// just outside it.
import assert from 'node:assert/strict';
import {
  NCLC_EXAMS, NCLC_SKILLS, NCLC_SOURCE, nclc4MinScore, nclcFromScore, nclcMaxScore, nclcRows,
} from '../shared/nclc.js';
import {
  CEFR_LEVELS, MIN_LEVEL_ATTEMPTS, SMALL_SAMPLE_ATTEMPTS, estimateSkill, levelCredit, levelPosition, positionToScore, wilsonInterval,
} from '../shared/practice-estimate.js';

// exam → skill → [[nclc, first score, last score], …] from NCLC 4 up.
const IRCC = {
  tcf_canada: {
    lire: [[4, 342, 374], [5, 375, 405], [6, 406, 452], [7, 453, 498], [8, 499, 523], [9, 524, 548], [10, 549, 699]],
    ecrire: [[4, 4, 5], [5, 6, 6], [6, 7, 9], [7, 10, 11], [8, 12, 13], [9, 14, 15], [10, 16, 20]],
    ecouter: [[4, 331, 368], [5, 369, 397], [6, 398, 457], [7, 458, 502], [8, 503, 522], [9, 523, 548], [10, 549, 699]],
    parler: [[4, 4, 5], [5, 6, 6], [6, 7, 9], [7, 10, 11], [8, 12, 13], [9, 14, 15], [10, 16, 20]],
  },
  tef_canada: {
    lire: [[4, 121, 150], [5, 151, 180], [6, 181, 206], [7, 207, 232], [8, 233, 247], [9, 248, 262], [10, 263, 300]],
    ecrire: [[4, 181, 225], [5, 226, 270], [6, 271, 309], [7, 310, 348], [8, 349, 370], [9, 371, 392], [10, 393, 450]],
    ecouter: [[4, 145, 180], [5, 181, 216], [6, 217, 248], [7, 249, 279], [8, 280, 297], [9, 298, 315], [10, 316, 360]],
    parler: [[4, 181, 225], [5, 226, 270], [6, 271, 309], [7, 310, 348], [8, 349, 370], [9, 371, 392], [10, 393, 450]],
  },
};

assert.deepEqual([...NCLC_EXAMS].sort(), ['tcf_canada', 'tef_canada']);
assert.deepEqual([...NCLC_SKILLS], ['ecouter', 'lire', 'ecrire', 'parler']);

// Every band edge, both exams, all four skills.
let edges = 0;
for (const [exam, skills] of Object.entries(IRCC)) {
  for (const [skill, bands] of Object.entries(skills)) {
    bands.forEach(([nclc, min, max], index) => {
      const where = `${exam} ${skill} NCLC ${nclc}`;
      assert.equal(nclcFromScore(exam, skill, min), nclc, `${where}: first score ${min}`);
      assert.equal(nclcFromScore(exam, skill, max), nclc, `${where}: last score ${max}`);
      assert.equal(nclcFromScore(exam, skill, Math.round((min + max) / 2)), nclc, `${where}: middle`);
      // Just below the band: the band underneath, or "below NCLC 4" under the NCLC 4 row.
      assert.equal(nclcFromScore(exam, skill, min - 1), index === 0 ? 'below_4' : bands[index - 1][0], `${where}: ${min - 1}`);
      // Just above: the band on top, or outside the chart above NCLC 10.
      assert.equal(nclcFromScore(exam, skill, max + 1), index === bands.length - 1 ? null : bands[index + 1][0], `${where}: ${max + 1}`);
      edges += 5;
    });
    // The module's own table is the same table.
    assert.deepEqual(nclcRows(exam, skill).reverse(), bands, `${exam} ${skill} rows`);
    // The NCLC 4 floor and NCLC 10 ceiling, the two boundaries learners care most about.
    assert.equal(nclc4MinScore(exam, skill), bands[0][1]);
    assert.equal(nclcMaxScore(exam, skill), bands[6][2]);
    assert.equal(nclcFromScore(exam, skill, bands[0][1]), 4, `${exam} ${skill}: lowest NCLC 4 score`);
    assert.equal(nclcFromScore(exam, skill, bands[0][1] - 1), 'below_4', `${exam} ${skill}: just under NCLC 4`);
    assert.equal(nclcFromScore(exam, skill, bands[6][1]), 10, `${exam} ${skill}: lowest NCLC 10 score`);
    assert.equal(nclcFromScore(exam, skill, bands[6][1] - 1), 9, `${exam} ${skill}: just under NCLC 10`);
    assert.equal(nclcFromScore(exam, skill, 0), 'below_4', `${exam} ${skill}: zero is a valid score below NCLC 4`);
    // Bands are contiguous: every whole score in range maps to exactly one level, never a gap.
    for (let score = 0; score <= bands[6][2]; score++) assert.notEqual(nclcFromScore(exam, skill, score), null, `${exam} ${skill} ${score}`);
  }
}
assert.equal(edges, 2 * 4 * 7 * 5);

// Never guessed: unknown exam or skill, fractions, negatives, NaN, strings, DELF.
for (const bad of [[ 'tcf_canada', 'lire', -1 ], [ 'tcf_canada', 'lire', 700 ], [ 'tcf_canada', 'lire', 400.5 ], [ 'tcf_canada', 'lire', NaN ],
  [ 'tcf_canada', 'lire', '400' ], [ 'tcf_canada', 'lire', null ], [ 'tcf_canada', 'ecrire', 21 ], [ 'tef_canada', 'lire', 301 ],
  [ 'tef_canada', 'ecrire', 451 ], [ 'delf_dalf', 'lire', 400 ], [ 'tcf_canada', 'listening', 400 ], [ undefined, 'lire', 400 ]]) {
  assert.equal(nclcFromScore(...bad), null, JSON.stringify(bad));
}
assert.equal(nclcRows('delf_dalf', 'lire'), null);
assert.equal(nclcMaxScore('tcf_canada', 'nope'), null);
// A caller mutating the returned rows can't change the table.
nclcRows('tcf_canada', 'lire')[0][1] = 0;
assert.equal(nclcFromScore('tcf_canada', 'lire', 350), 4, 'the table was not changed through the copy');
// TEF and TCF differ: the same number is a different level on each chart (guards a chart mix-up).
assert.equal(nclcFromScore('tef_canada', 'lire', 300), 10);
assert.equal(nclcFromScore('tcf_canada', 'lire', 300), 'below_4');
// The /699 TEF charts (B, C) are not Express Entry compatible and are not in the module: TEF reading 500 is off chart A.
assert.equal(nclcFromScore('tef_canada', 'lire', 500), null);

// Source citation shown next to every estimate.
assert.equal(NCLC_SOURCE.checked, '2026-12-09');
assert.match(NCLC_SOURCE.url, /^https:\/\/www\.canada\.ca\/en\/immigration-refugees-citizenship\/.+language-requirements\.html$/);
assert.throws(() => { 'use strict'; NCLC_SOURCE.checked = 'x'; }, TypeError);

// ---- Practice-grade estimate ----

// Wilson interval: contains the point value, tightens with more attempts, no attempts = unknown.
assert.deepEqual(wilsonInterval(0, 0), [0, 1]);
{
  const [low10, high10] = wilsonInterval(7, 10);
  const [low100, high100] = wilsonInterval(70, 100);
  assert.ok(low10 < 0.7 && 0.7 < high10 && low100 < 0.7 && 0.7 < high100);
  assert.ok(high100 - low100 < high10 - low10, 'more attempts, narrower range');
  assert.deepEqual(wilsonInterval(10, 10).map(v => v <= 1 && v >= 0), [true, true]);
}

// Credit per level: nothing at a guess-level 50% or below, full from 75%, linear between.
assert.equal(levelCredit(0), 0);
assert.equal(levelCredit(0.5), 0);
assert.equal(levelCredit(0.625), 0.5);
assert.equal(levelCredit(0.75), 1);
assert.equal(levelCredit(1), 1);

// Position: stops at an unknown level and at the first level not fully credited.
const full = attempts => ({ attempts, correct: attempts });
const rate = (attempts, correct) => ({ attempts, correct });
const exact = (correct, attempts) => correct / attempts;
assert.equal(levelPosition({}, exact), 0);
assert.equal(levelPosition({ A1: full(10), A2: full(10), B1: full(10) }, exact), 3);
assert.equal(levelPosition({ A1: full(10), A2: rate(10, 5), B1: full(10) }, exact), 1, 'a failed A2 stops the walk');
assert.equal(levelPosition({ A1: full(10), A2: rate(MIN_LEVEL_ATTEMPTS - 1, MIN_LEVEL_ATTEMPTS - 1), B1: full(10) }, exact), 1, 'an unpractised level stops the walk');
assert.equal(levelPosition({ A1: full(10), A2: rate(8, 5) }, exact), 1.5, 'A2 at 62.5% is half credit');
assert.equal(levelPosition(Object.fromEntries(CEFR_LEVELS.map(level => [level, full(10)])), exact), 6);
// Practised only above A1: the levels below count as passed.
assert.equal(levelPosition({ B1: full(10) }, exact), 3, 'B1 only: A1 and A2 count as passed');
assert.equal(levelPosition({ A1: full(MIN_LEVEL_ATTEMPTS - 1), B1: rate(8, 5) }, exact), 2.5, 'too few A1 tries is unpractised, not a stop below B1');
assert.equal(levelPosition({ B1: full(10), C1: full(10) }, exact), 3, 'a gap after the start still stops the walk');

// Score: each CEFR level starts on FEI's band start (listening/reading 100–699; writing/speaking /20).
for (const skill of ['ecouter', 'lire']) {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(p => positionToScore(skill, p)), [100, 200, 300, 400, 500, 600, 699], skill);
}
for (const skill of ['ecrire', 'parler']) {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(p => positionToScore(skill, p)), [0, 2, 6, 10, 14, 18, 20], skill);
}
assert.equal(positionToScore('lire', 99), 699);
assert.equal(positionToScore('parler', -3), 0);

// estimateSkill: nothing to judge → null; otherwise a range ordered low ≤ point ≤ high.
const NCLC_ORDER = ['below_4', 4, 5, 6, 7, 8, 9, 10];
const rank = band => NCLC_ORDER.indexOf(band);
assert.equal(estimateSkill('lire', undefined), null);
assert.equal(estimateSkill('lire', {}), null);
assert.equal(estimateSkill('lire', { A1: full(MIN_LEVEL_ATTEMPTS - 1) }), null);
// Strong through B1, nothing above: B2 entry, NCLC 6 on TCF listening, confident with 60 first tries.
let result = estimateSkill('ecouter', { A1: full(20), A2: full(20), B1: full(20) });
assert.deepEqual(result, { low: 6, high: 6, point: 6, confidence: 'fair', attempts: 60 });
// The same performance on a small sample: same point, low confidence.
result = estimateSkill('ecouter', { A1: full(5), A2: full(5), B1: full(5) });
assert.equal(result.point, 6);
assert.equal(result.confidence, 'low');
assert.equal(result.attempts, 15);
assert.ok(rank(result.low) <= rank(result.point) && rank(result.point) <= rank(result.high));
// Confidence flips at the small-sample threshold.
assert.equal(estimateSkill('lire', { A1: full(SMALL_SAMPLE_ATTEMPTS - 1) }).confidence, 'low');
assert.equal(estimateSkill('lire', { A1: full(SMALL_SAMPLE_ATTEMPTS) }).confidence, 'fair');
// Early levels only: a valid score under NCLC 4, not an invented level.
assert.deepEqual(estimateSkill('lire', { A1: full(30) }), { low: 'below_4', high: 'below_4', point: 'below_4', confidence: 'low', attempts: 30 });
// A thin sample at a deciding level widens the range; plenty of data narrows it.
const thin = estimateSkill('lire', { A1: full(20), A2: full(20), B1: full(20), B2: rate(4, 3) });
const thick = estimateSkill('lire', { A1: full(20), A2: full(20), B1: full(20), B2: rate(80, 60) });
assert.ok(rank(thin.high) - rank(thin.low) >= rank(thick.high) - rank(thick.low), 'thin sample, range at least as wide');
assert.ok(rank(thin.high) > rank(thin.low), 'four B2 tries leave a real range');
// Writing/speaking are scored on the /20 scale.
assert.equal(estimateSkill('parler', { A1: full(20), A2: full(20), B1: full(20) }).point, 7, 'position 3 is 10/20, NCLC 7');

// Evidence only above A1 (a learner practising at their placed level).
const b2Only = estimateSkill('lire', { B2: full(60) });
assert.deepEqual(b2Only, { low: 8, high: 8, point: 8, confidence: 'fair', attempts: 60 }, 'perfect B2 is not below NCLC 4');
assert.equal(b2Only.point, estimateSkill('lire', { A1: full(20), A2: full(20), B1: full(20), B2: full(60) }).point, 'B2 only matches B2 with the levels below practised');
assert.equal(b2Only.attempts, 60);
assert.equal(estimateSkill('lire', { B2: rate(60, 30) }), null, 'no command at the only practised level says nothing about the levels below');
assert.equal(estimateSkill('lire', { A1: rate(60, 30) }).point, 'below_4', 'from A1 a failed level is a real below-4');
const b1Partial = estimateSkill('ecouter', { B1: rate(40, 26) });
assert.ok(rank(b1Partial.low) <= rank(b1Partial.point) && rank(b1Partial.point) <= rank(b1Partial.high), 'B1 only: ordered range');
// More right never lowers the estimate (every skill, a sweep of accuracies at the deciding level).
for (const skill of NCLC_SKILLS) {
  let last = -1;
  for (let correct = 0; correct <= 20; correct++) {
    const estimate = estimateSkill(skill, { A1: full(20), A2: full(20), B1: full(20), B2: rate(20, correct), C1: rate(20, correct) });
    const bands = [rank(estimate.low), rank(estimate.point), rank(estimate.high)];
    assert.ok(bands[0] <= bands[1] && bands[1] <= bands[2], `${skill} ${correct}: ordered`);
    assert.ok(bands[1] >= last, `${skill} ${correct}: monotone`);
    last = bands[1];
  }
}

console.log('nclc: ok');
