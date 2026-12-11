// FRA-269: estimate copy. Run with tsx (see test:chain).
import assert from 'node:assert/strict';
import type { NclcEstimates, NclcSkillEstimate } from '../types';
import {
  ESTIMATE_META, PRACTICE_GRADE, bandLabel, bandPosition, estimateItems, estimateLabel, estimateNote, estimateSourceLine, targetPosition,
} from './estimate.presenter';

const skill = (patch: Partial<NclcSkillEstimate>): NclcSkillEstimate => ({ skill: 'ecouter', label: 'Listening', low: 5, high: 7, point: 6, confidence: 'fair', attempts: 60, ...patch });
const estimates: NclcEstimates = {
  basis: 'tcf_canada',
  source: { label: 'IRCC language test equivalency charts', url: 'https://example.test/ircc', checked: '2026-12-09' },
  window_days: 90,
  skills: [skill({}), skill({ skill: 'lire', label: 'Reading', low: 'below_4', high: 4, point: 'below_4', confidence: 'low', attempts: 12 }), skill({ skill: 'ecrire', label: 'Writing', low: null, high: null, point: null, confidence: 'low', attempts: 0 })],
};

assert.equal(ESTIMATE_META, 'Estimated NCLC · practice-grade, not official');
assert.equal(PRACTICE_GRADE, 'practice-grade, not official');

assert.equal(bandPosition('below_4'), 3);
assert.equal(bandPosition(10), 10);
assert.equal(bandLabel('below_4'), 'Below NCLC 4');
assert.equal(bandLabel(7), 'NCLC 7');

// Range copy: one level, a span, an open bottom, nothing yet.
assert.equal(estimateLabel({ low: 6, high: 6 }), 'NCLC 6');
assert.equal(estimateLabel({ low: 5, high: 7 }), 'NCLC 5–7');
assert.equal(estimateLabel({ low: 'below_4', high: 'below_4' }), 'Below NCLC 4');
assert.equal(estimateLabel({ low: 'below_4', high: 5 }), 'Up to NCLC 5');
assert.equal(estimateLabel({ low: null, high: null }), 'Not enough practice yet');

// Notes: sample size and confidence, singular.
assert.equal(estimateNote({ attempts: 60, confidence: 'fair' }, 90), '60 first tries in 90 days');
assert.equal(estimateNote({ attempts: 12, confidence: 'low' }, 90), '12 first tries in 90 days · low confidence, small sample');
assert.equal(estimateNote({ attempts: 1, confidence: 'low' }, 90), '1 first try in 90 days · low confidence, small sample');

// Items keep the server's section order and carry the scale positions.
const items = estimateItems(estimates);
assert.deepEqual(items.map(item => [item.id, item.low, item.high, item.valueLabel]), [
  ['ecouter', 5, 7, 'NCLC 5–7'], ['lire', 3, 4, 'Up to NCLC 4'], ['ecrire', null, null, 'Not enough practice yet'],
]);
assert.deepEqual(items.map(item => item.note === undefined), [false, false, true], 'no note when there is no estimate');
assert.deepEqual(items.map(item => item.point), [6, 3, null], 'the best guess rides along on the scale');

assert.equal(estimateSourceLine(estimates), "From your first tries, mapped on the TCF Canada scale with IRCC's equivalency tables (checked 9 December 2026).");

// Target: NCLC goals only, within the chart.
assert.equal(targetPosition({ target_score: 7, target_scale: 'nclc' }), 7);
assert.equal(targetPosition({ target_score: 3, target_scale: 'nclc' }), null);
assert.equal(targetPosition({ target_score: 11, target_scale: 'nclc' }), null);
assert.equal(targetPosition({ target_score: 4, target_scale: 'cefr' }), null);
assert.equal(targetPosition({ target_score: null, target_scale: null }), null);

console.log('estimate.presenter: ok');
