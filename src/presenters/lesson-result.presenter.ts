// FRA-256 presenter: the lesson results screen ("Lesson done", board 5f).
// Turns the lesson's step scores, the saved review schedule (FRA-247) and the
// topic's progress into display rows. Pure functions only — no JSX, no hooks.
import { lessonRemainingMinutes } from '../../shared/lesson-steps.js';
import type { CefrLevel, LearnProgressRow, LearnTopicCard, LessonStepScores } from '../types';
import type { PlayerStep } from './lesson-player.presenter';
import { lessonTitle } from './path.presenter';

export type ResultScore = { label: string; value: string; note: string };
export type ReviewRowState = 'done' | 'next' | 'later';
export type ReviewRow = { label: string; detail: string; state: ReviewRowState };
export type ReviewSummary = { title: string; lede: string; items: ReviewRow[] };
// What the save returned: the row's schedule, and whether this completion
// counted as a due review.
export type SavedSchedule = Pick<LearnProgressRow, 'review_step' | 'next_review_at' | 'attempts'> & { reviewDays: readonly number[]; reviewed: boolean };
export type ResultLessonState = 'done' | 'current' | 'next' | 'todo';
export type ResultLesson = { id: string; title: string; state: ResultLessonState; stateLabel: string };
export type NextLesson = {
  level: CefrLevel;
  slug: string;
  subtopicId: string;
  title: string;
  topicTitle: string;
  // The next lesson is in the topic just studied (else the next topic's first).
  sameTopic: boolean;
  minutes: number;
};
export type LevelCards = { level: CefrLevel; cards: readonly LearnTopicCard[] };

const DAY = 86_400_000;

// "1st", "2nd", "3rd", "4th", "11th", "22nd"
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

// "Lesson 2 of 5 complete"
export function resultEyebrow(position: number, count: number): string {
  return position > 0 && count > 1 ? `Lesson ${position} of ${count} complete` : 'Lesson complete';
}

// "Wishes: done."
export function resultTitle(subtopicTitle: string): string {
  return `${lessonTitle(subtopicTitle.trim())}: done.`;
}

// The lesson's outcome ("I can recognise and use wishes in French.") said
// back to the learner: "You can now recognise and use wishes in French."
// Empty when the outcome isn't an "I can" statement.
export function resultLine(outcome: string): string {
  const match = /^I can\s+(.+)$/i.exec(outcome.trim());
  return match ? `You can now ${match[1]}` : '';
}

// One tile per step with questions (Quick check, Your turn, Master it),
// scored on first tries.
export function resultScores(steps: readonly PlayerStep[], scores: LessonStepScores): ResultScore[] {
  return steps.flatMap(step => {
    const score = scores[step.id];
    if (!step.questionIds.length || !score) return [];
    const missed = score.total - score.correct;
    return [{
      label: step.label,
      value: `${score.correct} / ${score.total}`,
      note: missed === 0 ? 'All right first time' : `${missed} missed on the first try`,
    }];
  });
}

// The calendar day of an instant in a time zone, as a day number.
function localDay(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(instant);
  const part = (type: string) => Number(parts.find(entry => entry.type === type)?.value);
  return Date.UTC(part('year'), part('month') - 1, part('day')) / DAY;
}

// "Today", "Tomorrow", "In 3 days", counted in calendar days where the
// learner is.
export function whenLabel(due: Date, now: Date, timeZone: string): string {
  const days = localDay(due, timeZone) - localDay(now, timeZone);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return `In ${days} days`;
}

// "Wed 9 Dec", kept on one line (non-breaking spaces).
function shortDate(due: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone }).format(due).replace(/\s+/g, '\u00a0');
}

const daysLabel = (days: number) => `+${days} day${days === 1 ? '' : 's'}`;

// The review timeline after a completion, from the server's schedule: done
// reviews, the next one with its date ("In 3 days · Fri 11 Dec"), then the
// later gaps (+7 days, +14 days). A review completion moves "next" along,
// so it shows the next interval, never "Tomorrow" again.
export function reviewSummary(schedule: SavedSchedule, now: Date, timeZone: string): ReviewSummary {
  const total = schedule.reviewDays.length;
  const step = Math.min(Math.max(0, schedule.review_step), total);
  const due = schedule.next_review_at ? new Date(schedule.next_review_at) : null;
  const next = due && !Number.isNaN(due.getTime()) ? due : null;
  const when = next ? whenLabel(next, now, timeZone) : '';
  const items: ReviewRow[] = schedule.reviewDays.map((days, index) => {
    const name = `${ordinal(index + 1)} review`;
    if (index < step) return { label: 'Done', detail: name, state: 'done' };
    if (index === step && next) return { label: when, detail: `${name} · ${shortDate(next, timeZone)}`, state: 'next' };
    return { label: daysLabel(days), detail: name, state: 'later' };
  });
  if (!next) {
    return schedule.reviewed
      ? { title: 'Every review done', lede: 'That was the last review. This lesson is yours to keep.', items }
      : { title: 'Every review done', lede: 'You’ve passed every review of this lesson. Practise it any time.', items };
  }
  if (schedule.reviewed) {
    return { title: 'Review done', lede: `That was review ${step} of ${total}. Each one you pass pushes the next further out.`, items };
  }
  if (schedule.attempts > 1) {
    return { title: 'Extra practice', lede: `Practising early doesn’t move your schedule: your next review is still ${when.toLowerCase()}.`, items };
  }
  return { title: 'We’ll bring this back', lede: 'Short reviews land on your Today plan just before you’d forget. Each one you pass pushes the next further out.', items };
}

// The lesson after this one: the topic's next lesson, else the next topic's
// first lesson (on into the next level). Unplayable lessons are skipped, so
// the result screen never sends the learner to "In preparation". Null after
// the last playable lesson of C2.
export function nextLessonAfter(levels: readonly LevelCards[], rows: readonly LearnProgressRow[], slug: string, subtopicId: string): NextLesson | null {
  const order = levels.flatMap(({ level, cards }) => cards.flatMap(card => card.subtopics.map(subtopic => ({ level, card, subtopic }))));
  const index = order.findIndex(entry => entry.card.slug === slug && entry.subtopic.subtopicId === subtopicId);
  const following = index >= 0 ? order.slice(index + 1).find(entry => entry.subtopic.playable) : undefined;
  if (!following) return null;
  const row = rows.find(entry => entry.topic_id === following.card.topicId && entry.subtopic_id === following.subtopic.subtopicId);
  return {
    level: following.level,
    slug: following.card.slug,
    subtopicId: following.subtopic.subtopicId,
    title: lessonTitle(following.subtopic.title),
    topicTitle: following.card.title,
    sameTopic: following.card.slug === slug,
    minutes: lessonRemainingMinutes(row?.status === 'in_progress' ? row.step_scores : null),
  };
}

// "Next lesson: Necessity", or "Next topic: …" at the end of a topic.
export function nextLessonLabel(next: NextLesson): string {
  return next.sameTopic ? `Next lesson: ${next.title}` : `Next topic: ${next.topicTitle}`;
}

// "About 7 minutes"
export function minutesNote(minutes: number): string {
  return `About ${minutes} minute${minutes === 1 ? '' : 's'}`;
}

// The topic's lessons with this one marked "Just now". Done counts the
// server's list (topic_progress), what My path knew, and this lesson.
export function resultLessons(card: LearnTopicCard, completed: readonly string[] | null, currentId: string, next: NextLesson | null): { count: string; lessons: ResultLesson[] } {
  const done = new Set(completed ?? []);
  for (const subtopic of card.subtopics) if (subtopic.state === 'completed') done.add(subtopic.subtopicId);
  done.add(currentId);
  const lessons = card.subtopics.map((subtopic): ResultLesson => {
    const base = { id: subtopic.subtopicId, title: lessonTitle(subtopic.title) };
    if (subtopic.subtopicId === currentId) return { ...base, state: 'current', stateLabel: 'Just now' };
    if (done.has(subtopic.subtopicId)) return { ...base, state: 'done', stateLabel: 'Done' };
    if (next?.sameTopic && next.subtopicId === subtopic.subtopicId) return { ...base, state: 'next', stateLabel: 'Up next' };
    return { ...base, state: 'todo', stateLabel: '' };
  });
  const count = lessons.filter(lesson => lesson.state === 'done' || lesson.state === 'current').length;
  return { count: `${count} of ${lessons.length} done`, lessons };
}
