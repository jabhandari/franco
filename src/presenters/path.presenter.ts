// FRA-252 presenter: My path. Pure functions only — no JSX, no hooks.
// Builds the level rail, the level header, topic rows and the "Up next"
// lesson from the concepts list and the learner's subtopic progress rows.
import { lessonRemainingMinutes } from '../../shared/lesson-steps.js';
import type { ContentConcept } from '../api/client';
import type { CefrLevel, GoalDetail, LearnProgressRow, LearnSubtopic, LearnTopicCard } from '../types';
import { CEFR_LEVELS, clbForCefr } from './levels.presenter';
import { learnUrl } from './learn-route.presenter';

// Progress rows can still be loading, or have failed. Neither may ever
// render as "0 done" (the Learn progressState rule, kept).
export type ProgressState = 'ready' | 'pending' | 'unavailable';
export type LevelState = 'done' | 'current' | 'ahead';
export type PathLevel = {
  level: CefrLevel;
  clb: string;
  state: LevelState;
  stateLabel: string;
  // Share of the level's lessons done, 0–100; null while progress is not ready.
  percent: number | null;
  href: string;
};
export type TopicMark = 'done' | 'current' | 'todo';
export type LessonTone = 'done' | 'next' | 'progress' | 'none';
export type PathLesson = { id: string; title: string; stateLabel: string; tone: LessonTone; href: string };
export type UpNext = {
  slug: string;
  topicTitle: string;
  subtopicId: string;
  title: string;
  // 1-based lesson number in the topic, and the topic's lesson count.
  position: number;
  count: number;
  minutes: number;
  started: boolean;
  href: string;
};

// Curriculum subtopic titles are often lower case ("wishes"): show them
// with a capital first letter.
export function lessonTitle(title: string): string {
  return title ? title.charAt(0).toLocaleUpperCase('fr') + title.slice(1) : title;
}

// CEFR → CLB, approximate (the FRA-50 table: TEF/TCF Canada equivalences).
// The rail says so under the levels.
export const CLB_NOTE = 'CLB levels are approximate, from TEF and TCF Canada equivalences.';
export function clbLabel(level: string): string {
  const clb = clbForCefr(level);
  return clb ? `CLB ${clb}` : '';
}

// CEFR's three bands, for the level header ("B1 · Independent user").
export function cefrBand(level: string): string {
  if (level.startsWith('A')) return 'Basic user';
  if (level.startsWith('B')) return 'Independent user';
  return 'Proficient user';
}

export function levelHeading(level: string): string {
  return `${level} · ${cefrBand(level)}`;
}

// Lessons done and total per level, from every level's progress rows.
function levelCounts(concepts: ContentConcept[], rows: LearnProgressRow[], level: CefrLevel): { done: number; total: number } {
  const completed = new Set(rows.filter(row => row.status === 'completed').map(row => `${row.topic_id}\u0000${row.subtopic_id}`));
  let done = 0;
  let total = 0;
  for (const concept of concepts) {
    if (concept.level_code !== level) continue;
    const topicId = concept.metadata.lesson?.topic_id ?? concept.slug;
    for (const subtopic of concept.metadata.subtopics ?? []) {
      total += 1;
      if (completed.has(`${topicId}\u0000${subtopic.subtopic_id}`)) done += 1;
    }
  }
  return { done, total };
}

// The learner's own level is "current" (You are here); a level with every
// lesson done is "done"; the rest are "ahead". Without a known level, the
// first unfinished level is current.
export function pathLevels(concepts: ContentConcept[], rows: LearnProgressRow[], learnerLevel: string | null | undefined, progress: ProgressState): PathLevel[] {
  const counts = CEFR_LEVELS.map(level => ({ level, ...levelCounts(concepts, rows, level) }));
  const ready = progress === 'ready';
  const isDone = (count: { done: number; total: number }) => ready && count.total > 0 && count.done === count.total;
  const current = CEFR_LEVELS.find(level => level === learnerLevel)
    ?? (ready ? counts.find(count => !isDone(count))?.level : undefined)
    ?? 'A1';
  return counts.map(count => {
    const state: LevelState = count.level === current ? 'current' : isDone(count) ? 'done' : 'ahead';
    return {
      level: count.level,
      clb: clbLabel(count.level),
      state,
      stateLabel: state === 'current' ? 'You are here' : state === 'done' ? 'Done' : '',
      percent: ready ? (count.total ? Math.round((count.done / count.total) * 100) : 0) : null,
      href: learnUrl({ level: count.level }),
    };
  });
}

// "8 of 15 topics done", or the progress state when rows aren't ready. While
// progress loads the line stays empty (FRA-299: no text loaders); the rows
// already hide their counts until then.
export function topicsDoneLine(cards: LearnTopicCard[], progress: ProgressState): string {
  if (progress === 'pending') return '';
  if (progress === 'unavailable') return 'Progress unavailable';
  return `${cards.filter(card => card.state === 'completed').length} of ${cards.length} topics done`;
}

function lessonsLabel(count: number): string {
  return `${count} lesson${count === 1 ? '' : 's'}`;
}

// A topic row's meta: "4 lessons · done", "1 of 5 done", "3 lessons".
export function topicMeta(card: LearnTopicCard, progress: ProgressState): string {
  const lessons = lessonsLabel(card.subtopicCount);
  if (progress !== 'ready') return lessons;
  if (card.state === 'completed') return `${lessons} · done`;
  if (card.doneCount > 0) return `${card.doneCount} of ${card.subtopicCount} done`;
  if (card.state === 'in_progress') return `${lessons} · started`;
  return lessons;
}

export function topicMark(card: LearnTopicCard, next: UpNext | null, progress: ProgressState): TopicMark {
  if (progress === 'ready' && card.state === 'completed') return 'done';
  return next?.slug === card.slug ? 'current' : 'todo';
}

function lessonState(subtopic: LearnSubtopic, isNext: boolean, progress: ProgressState): { stateLabel: string; tone: LessonTone } {
  if (progress !== 'ready') return { stateLabel: '', tone: 'none' };
  if (subtopic.state === 'completed') return { stateLabel: 'Done', tone: 'done' };
  if (isNext) return { stateLabel: 'Up next', tone: 'next' };
  if (subtopic.state === 'in_progress') return { stateLabel: 'In progress', tone: 'progress' };
  return { stateLabel: '', tone: 'none' };
}

// The subtopic lessons of one expanded topic row.
export function topicLessons(card: LearnTopicCard, level: CefrLevel, next: UpNext | null, progress: ProgressState): PathLesson[] {
  return card.subtopics.map(subtopic => ({
    id: subtopic.subtopicId,
    title: lessonTitle(subtopic.title),
    ...lessonState(subtopic, next?.slug === card.slug && next.subtopicId === subtopic.subtopicId, progress),
    href: learnUrl({ level, topic: card.slug, subtopic: subtopic.subtopicId }),
  }));
}

// "Up next" in a level: the lesson in progress (most recently saved) first,
// then the first lesson not completed, in topic order. Null until progress
// is ready, and when every lesson in the level is done.
export function upNext(cards: LearnTopicCard[], rows: LearnProgressRow[], level: CefrLevel, progress: ProgressState): UpNext | null {
  if (progress !== 'ready') return null;
  const pick = (card: LearnTopicCard, index: number, row: LearnProgressRow | undefined): UpNext => {
    const subtopic = card.subtopics[index];
    return {
      slug: card.slug,
      topicTitle: card.title,
      subtopicId: subtopic.subtopicId,
      title: lessonTitle(subtopic.title),
      position: index + 1,
      count: card.subtopicCount,
      minutes: lessonRemainingMinutes(row?.step_scores ?? null),
      started: row?.status === 'in_progress',
      href: learnUrl({ level, topic: card.slug, subtopic: subtopic.subtopicId }),
    };
  };
  const started = rows.filter(row => row.status === 'in_progress').sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
  for (const row of started) {
    const card = cards.find(entry => entry.topicId === row.topic_id);
    const index = card ? card.subtopics.findIndex(subtopic => subtopic.subtopicId === row.subtopic_id) : -1;
    if (card && index >= 0 && card.subtopics[index].playable) return pick(card, index, row);
  }
  for (const card of cards) {
    const index = card.subtopics.findIndex(subtopic => subtopic.state !== 'completed' && subtopic.playable);
    if (index >= 0) return pick(card, index, undefined);
  }
  return null;
}

// "Introduction to the subjunctive · lesson 2 of 5 · 7 min"
export function upNextLine(next: UpNext): string {
  return `${next.topicTitle} · lesson ${next.position} of ${next.count} · ${next.minutes} min`;
}

// FRA-248 exam relevance tags ("tcf_writing_t2") as badges ("TCF writing"),
// for the exam the learner is preparing: none for everyday learners. Task
// numbers fold into one badge per skill; unknown tags are skipped.
const EXAMS: Record<string, string> = { tcf: 'TCF', tef: 'TEF', delf: 'DELF' };
const EXAM_SKILLS: Record<string, string> = { listening: 'listening', reading: 'reading', writing: 'writing', speaking: 'speaking' };
function examForGoal(goal: GoalDetail | null | undefined): string | null {
  if (goal === 'tcf_canada') return 'tcf';
  if (goal === 'tef_canada') return 'tef';
  if (goal === 'delf_dalf') return 'delf';
  return null;
}
export function examTagLabels(tags: readonly string[] | null | undefined, goal: GoalDetail | null | undefined): string[] {
  const learnerExam = examForGoal(goal);
  if (!learnerExam) return [];
  const labels: string[] = [];
  for (const tag of tags ?? []) {
    const [exam, skill] = tag.split('_');
    const examName = exam === learnerExam ? EXAMS[exam] : undefined;
    const skillName = skill ? EXAM_SKILLS[skill] : undefined;
    if (!examName || !skillName) continue;
    const label = `${examName} ${skillName}`;
    if (!labels.includes(label)) labels.push(label);
  }
  return labels;
}

