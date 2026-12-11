import type { CurriculumGloss, CurriculumQuestion } from '../types';
import { typedAnswerMatch } from '../../shared/typed-answer.js';
// Typed answers match as the checkpoint grades them on the server
// (shared/typed-answer.js): case, spacing, punctuation and accents aside.
export { typedAnswerMatch } from '../../shared/typed-answer.js';
export type TypedAnswerMatch = { correct: boolean; accentsMissed: string | null };
// Under typed answers, in lessons and the level checkpoint: how they're graded.
export const TYPED_ANSWER_HINT = 'Spelling and word order count. Capitals, punctuation and spaces don’t, and a missed accent is shown, not marked wrong.';

export function curriculumAnswer(question: CurriculumQuestion, response: string): { correct: boolean; message: string } {
  // Choice IDs are opaque: never apply forgiving text matching to them.
  const correct = question.choices?.length
    ? question.correct_answers.includes(response)
    : typedAnswerMatch(question.correct_answers, response).correct;
  return { correct, message: correct ? 'Correct.' : `${question.feedback.error} Try this: ${question.feedback.remediation}` };
}

// A question prompt in parts, for the lesson player: the ask ("What does
// this mean?"), the sentence it is about, the sentence's language (French
// gets a listen button) and an English meaning when the prompt gives one.
// Authored prompts read "<ask>? <sentence>" or "<ask>: <sentence>", with an
// optional " Meaning: <english>" at the end.
export type QuestionParts = { ask: string; text: string | null; lang: 'fr' | 'en' | null; meaning: string | null };
const FRENCH_SUBJECT = /^(what does this mean|complete the missing)/i;
const ENGLISH_SUBJECT = /^(which french wording|write this in french|translate|build the french sentence|reconstruct this)/i;
export function questionParts(prompt: string): QuestionParts {
  const trimmed = prompt.trim();
  const split = /^(.+?)([?:])\s+(\S[\s\S]*)$/.exec(trimmed);
  if (!split) return { ask: trimmed, text: null, lang: null, meaning: null };
  const [, head, mark, rest] = split;
  const meaningAt = rest.lastIndexOf(' Meaning: ');
  const text = (meaningAt >= 0 ? rest.slice(0, meaningAt) : rest).trim();
  const meaning = meaningAt >= 0 ? rest.slice(meaningAt + ' Meaning: '.length).trim() || null : null;
  const question = /^(what|which|how|who|where|when|why)\b/i.test(head);
  return {
    ask: `${head}${mark === '?' || question ? '?' : ''}`,
    text,
    lang: FRENCH_SUBJECT.test(head) ? 'fr' : ENGLISH_SUBJECT.test(head) ? 'en' : null,
    meaning,
  };
}
// Display text for a question's correct answer(s): choice ids resolve to
// their choice labels, free-text answers render as authored.
export function curriculumCorrectAnswerText(question: CurriculumQuestion): string {
  return question.correct_answers.map(value => question.choices?.find(choice => choice.id === value)?.text ?? value).join(' / ');
}
// Mastery prompts may embed a word bank: "… Word bank: Sami. / je /
// m'appelle". Splits it into the bare prompt plus the bank tokens, in
// authored order. Returns null when the prompt carries no usable bank.
export type WordBank = { prompt: string; tokens: string[] };
export function parseWordBank(prompt: string): WordBank | null {
  const marker = 'Word bank:';
  const at = prompt.indexOf(marker);
  if (at < 0) return null;
  const tokens = prompt.slice(at + marker.length).split('/').map(token => token.trim()).filter(Boolean);
  if (!tokens.length) return null;
  return { prompt: prompt.slice(0, at).trim(), tokens };
}
// FRA-255: a mastery question's bank. The FRA-249 word_bank (distractors
// included) wins; before it, the bank parsed from the prompt. Null when the
// question has neither.
export function masteryBank(question: CurriculumQuestion): WordBank | null {
  const parsed = parseWordBank(question.prompt);
  const tokens = question.word_bank?.map(token => token.trim()).filter(Boolean) ?? [];
  if (tokens.length) return { prompt: parsed ? parsed.prompt : question.prompt, tokens };
  return parsed;
}

// FRA-255: a reading passage cut into text and words. A word or phrase with
// a lesson gloss (FRA-249) carries it; every other word carries null, so
// the reader can still look it up. Glosses match whole words, any case and
// either apostrophe, longest first; a phrase becomes one segment.
export type PassageSegment = { kind: 'text'; text: string } | { kind: 'word'; text: string; gloss: CurriculumGloss | null };
const WORD = /[\p{L}\p{M}\p{N}]+(?:['’-][\p{L}\p{M}\p{N}]+)*/gu;
const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function glossRanges(text: string, glosses: readonly CurriculumGloss[]) {
  const ranges: { start: number; end: number; gloss: CurriculumGloss }[] = [];
  const ordered = [...glosses].filter(gloss => gloss.text.trim()).sort((a, b) => b.text.trim().length - a.text.trim().length);
  for (const gloss of ordered) {
    const pattern = escapeRegExp(gloss.text.trim().normalize('NFC')).replace(/['’]/g, "['’]").replace(/\s+/g, '\\s+');
    const find = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${pattern}(?![\\p{L}\\p{M}\\p{N}])`, 'giu');
    for (const match of text.matchAll(find)) {
      const start = match.index;
      const end = start + match[0].length;
      if (!ranges.some(range => start < range.end && end > range.start)) ranges.push({ start, end, gloss });
    }
  }
  return ranges.sort((a, b) => a.start - b.start);
}
function plainSegments(text: string): PassageSegment[] {
  const segments: PassageSegment[] = [];
  let at = 0;
  for (const match of text.matchAll(WORD)) {
    if (match.index > at) segments.push({ kind: 'text', text: text.slice(at, match.index) });
    segments.push({ kind: 'word', text: match[0], gloss: null });
    at = match.index + match[0].length;
  }
  if (at < text.length) segments.push({ kind: 'text', text: text.slice(at) });
  return segments;
}
export function passageSegments(passage: string, glosses: readonly CurriculumGloss[] = []): PassageSegment[] {
  const text = passage.normalize('NFC');
  const segments: PassageSegment[] = [];
  let at = 0;
  for (const range of glossRanges(text, glosses)) {
    segments.push(...plainSegments(text.slice(at, range.start)));
    segments.push({ kind: 'word', text: text.slice(range.start, range.end), gloss: range.gloss });
    at = range.end;
  }
  segments.push(...plainSegments(text.slice(at)));
  return segments;
}
