// FRA-267 presenter: the Practice page. Pure functions only: no JSX, no
// hooks, no DOM. Where Practice links, and how a skill tile and the
// question types read.
import type { CefrLevel, PracticeFilterId, SkillId, SkillProgress } from '../types';
import { CEFR_LEVELS } from './levels.presenter';
import { PRACTICE_TYPE_LABELS, SKILL_ITEM_TYPES, type ItemCountsByType } from './learn.presenter';
import { CONVERSATION_SITUATIONS } from '../../shared/conversation-situations.js';

const PRACTICE_PATH = '/app/practice';

/** What the Practice URL opens: the skill list at a level, or one skill's questions. */
export type PracticeLocation = { skill: SkillId | null; level: CefrLevel | null; type: PracticeFilterId | null };

const SKILL_IDS: readonly SkillId[] = ['ecouter', 'lire', 'ecrire', 'parler'];
const TYPE_IDS: readonly PracticeFilterId[] = Object.values(SKILL_ITEM_TYPES).flat().filter((type): type is PracticeFilterId => type in PRACTICE_TYPE_LABELS);

/** Reads ?skill=, ?level= and ?type=; anything unknown reads as null. A type outside the skill is dropped. */
export function readPracticeLocation(search: string): PracticeLocation {
  const query = new URLSearchParams(search);
  const skill = SKILL_IDS.find(id => id === query.get('skill')) ?? null;
  const level = CEFR_LEVELS.find(id => id === query.get('level')?.toUpperCase()) ?? null;
  const type = TYPE_IDS.find(id => id === query.get('type')) ?? null;
  return { skill, level, type: skill && type && SKILL_ITEM_TYPES[skill].includes(type) ? type : null };
}

/** Query params for a Practice location, in a stable order. */
export function practiceParams({ skill, level, type }: PracticeLocation): URLSearchParams {
  const params = new URLSearchParams();
  if (skill) params.set('skill', skill);
  if (level) params.set('level', level);
  if (skill && type) params.set('type', type);
  return params;
}

export function practiceHref(location: PracticeLocation): string {
  const params = practiceParams(location);
  return params.size ? `${PRACTICE_PATH}?${params}` : PRACTICE_PATH;
}

export type PracticeSkillTone = 'listening' | 'reading' | 'writing' | 'speaking';
export type PracticeSkill = { id: SkillId; abbr: string; name: string; nameFr: string; blurb: string; tone: PracticeSkillTone };

// The board's order: listening, reading, writing, speaking. The badges are
// the exam's names for the four skills (compréhension orale, …).
export const PRACTICE_SKILLS: readonly PracticeSkill[] = [
  { id: 'ecouter', abbr: 'CO', name: 'Listening', nameFr: 'Écouter', blurb: 'Listen to real recordings, then repeat or answer.', tone: 'listening' },
  { id: 'lire', abbr: 'CE', name: 'Reading', nameFr: 'Lire', blurb: 'Signs, emails, short texts and grammar questions.', tone: 'reading' },
  { id: 'ecrire', abbr: 'EE', name: 'Writing', nameFr: 'Écrire', blurb: 'Put words in order, fill the gaps and write your own sentences.', tone: 'writing' },
  { id: 'parler', abbr: 'EO', name: 'Speaking', nameFr: 'Parler', blurb: 'Say it out loud and get a transcript with fixes.', tone: 'speaking' },
];

export function practiceSkill(id: SkillId): PracticeSkill {
  return PRACTICE_SKILLS.find(skill => skill.id === id) ?? PRACTICE_SKILLS[0];
}

/** How many questions a skill has at a level, and how many of the graded answers are right. */
export type SkillTileStats = { count: string; accuracy: number | null; accuracyLabel: string };

export function skillTileStats(rows: readonly SkillProgress[], skill: SkillId, level: CefrLevel): SkillTileStats {
  const row = rows.find(entry => entry.skill === skill && entry.level === level);
  const total = row?.exercises_total ?? 0;
  const done = row?.exercises_done ?? 0;
  const graded = row?.exercises_graded ?? 0;
  // Ungraded completions (spoken repeats, free text) say nothing about accuracy.
  const accuracy = graded ? Math.round((row?.exercises_correct ?? 0) / graded * 100) : null;
  return {
    count: total ? `${total} at ${level}` : `None at ${level} yet`,
    accuracy,
    accuracyLabel: accuracy !== null ? `${accuracy}% correct` : done ? `${done} answered` : 'Not started',
  };
}

export type QuestionTypeLink = { id: PracticeFilterId; label: string; count: number; href: string };

// The order the chips read in: the commonest formats first.
const TYPE_ORDER: readonly PracticeFilterId[] = ['multiple_choice', 'reading', 'word_order', 'cloze', 'free_text', 'writing_prompt', 'listening', 'listen_repeat', 'speaking_prompt', 'spelling', 'grammar_focus'];

/** One chip per question type with questions at the level; each opens its skill filtered to that type. */
export function questionTypeLinks(byType: ItemCountsByType, level: CefrLevel): QuestionTypeLink[] {
  return TYPE_ORDER.flatMap(type => {
    const count = byType[type] ?? 0;
    const skill = SKILL_IDS.find(id => SKILL_ITEM_TYPES[id].includes(type));
    return count > 0 && skill ? [{ id: type, label: PRACTICE_TYPE_LABELS[type], count, href: practiceHref({ skill, level, type }) }] : [];
  });
}

export type ScenarioLink = { title: string; meta: string; href: string };

/** The speaking partner's situations; each link opens that one (?pick=). */
export function scenarioLinks(level: CefrLevel): ScenarioLink[] {
  return CONVERSATION_SITUATIONS.map((title, pick) => ({ title, meta: `${level} · 2 min`, href: `/app/conversation?pick=${pick}` }));
}

// FRA-284: one skill's questions, one at a time.

// The position line names one question ("Listening passage"), not the chip's plural.
const TYPE_NAMES: Record<PracticeFilterId, string> = {
  reading: 'Reading passage',
  multiple_choice: 'Multiple choice',
  grammar_focus: 'Grammar',
  listening: 'Listening passage',
  listen_repeat: 'Listen & repeat',
  writing_prompt: 'Writing prompt',
  spelling: 'Spelling',
  cloze: 'Fill in the blank',
  free_text: 'Free text',
  word_order: 'Word order',
  speaking_prompt: 'Speaking prompt',
};

/** "Question 13 of 36 · Listening passage"; an unknown type leaves the name off. */
export function questionPosition(number: number, total: number, type: string): string {
  const id = TYPE_IDS.find(entry => entry === type);
  return [`Question ${number} of ${Math.max(number, total)}`, id ? TYPE_NAMES[id] : null].filter(Boolean).join(' · ');
}

/** Each question's first result this visit, by item id: right, wrong, or null when it isn't graded. */
export type SetResults = Readonly<Record<string, boolean | null>>;

/** What an attempt says about the answer: POST /api/me/attempts returns score null for an ungraded completion. */
export type SetAttempt = { correct?: boolean; score?: number | null };

/**
 * Keeps the first result: a retry after a wrong answer doesn't make it right first time.
 * Free text, spoken repeats and speaking prompts come back correct with score null: that
 * records completion, not accuracy, so they count as answered but neither right nor missed.
 */
export function recordResult(results: SetResults, id: string, attempt: SetAttempt): SetResults {
  if (id in results) return results;
  return { ...results, [id]: attempt.score === null ? null : attempt.correct ?? null };
}

export type SetTally = { answered: number; right: number; missed: number; ungraded: number; left: number; percent: number };

/** The side panel's counts: answered, right first time, missed, not marked, and how far through the set. */
export function setTally(results: SetResults, total: number): SetTally {
  const values = Object.values(results);
  const answered = values.length;
  return {
    answered,
    right: values.filter(value => value === true).length,
    missed: values.filter(value => value === false).length,
    ungraded: values.filter(value => value === null).length,
    left: Math.max(0, total - answered),
    percent: total ? Math.min(100, Math.round(answered / total * 100)) : 0,
  };
}

/** Skip until the question is answered; then Next, or Finish on the last one. */
export function questionNextLabel(answered: boolean, last: boolean): string {
  if (!answered) return 'Skip';
  return last ? 'Finish the set' : 'Next question';
}

/** The skill's question types as chips, each with its count at the level once counts load. */
export function questionTypeChips(skill: SkillId, byType: ItemCountsByType | null): { value: PracticeFilterId; label: string }[] {
  return SKILL_ITEM_TYPES[skill].map(id => ({
    value: id,
    label: byType ? `${PRACTICE_TYPE_LABELS[id]} · ${byType[id] ?? 0}` : PRACTICE_TYPE_LABELS[id],
  }));
}

/** The end of the set: how it went. */
export function setDoneCopy(tally: SetTally): { title: string; text: string } {
  if (!tally.answered) return { title: 'End of the set', text: 'You skipped every question. Start over to try them, or pick another level.' };
  // Answers that aren't marked (free text, speaking) say nothing about right or wrong.
  if (tally.right + tally.missed === 0) return { title: 'Set done', text: `${tally.answered} answered.` };
  const how = `${tally.answered} answered, ${tally.right} right first time${tally.ungraded ? `, ${tally.ungraded} not marked` : ''}.`;
  if (!tally.missed) return { title: 'Set done', text: how };
  return { title: 'Set done', text: `${how} The ${tally.missed === 1 ? 'one' : tally.missed} you missed ${tally.missed === 1 ? 'comes' : 'come'} back in Review your mistakes.` };
}
