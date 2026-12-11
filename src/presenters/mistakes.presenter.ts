// FRA-51 presenter: the mistake review. Pure functions only: no JSX, no
// hooks, no DOM. Where the review lives, what its chips, lines and lists
// say, and where a mistake's lesson is.
import type { MistakeItem, MistakeTopic, MistakeTopicCount, MistakesResponse } from '../api/client';
import type { SkillId } from '../types';
import { CEFR_LEVELS } from './levels.presenter';
import { learnUrl } from './learn-route.presenter';
import { practiceSkill } from './practice.presenter';

/** The review is a Practice sub-page, so the nav keeps Practice current. */
export const MISTAKES_PATH = '/app/practice/mistakes';

export function isMistakesPath(pathname: string): boolean {
  return pathname.replace(/\/$/, '') === MISTAKES_PATH;
}

export function mistakesPath(skill: SkillId | null): string {
  return skill ? `/api/me/mistakes?skill=${skill}` : '/api/me/mistakes';
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** The review card on Practice: a button into the review only when something is due. */
export type MistakesCallout = { text: string; action: { label: string; href: string } | null };

export function mistakesCalloutCopy(total: number | null): MistakesCallout {
  if (!total) return { text: 'Nothing to review. Questions you miss come back here on a spaced schedule until they stick.', action: null };
  return {
    text: `${plural(total, 'question you missed is', 'questions you missed are')} due again. They come back on a spaced schedule until they stick.`,
    action: { label: `Review ${plural(total, 'mistake', 'mistakes')}`, href: MISTAKES_PATH },
  };
}

export function mistakesLede(due: number): string {
  if (!due) return 'Nothing is due. Questions you miss come back here on a spaced schedule until they stick.';
  return `${due} due today, from past sessions. Spaced repetition decides when each one comes back.`;
}

export type MistakeFilter = 'all' | SkillId;
export type MistakeChip = { value: MistakeFilter; label: string };

/** All, then each skill with something due, in exam order. */
export function mistakeChips(deck: Pick<MistakesResponse, 'total' | 'skills'>): MistakeChip[] {
  return [
    { value: 'all', label: `All · ${deck.total}` },
    ...deck.skills.filter(row => row.count > 0).map(row => ({ value: row.skill, label: `${practiceSkill(row.skill).name} · ${row.count}` })),
  ];
}

/** "2 of 14 · Reading · The subjunctive": where the learner is, the skill and the topic. */
export function mistakePosition(index: number, count: number, item: Pick<MistakeItem, 'skill' | 'topic'>): string {
  return [`${index + 1} of ${count}`, item.skill ? practiceSkill(item.skill).name : null, item.topic?.title ?? null].filter(Boolean).join(' · ');
}

/** "Missed on 2 December"; the year shows once it isn't this year. */
export function missedOnLabel(missedAt: string | null, now: Date = new Date(), timeZone?: string): string {
  const date = missedAt ? new Date(missedAt) : null;
  if (!date || Number.isNaN(date.getTime())) return 'Missed earlier';
  const year = (value: Date) => new Intl.DateTimeFormat('en-GB', { year: 'numeric', timeZone }).format(value);
  const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', timeZone, ...(year(date) === year(now) ? {} : { year: 'numeric' }) };
  return `Missed on ${new Intl.DateTimeFormat('en-GB', options).format(date)}`;
}

/** The "Last time" note: the wrong answer, struck, and what to do now. */
export type MistakeNote = { title: string; wrong: string | null; why: string };

export function mistakeNote(item: Pick<MistakeItem, 'missed_answer' | 'last_result'>): MistakeNote {
  return {
    // Answered right since, and due again: the note is about the miss, not the last answer.
    title: item.last_result === 'correct' ? 'When you missed it' : 'Last time',
    wrong: item.missed_answer,
    why: 'Try again before you see the answer.',
  };
}

/** The My path topic for a mistake, when it has a curriculum topic at a level. */
export function mistakeLessonHref(topic: MistakeTopic | null): string | null {
  const level = CEFR_LEVELS.find(value => value === topic?.level);
  return topic && level ? learnUrl({ level, topic: topic.slug }) : null;
}

/** "Due today" rows, most first; past `max`, the rest fold into one row. */
export type DueRow = { label: string; count: number };

export function dueRows(topics: readonly MistakeTopicCount[], max = 5): DueRow[] {
  const named = topics.filter(topic => topic.title && topic.count > 0).map(topic => ({ label: topic.title ?? '', count: topic.count }));
  const unnamed = topics.filter(topic => !topic.title).reduce((sum, topic) => sum + topic.count, 0);
  const shown = named.length > max ? named.slice(0, max - 1) : named;
  const folded = named.slice(shown.length);
  return [
    ...shown,
    ...(folded.length ? [{ label: plural(folded.length, 'more topic', 'more topics'), count: folded.reduce((sum, row) => sum + row.count, 0) }] : []),
    ...(unnamed ? [{ label: 'Other questions', count: unnamed }] : []),
  ];
}

/** The deck's counts once some of its items were answered right this visit. */
export type DeckCounts = Pick<MistakesResponse, 'total' | 'skills' | 'topics'>;

export function deckCounts(deck: MistakesResponse, rightIds: ReadonlySet<string>): DeckCounts {
  const right = deck.items.filter(item => rightIds.has(item.entry.id));
  return {
    total: Math.max(0, deck.total - right.length),
    skills: deck.skills.map(row => ({ skill: row.skill, count: Math.max(0, row.count - right.filter(item => item.skill === row.skill).length) })),
    topics: deck.topics
      .map(row => ({ ...row, count: Math.max(0, row.count - right.filter(item => (item.topic?.slug ?? null) === row.slug).length) }))
      .filter(row => row.count > 0),
  };
}

/** What Next says: skip before answering, then move on, then finish the round. */
export function nextLabel(answered: boolean, last: boolean): string {
  if (!answered) return 'Skip for now';
  return last ? 'Finish this round' : 'Next mistake';
}

/** The end of a round: how it went and what is still due. */
export function roundSummary(right: number, tried: number, left: number): { title: string; text: string } {
  if (!left) return { title: 'All caught up', text: 'Nothing else is due today. Each one comes back later, at a longer gap each time.' };
  const how = tried ? `${right} of ${tried} right this round. ` : '';
  return { title: 'Round done', text: `${how}${plural(left, 'mistake is', 'mistakes are')} still due today.` };
}

/** The fetched page is done but more mistakes are still due: the next batch. */
export function nextBatchSummary(remaining: number): { title: string; text: string } {
  return { title: 'Round done', text: `${plural(remaining, 'mistake is', 'mistakes are')} still due today. Keep going with the next batch.` };
}
