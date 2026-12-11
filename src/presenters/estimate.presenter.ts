// FRA-269 presenter: how practice-grade NCLC estimates read, on Today (exam)
// and in the Exam hub. Pure functions, no JSX. Every line of estimate copy
// says "practice-grade, not official"; the numbers come from the server
// (shared/practice-estimate.js).
import type { NclcBand, NclcEstimates, NclcSkillEstimate, TodayExam } from '../types';
import type { SkillEstimateItem } from '../components/ui/SkillEstimate';

/** The words that must sit with every estimate. */
export const PRACTICE_GRADE = 'practice-grade, not official';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Position on the SkillEstimate scale: 3 is "below NCLC 4", then 4–10. */
export function bandPosition(band: NclcBand): number {
  return band === 'below_4' ? 3 : band;
}

/** "NCLC 6" or "Below NCLC 4". */
export function bandLabel(band: NclcBand): string {
  return band === 'below_4' ? 'Below NCLC 4' : `NCLC ${band}`;
}

/** "NCLC 6", "NCLC 5–7", "Below NCLC 4", "Up to NCLC 5" (range reaches under NCLC 4); empty copy with no estimate. */
export function estimateLabel(estimate: Pick<NclcSkillEstimate, 'low' | 'high'>): string {
  const { low, high } = estimate;
  if (low === null || high === null) return 'Not enough practice yet';
  if (low === high) return bandLabel(low);
  if (low === 'below_4') return `Up to NCLC ${high}`;
  return `NCLC ${low}–${high}`;
}

/** "42 first tries in 90 days · low confidence, small sample". */
export function estimateNote(estimate: Pick<NclcSkillEstimate, 'attempts' | 'confidence'>, windowDays: number): string {
  const tries = `${estimate.attempts} first ${estimate.attempts === 1 ? 'try' : 'tries'} in ${windowDays} days`;
  return estimate.confidence === 'low' ? `${tries} · low confidence, small sample` : tries;
}

/** The SkillEstimate rows, in exam section order. */
export function estimateItems(estimates: NclcEstimates): SkillEstimateItem[] {
  return estimates.skills.map(skill => ({
    id: skill.skill,
    label: skill.label,
    low: skill.low === null ? null : bandPosition(skill.low),
    high: skill.high === null ? null : bandPosition(skill.high),
    point: skill.point === null ? null : bandPosition(skill.point),
    valueLabel: estimateLabel(skill),
    // With no estimate the value line already says so.
    note: skill.low === null ? undefined : estimateNote(skill, estimates.window_days),
  }));
}

/** "9 December 2026" from "2026-12-09". */
function checkedDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  const name = MONTHS[month - 1];
  return name ? `${day} ${name} ${year}` : iso;
}

/** Where the numbers come from, for the caption under the bars. */
export function estimateSourceLine(estimates: NclcEstimates): string {
  return `From your first tries, mapped on the TCF Canada scale with IRCC's equivalency tables (checked ${checkedDate(estimates.source.checked)}).`;
}

/** The learner's NCLC goal on the SkillEstimate scale; null for a CEFR (DELF) goal or none. */
export function targetPosition(exam: Pick<TodayExam, 'target_score' | 'target_scale'>): number | null {
  const { target_score: score, target_scale: scale } = exam;
  return scale === 'nclc' && score !== null && score >= 4 && score <= 10 ? score : null;
}

/** Heading meta, shared by both screens: "Estimated NCLC · practice-grade, not official". */
export const ESTIMATE_META = `Estimated NCLC · ${PRACTICE_GRADE}`;
