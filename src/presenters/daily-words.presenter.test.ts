// Unit checks for the FRA-155 daily-words presenter.
import { dailyWordsPath, wordMeta, questionHeading, practiceProgress, nextQuestion, wordsCardAction, wordsHistoryPath, historyDayLabel } from './daily-words.presenter.ts';
import type { DailyWord, WordQuestion } from '../api/client.ts';

function assert(cond: boolean, message: string) {
  if (!cond) throw new Error(`FAIL: ${message}`);
  console.log(`ok - ${message}`);
}

const word: DailyWord = { id: 'w-a1-001', word: 'maison', level: 'A1', gloss: 'house', part_of_speech: 'noun', example_fr: 'Ma maison est petite.', example_en: 'My house is small.', is_recycled: false };
const recycled: DailyWord = { ...word, id: 'w-a1-002', is_recycled: true };
const q = (id: string, type: WordQuestion['type']): WordQuestion => ({ id, word_id: word.id, type, prompt: 'p', choices: [] });

assert(dailyWordsPath('America/Toronto') === '/api/me/words/today?tz=America%2FToronto', 'dailyWordsPath: tz is encoded');
assert(wordMeta(word) === 'noun', 'wordMeta: plain part of speech');
assert(wordMeta(recycled) === 'noun · Review', 'wordMeta: recycled words are labelled Review');
assert(questionHeading(q('a', 'meaning')) === 'What does it mean?', 'questionHeading: meaning');
assert(questionHeading(q('a', 'word')) === 'Find the French word', 'questionHeading: word');
assert(questionHeading(q('a', 'blank')) === 'Complete the sentence', 'questionHeading: blank');
assert(practiceProgress(3, 10) === '3 of 10 answered', 'practiceProgress: in progress');
assert(practiceProgress(10, 10) === 'Done for today — come back tomorrow', 'practiceProgress: completed');
assert(practiceProgress(0, 0) === '0 of 0 answered', 'practiceProgress: empty day does not claim completion');
const questions = [q('q1', 'meaning'), q('q2', 'word')];
assert(nextQuestion(questions, {})?.id === 'q1', 'nextQuestion: first unanswered');
assert(nextQuestion(questions, { q1: { correct: true } })?.id === 'q2', 'nextQuestion: skips answered');
assert(nextQuestion(questions, { q1: { correct: true }, q2: { correct: false } }) === null, 'nextQuestion: null when all answered (wrong answers still count as answered)');

console.log('daily-words.presenter checks passed');

// wordsCardAction: the Today card's link.
assert(wordsCardAction({ answered_count: 0, total_questions: 10, completed: false }) === 'Quiz me on these →', 'card action: fresh');
assert(wordsCardAction({ answered_count: 3, total_questions: 10, completed: false }) === 'Keep going: 3 of 10 answered →', 'card action: in progress');
assert(wordsCardAction({ answered_count: 10, total_questions: 10, completed: true }) === 'See them again →', 'card action: done');

// History: path + day labels.
assert(wordsHistoryPath('UTC') === '/api/me/words/history?tz=UTC', 'history path carries tz');
assert(historyDayLabel('2026-10-16', '2026-10-17') === 'Yesterday', 'history label: the day before is Yesterday');
assert(historyDayLabel('2026-10-15', '2026-10-17') === 'Thu, Oct 15', 'history label: older days show weekday + date');

// wordOfTheDay (FRA-271): one bank word a day, the same for every visitor.
{
  const { wordOfTheDay, FALLBACK_WORD_OF_DAY } = await import('./daily-words.presenter.ts');
  const bank = [
    { id: 'b1', word: 'la flânerie', level: 'B2', gloss: 'strolling', part_of_speech: 'noun', example_fr: 'Vive la flânerie.', example_en: 'Long live strolling.' },
    { id: 'b2', word: 'davantage', level: 'B2', gloss: 'more', part_of_speech: 'adverb', example_fr: '', example_en: '' },
  ];
  const first = wordOfTheDay(bank, '2026-12-08');
  const next = wordOfTheDay(bank, '2026-12-09');
  assert(first.word !== next.word, 'wordOfTheDay: the word changes the next day');
  assert(wordOfTheDay(bank, '2026-12-08').word === first.word, 'wordOfTheDay: same date, same word');
  assert(wordOfTheDay(bank, '2026-12-10').word === first.word, 'wordOfTheDay: wraps around the bank');
  const plain = first.word === 'davantage' ? first : next;
  assert(plain.meta === 'adverb · B2 · more', 'wordOfTheDay: meta is part of speech, level, gloss');
  assert(plain.example === undefined, 'wordOfTheDay: no empty example');
  assert(wordOfTheDay([], '2026-12-08') === FALLBACK_WORD_OF_DAY, 'wordOfTheDay: empty bank falls back');
  assert(wordOfTheDay(bank, 'not-a-date') === FALLBACK_WORD_OF_DAY, 'wordOfTheDay: bad date falls back');
}
