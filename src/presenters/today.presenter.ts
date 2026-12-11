// FRA-254 presenter: how the Today payload (GET /api/me/today) reads. Pure
// functions, no JSX. The server composes the plan; this module owns the copy
// both Today variants share (dates, greeting, pace line, step labels).
import type {
  CefrLevel, ExamGoalDetail, SkillId, TodayContinue, TodayExam, TodayGreeting, TodayMinutes,
  TodayResponse, TodayReviews, TodayStep, TodayStepKind, TodayStreak, TodayWeakestSkill,
} from '../types';
import { browserTimeZone } from './streak.presenter';

export type TodayLink = { label: string; href: string };

const CEFR_ORDER: CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const EXAM_NAMES: Record<ExamGoalDetail, string> = { tcf_canada: 'TCF Canada', tef_canada: 'TEF Canada', delf_dalf: 'DELF / DALF' };
// TCF and TEF section codes: compréhension orale/écrite, expression écrite/orale.
const SECTION_CODES: Record<SkillId, string> = { ecouter: 'CO', lire: 'CE', ecrire: 'EE', parler: 'EO' };
const STEP_KICKERS: Record<Exclude<TodayStepKind, 'drill'>, string> = {
  lesson: 'From your path', review: 'Review', words: 'Words', story: 'Story', speak: 'Speaking',
};

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** API path for Today, in the learner's time zone. */
export function todayPath(timeZone: string = browserTimeZone()): string {
  return `/api/me/today?tz=${encodeURIComponent(timeZone || 'UTC')}`;
}

/** "Tuesday 8 December", or "15 January 2027" with the year. */
export function dateLabel(isoDate: string, withYear = false): string {
  const date = new Date(`${isoDate}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoDate;
  const options: Intl.DateTimeFormatOptions = withYear
    ? { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }
    : { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' };
  return new Intl.DateTimeFormat('en-GB', options).format(date);
}

/** "Bonjour, Lina" ("Bonsoir" in the evening). */
export function greetingTitle(greeting: TodayGreeting): string {
  const hello = greeting.part_of_day === 'evening' ? 'Bonsoir' : 'Bonjour';
  return greeting.first_name ? `${hello}, ${greeting.first_name}` : hello;
}

export function planMinutes(steps: TodayStep[]): number {
  return steps.reduce((total, step) => total + step.minutes, 0);
}

/** "3 steps · about 25 min". */
export function planMeta(steps: TodayStep[]): string {
  return `${plural(steps.length, 'step')} · about ${planMinutes(steps)} min`;
}

/** The line under the greeting: how much today asks for. */
export function paceLine(today: Pick<TodayResponse, 'mode' | 'plan' | 'minutes' | 'exam' | 'continue'>): string {
  const done = today.minutes?.done ?? 0;
  if (today.mode === 'exam') {
    const total = planMinutes(today.plan);
    if (total === 0) return 'Nothing planned yet. Start with a drill below.';
    if (done >= total) return `You've put in ${done} minutes today. Anything more is a bonus.`;
    return today.exam?.days_left != null
      ? `${total} minutes today keeps you on pace for your target.`
      : `${total} minutes today builds toward your exam.`;
  }
  const goal = today.minutes?.goal ?? 10;
  if (done >= goal) return `Goal met: ${done} of ${goal} minutes today.`;
  if (today.continue?.state === 'in_progress') return `Your ${goal} minutes are ready. Pick up where you left off.`;
  if (today.continue) return `Your ${goal} minutes are ready. Start with your next lesson.`;
  return `Your ${goal} minutes are ready.`;
}

/** Why a plan step is there: "Weakest skill", "From your path". */
export function stepKicker(step: TodayStep, weakest: TodayWeakestSkill | null): string {
  if (step.kind === 'drill') return weakest ? 'Weakest skill' : 'Exam practice';
  return STEP_KICKERS[step.kind];
}

/** One line under a plan step's title. */
export function stepDescription(step: TodayStep, today: Pick<TodayResponse, 'continue' | 'speak'>): string | null {
  switch (step.kind) {
    case 'drill': return 'Exam-style questions at your level.';
    case 'lesson': return today.continue ? `${today.continue.topic_title} · lesson ${today.continue.position.index} of ${today.continue.position.total}` : null;
    case 'review': return 'Mistakes from past sessions, on a spaced schedule.';
    case 'words': return 'Five words, then a quick quiz.';
    case 'story': return 'A short story at your level, with questions.';
    case 'speak': return today.speak?.prompt ?? null;
  }
}

/** Minutes the plan gives a kind of step, from plan or "more". */
export function stepMinutes(today: Pick<TodayResponse, 'plan' | 'more'>, kind: TodayStepKind): number | null {
  return [...today.plan, ...today.more].find(step => step.kind === kind)?.minutes ?? null;
}

/** "C2 · 5 min", or just the level. */
export function cardMeta(level: string, minutes: number | null): string {
  return minutes ? `${level} · ${minutes} min` : level;
}

export function examName(kind: ExamGoalDetail | null): string {
  return kind ? EXAM_NAMES[kind] : 'Your exam';
}

/** "Target NCLC 7" or "Target B2"; null with no target. */
export function targetLabel(exam: Pick<TodayExam, 'target_score' | 'target_scale'>): string | null {
  const { target_score: score, target_scale: scale } = exam;
  if (score === null || scale === null) return null;
  if (scale === 'nclc') return `Target NCLC ${score}`;
  const level = CEFR_ORDER[score - 1];
  return level ? `Target ${level}` : null;
}

/** "Exam on 15 January 2027", or what to do without a date. */
export function examNote(exam: Pick<TodayExam, 'date' | 'passed'>): string {
  if (!exam.date) return 'No exam date set yet';
  return `${exam.passed ? 'Exam was on' : 'Exam on'} ${dateLabel(exam.date, true)}`;
}

export function sectionCode(skill: SkillId): string {
  return SECTION_CODES[skill];
}

/** "Last practised 12 days ago", counted in local days. */
export function lastPractisedNote(lastAt: string | null, localDate: string): string {
  if (!lastAt) return 'Not practised yet';
  const days = Math.round((Date.parse(`${localDate}T00:00:00Z`) - Date.parse(`${lastAt.slice(0, 10)}T00:00:00Z`)) / 86_400_000);
  if (!Number.isFinite(days) || days <= 0) return 'Last practised today';
  if (days === 1) return 'Last practised yesterday';
  return `Last practised ${days} days ago`;
}

/** "6-day streak", or the start state. */
export function streakLabel(streak: TodayStreak): string {
  return streak.current > 0 ? `${streak.current}-day streak` : 'No streak yet';
}

export function streakNote(streak: TodayStreak): string {
  if (streak.current === 0 && streak.best === 0) return 'Answer one question today to start one.';
  if (streak.studied_today) return `Done for today. Best: ${plural(streak.best, 'day')}.`;
  return `Best: ${plural(streak.best, 'day')}. One answer today keeps it going.`;
}

/** "4 of 10 min today". */
export function minutesLabel(minutes: TodayMinutes): string {
  return `${minutes.done} of ${minutes.goal} min today`;
}

/** How far through the topic, 0–100: half a lesson for one in progress. */
export function lessonProgress(lesson: Pick<TodayContinue, 'state' | 'position'>): number {
  const { index, total } = lesson.position;
  if (total <= 0) return 0;
  const done = lesson.state === 'in_progress' ? index - 0.5 : index - 1;
  return Math.max(0, Math.min(100, (done / total) * 100));
}

/** "Lesson 2 of 3 · 4 min left". */
export function lessonProgressLabel(lesson: Pick<TodayContinue, 'state' | 'position' | 'remaining_minutes'>): string {
  const minutes = lesson.state === 'in_progress' ? `${lesson.remaining_minutes} min left` : `about ${lesson.remaining_minutes} min`;
  return `Lesson ${lesson.position.index} of ${lesson.position.total} · ${minutes}`;
}

/** The topic list for a lesson: its path link without the subtopic. */
export function topicLink(lesson: Pick<TodayContinue, 'level' | 'topic_id'>): string {
  return `/app/path?${new URLSearchParams({ level: lesson.level, topic: lesson.topic_id })}`;
}

/** Accuracy copy for the exam variant: the focus panel itself without NCLC estimates (DELF/DALF), a note under them with. */
export function focusLine(weakest: TodayWeakestSkill | null): string {
  if (!weakest) return 'Answer a few questions in each skill and Franco will show you where to focus.';
  return `${Math.round(weakest.accuracy * 100)}% right on the first try in ${weakest.label} over the last 30 days. Today's plan starts there.`;
}

/** "Got more time?" links (everyday). Reviews only when some are due. */
export function moreTimeLinks(reviews: TodayReviews | null): TodayLink[] {
  const links: TodayLink[] = [
    { label: 'French Rush puzzles', href: '/app/play' },
    { label: 'Race a friend', href: '/app/race' },
    { label: 'Chat with a speaking partner', href: '/app/conversation' },
  ];
  if (reviews?.due) links.push({ label: `Do ${plural(reviews.due, 'review')}`, href: reviews.link });
  return links;
}
