// FRA-266 presenter: how the Progress summary (GET /api/me/progress/summary)
// reads. Pure functions, no JSX. The server counts; this module owns the
// copy (range labels, tile values and notes, empty states, row tones).
import type { ProgressRange, ProgressSummary, ProgressWeakConcept } from '../types';
import { browserTimeZone } from './streak.presenter';

export type ProgressRangeOption = { value: ProgressRange; label: string };
export type WeakConceptRow = { id: string; title: string; right: number; total: number; tone: 'warm' | 'neutral'; href: string | null };

export const PROGRESS_RANGE_OPTIONS: readonly ProgressRangeOption[] = [
  { value: '7d', label: '7 days' },
  { value: '12w', label: '12 weeks' },
  { value: 'all', label: 'All time' },
];
export const DEFAULT_PROGRESS_RANGE: ProgressRange = '7d';
// Below this share right a concept gets the warm tint (the list itself holds
// concepts under 80 %, the mastery line).
export const WARM_BELOW = 0.5;

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
const percent = (share: number) => `${Math.round(share * 100)}%`;

export function isProgressRange(value: string | null): value is ProgressRange {
  return PROGRESS_RANGE_OPTIONS.some(option => option.value === value);
}

/** API path for the summary of a range, in the learner's time zone. */
export function progressSummaryPath(range: ProgressRange, timeZone: string = browserTimeZone()): string {
  return `/api/me/progress/summary?${new URLSearchParams({ range, tz: timeZone || 'UTC' })}`;
}

/** "last 7 days", "last 12 weeks", "all time". */
export function rangePhrase(range: ProgressRange): string {
  if (range === '7d') return 'last 7 days';
  if (range === '12w') return 'last 12 weeks';
  return 'all time';
}

/** "8 of 15 topics mastered". */
export function topicsNote(summary: Pick<ProgressSummary, 'level' | 'topics_mastered' | 'topics_total'>): string {
  if (!summary.topics_total) return `No ${summary.level} topics yet`;
  return `${summary.topics_mastered} of ${plural(summary.topics_total, 'topic')} mastered`;
}

/** "Best: 11 days". */
export function bestStreakNote(summary: Pick<ProgressSummary, 'streak'>): string {
  return `Best: ${plural(summary.streak.best, 'day')}`;
}

/** "Answers, last 7 days". */
export function answersLabel(range: ProgressRange): string {
  return `Answers, ${rangePhrase(range)}`;
}

/** "74% correct first time". */
export function firstTryNote(summary: Pick<ProgressSummary, 'first_tries' | 'first_try_accuracy'>): string {
  if (!summary.first_tries || summary.first_try_accuracy === null) return 'No first tries yet';
  return `${percent(summary.first_try_accuracy)} correct first time`;
}

/** "14 due". */
export function reviewsValue(summary: Pick<ProgressSummary, 'reviews_due'>): string {
  return `${summary.reviews_due.total} due`;
}

/** "186 learned so far". */
export function learnedNote(summary: Pick<ProgressSummary, 'items_learned'>): string {
  return `${summary.items_learned} learned so far`;
}

/** The heatmap card's title: the range, capped at 12 weeks. */
export function heatmapTitle(range: ProgressRange): string {
  return range === '7d' ? 'Your last 7 days' : 'Your last 12 weeks';
}

/** First day the heatmap shows (the server sends the range's days, at most 12 weeks). */
export function heatmapFrom(summary: Pick<ProgressSummary, 'heatmap' | 'today'>): string {
  return summary.heatmap[0]?.date ?? summary.today;
}

/** The warmest rows are the weakest: under half right. */
export function weakConceptRows(concepts: readonly ProgressWeakConcept[]): WeakConceptRow[] {
  return concepts.map(concept => ({
    id: concept.slug,
    title: concept.title,
    right: concept.right,
    total: concept.total,
    tone: concept.accuracy < WARM_BELOW ? 'warm' : 'neutral',
    href: concept.link,
  }));
}

/** What the concepts card says when it has nothing to list. */
export function weakConceptsEmpty(summary: Pick<ProgressSummary, 'answers' | 'range'>): string {
  if (!summary.answers) return `No answers in the ${rangePhrase(summary.range)}. Concepts you miss most show up here.`;
  return 'Nothing to strengthen here. A concept shows up after 5 answers with under 80% right.';
}
