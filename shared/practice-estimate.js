// FRA-269: a practice-grade NCLC estimate per skill from first-try accuracy
// by item CEFR level. This is an estimate from Franco practice, NOT an exam
// result and NOT an official TCF/TEF/DELF score.
//
// Model (deliberately simple, so it can be explained on screen):
//  1. Walk the CEFR levels from the lowest one the learner has practised
//     (MIN_LEVEL_ATTEMPTS first tries or more) up to C2. A level with fewer
//     first tries is unknown, and the walk stops at the first such gap.
//     Levels below the starting one count as passed: a learner who practises
//     only at their placed level (Practice defaults to it) has command of the
//     easier levels if they show some command of their own. When they show
//     none (credit 0 at the starting level, below), that evidence says
//     nothing about the levels under it, and the estimate stays unknown.
//  2. A level earns credit 0–1 from its first-try accuracy: 0 at or below
//     CREDIT_FLOOR (a four-option guess is right 25% of the time, so 50% shows
//     no real command), 1 at or above CREDIT_FULL. The walk also stops at the
//     first level that is not fully credited.
//  3. Position p = total credit (0–6). Level k (A1 = 1) starts at p = k − 1.
//  4. p becomes a TCF-equivalent score on FEI's published CEFR bands: the
//     100–699 scale for listening and reading (A1 100–199 … C2 600–699) and the
//     /20 scale for writing and speaking (A2 2–5, B1 6–9, B2 10–13, C1 14–17,
//     C2 18–20; checked in docs/seo/evidence/phase2/source-verification.json).
//  5. That score maps to NCLC with IRCC's TCF Canada chart (shared/nclc.js).
//
// The range comes from running steps 2–5 at the lower and upper Wilson bounds
// (80%) of each level's accuracy. A small sample gives a wide range and
// confidence 'low'.
import { nclcFromScore } from './nclc.js';

export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
export const MIN_LEVEL_ATTEMPTS = 3;
export const CREDIT_FLOOR = 0.5;
export const CREDIT_FULL = 0.75;
// Fewer first tries than this in a skill is a small sample: confidence 'low'.
export const SMALL_SAMPLE_ATTEMPTS = 40;
// z for a two-sided 80% interval.
const WILSON_Z = 1.2816;
const SCALE_20_SKILLS = ['ecrire', 'parler'];

/** Wilson score interval for `correct` of `attempts`; [0, 1] when there are no attempts. */
export function wilsonInterval(correct, attempts, z = WILSON_Z) {
  if (!(attempts > 0)) return [0, 1];
  const p = Math.min(1, Math.max(0, correct / attempts));
  const z2 = z * z;
  const denominator = 1 + z2 / attempts;
  const centre = p + z2 / (2 * attempts);
  const margin = z * Math.sqrt((p * (1 - p)) / attempts + z2 / (4 * attempts * attempts));
  return [Math.max(0, (centre - margin) / denominator), Math.min(1, (centre + margin) / denominator)];
}

/** Credit 0–1 a level earns from first-try accuracy. */
export function levelCredit(accuracy) {
  return Math.min(1, Math.max(0, (accuracy - CREDIT_FLOOR) / (CREDIT_FULL - CREDIT_FLOOR)));
}

/** Index in CEFR_LEVELS of the lowest level with enough first tries to judge, or -1. */
export function firstJudgedLevel(byLevel) {
  return CEFR_LEVELS.findIndex(level => (byLevel?.[level]?.attempts ?? 0) >= MIN_LEVEL_ATTEMPTS);
}

/**
 * Position 0–6 from per-level totals ({ A1: { attempts, correct }, … }) and an
 * accuracy picker. Levels below the lowest practised one count as passed.
 */
export function levelPosition(byLevel, pickAccuracy) {
  const start = firstJudgedLevel(byLevel);
  if (start < 0) return 0;
  let position = start;
  for (const level of CEFR_LEVELS.slice(start)) {
    const { attempts = 0, correct = 0 } = byLevel?.[level] ?? {};
    if (attempts < MIN_LEVEL_ATTEMPTS) break;
    const credit = levelCredit(pickAccuracy(correct, attempts));
    position += credit;
    if (credit < 1) break;
  }
  return position;
}

/** TCF-equivalent score for a position: 100–699 for listening and reading, 0–20 for writing and speaking. */
export function positionToScore(skill, position) {
  const p = Math.min(6, Math.max(0, position));
  if (SCALE_20_SKILLS.includes(skill)) return Math.max(0, Math.min(20, Math.round(2 + 4 * (p - 1))));
  return Math.min(699, Math.round(100 + 100 * p));
}

function sampleSize(byLevel) {
  return CEFR_LEVELS.reduce((sum, level) => sum + (byLevel?.[level]?.attempts ?? 0), 0);
}

/**
 * Estimate for one skill from first tries by CEFR level, or null when no
 * level has enough first tries to judge, or when the lowest practised level
 * is above A1 and earns no credit (nothing then says where below it the
 * learner stands).
 * Returns { low, high, point, confidence, attempts } where low/high/point are
 * 4–10 or 'below_4', and confidence is 'low' on a small sample, else 'fair'.
 */
export function estimateSkill(skill, byLevel) {
  const start = firstJudgedLevel(byLevel);
  if (start < 0) return null;
  if (start > 0) {
    const { attempts, correct = 0 } = byLevel[CEFR_LEVELS[start]];
    if (levelCredit(correct / attempts) === 0) return null;
  }
  const band = pick => nclcFromScore('tcf_canada', skill, positionToScore(skill, levelPosition(byLevel, pick)));
  const point = band((correct, attempts) => correct / attempts);
  const lower = band((correct, attempts) => wilsonInterval(correct, attempts)[0]);
  const upper = band((correct, attempts) => wilsonInterval(correct, attempts)[1]);
  // Position, score and NCLC all rise with accuracy, so lower ≤ point ≤ upper.
  const attempts = sampleSize(byLevel);
  return { low: lower, high: upper, point, confidence: attempts < SMALL_SAMPLE_ATTEMPTS ? 'low' : 'fair', attempts };
}
