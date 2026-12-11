// FRA-155 presenter: pure shaping for the Words of the Day card and page.
// No JSX, no hooks, no side effects. The server owns selection and grading
// (server/words-of-day.js); this module owns how the payload reads.
import type { DailyWord, WordQuestion } from '../api/client.js';
import { browserTimeZone } from './streak.presenter.ts';

/** API path for today's words, scoped to the learner's timezone. */
export function dailyWordsPath(timeZone: string = browserTimeZone()): string {
  return `/api/me/words/today?tz=${encodeURIComponent(timeZone || 'UTC')}`;
}

/** "noun" / "verb · Review" — part of speech plus the recycle label. */
export function wordMeta(word: DailyWord): string {
  const parts: string[] = [word.part_of_speech];
  if (word.is_recycled) parts.push('Review');
  return parts.join(' · ');
}

/** API path for the review history (last 7 days before today). */
export function wordsHistoryPath(timeZone: string = browserTimeZone()): string {
  return `/api/me/words/history?tz=${encodeURIComponent(timeZone || 'UTC')}`;
}

/** "Yesterday" for the day before todayStr, else "Thu, Oct 15". */
export function historyDayLabel(date: string, today: string): string {
  const prev = new Date(`${today}T12:00:00Z`);
  prev.setUTCDate(prev.getUTCDate() - 1);
  if (prev.toISOString().slice(0, 10) === date) return 'Yesterday';
  return new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
}

/** Short heading per question type, shown above each practice question. */
export function questionHeading(question: WordQuestion): string {
  if (question.type === 'meaning') return 'What does it mean?';
  if (question.type === 'word') return 'Find the French word';
  return 'Complete the sentence';
}

/** "3 of 10 answered" — or the finished state for the day. */
export function practiceProgress(answeredCount: number, totalQuestions: number): string {
  if (totalQuestions > 0 && answeredCount >= totalQuestions) return 'Done for today — come back tomorrow';
  return `${answeredCount} of ${totalQuestions} answered`;
}

/** The Today words card's link: start, carry on, or look again. */
export function wordsCardAction(data: { answered_count: number; total_questions: number; completed: boolean }): string {
  if (data.completed) return 'See them again →';
  if (data.answered_count > 0) return `Keep going: ${practiceProgress(data.answered_count, data.total_questions)} →`;
  return 'Quiz me on these →';
}

/** First question the learner has not answered yet (null when complete). */
export function nextQuestion(questions: WordQuestion[], answered: Record<string, { correct: boolean }>): WordQuestion | null {
  return questions.find((q) => !answered[q.id]) || null;
}

/** A row of the public word bank (GET /api/content/v1/vocab-words). */
export type BankWord = Omit<DailyWord, 'is_recycled'>;
export type WordOfDayView = { word: string; meta: string; example?: string };

/** The level the sign-up page's "Mot du jour" comes from. */
export const AUTH_WORD_LEVEL = 'B2';

/** The board's word, shown when the bank can't be reached or is empty. */
export const FALLBACK_WORD_OF_DAY: WordOfDayView = {
  word: 'la flânerie',
  meta: 'noun · B2 · strolling with no destination',
  example: 'Le dimanche, c’est le jour de la flânerie.',
};

/** Days since 1970-01-01 for a YYYY-MM-DD date, so every visitor sees the same word that day. */
function dayNumber(date: string): number {
  return Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
}

/**
 * FRA-271: one published word a day for the sign-up page, the same for every
 * visitor on a given date. Falls back to the board's word for an empty bank
 * or a bad date.
 */
export function wordOfTheDay(words: readonly BankWord[], date: string): WordOfDayView {
  const day = dayNumber(date);
  if (!words.length || !Number.isFinite(day)) return FALLBACK_WORD_OF_DAY;
  const pick = words[((day % words.length) + words.length) % words.length];
  const meta = [pick.part_of_speech, pick.level, pick.gloss].filter(Boolean).join(' · ');
  return { word: pick.word, meta, ...(pick.example_fr ? { example: pick.example_fr } : {}) };
}
