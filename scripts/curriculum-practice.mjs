// FRA-326: authored practice for textbook lessons.
// content/curriculum/practice/<topic_id>.json replaces a subtopic lesson's
// generated practice (examples, Quick check, Your turn, Read, Master it and
// the writing task) and sets the topic's common mistakes for Watch out.
// Used by scripts/build-subtopic-lessons.mjs, the offline authoring tool;
// pure, so the tests run it too. The built packs still pass lessonErrors and
// go through AI review and /review like every generated pack.
import { bankOrder } from './curriculum-enrichment.mjs';

const text = value => typeof value === 'string' && value.trim().length > 0;
const texts = (value, min, max) => Array.isArray(value) && value.length >= min && value.length <= max && value.every(text);
const isObject = value => typeof value === 'object' && value !== null && !Array.isArray(value);
const LESSON_KEYS = ['examples', 'quick_check', 'your_turn', 'master_it', 'reading', 'task'];
const QUIZ_KEYS = ['quick_check', 'your_turn', 'master_it'];

// One list of authored items: its size, then each item's own check.
function listErrors(entry, id, key, min, max, check) {
  const items = entry[key];
  if (!Array.isArray(items) || items.length < min || items.length > max) return [`${id}.${key}: needs ${min}–${max} items`];
  return items.flatMap((item, index) => (isObject(item) ? check(item, `${id}.${key}[${index}]`) : [`${id}.${key}[${index}]: must be an object`]));
}

// Quick check (multiple choice), Your turn (typed) and Master it (word bank).
function questionErrors(entry, id, sizes) {
  return [
    ...listErrors(entry, id, 'quick_check', ...sizes.quick_check, (item, path) => {
      const errors = [];
      if (!text(item.prompt)) errors.push(`${path}: missing prompt`);
      if (!texts(item.choices, 2, 4) || new Set(item.choices.map(choice => choice.trim())).size !== item.choices.length) errors.push(`${path}: needs 2–4 different choices`);
      else if (!Number.isInteger(item.answer) || item.answer < 0 || item.answer >= item.choices.length) errors.push(`${path}: answer must be the index of a choice`);
      if (!text(item.why)) errors.push(`${path}: missing why`);
      return errors;
    }),
    ...listErrors(entry, id, 'your_turn', ...sizes.your_turn, (item, path) => {
      const errors = [];
      if (!text(item.prompt)) errors.push(`${path}: missing prompt`);
      if (!texts(item.answers, 1, 8)) errors.push(`${path}: needs 1–8 accepted answers`);
      if (!text(item.why)) errors.push(`${path}: missing why`);
      return errors;
    }),
    ...listErrors(entry, id, 'master_it', ...sizes.master_it, (item, path) => {
      const errors = [];
      if (!text(item.prompt) || !text(item.answer)) errors.push(`${path}: needs prompt and answer`);
      if (!texts(item.distractors, 1, 4)) errors.push(`${path}: needs 1–4 distractors`);
      else if (text(item.answer)) {
        // A distractor that matches an answer tile shows as two identical chips. Case counts: Mexicain/mexicain is a fair trap.
        const bare = word => word.replace(/[^\p{L}\p{N}'’-]/gu, '');
        const answerTiles = new Set(tiles(item.answer).map(bare));
        for (const distractor of item.distractors) if (answerTiles.has(bare(distractor))) errors.push(`${path}: distractor "${distractor}" is already a word in the answer`);
        if (new Set(item.distractors.map(d => d.toLowerCase())).size !== item.distractors.length) errors.push(`${path}: distractors repeat`);
      }
      return errors;
    }),
  ];
}

/** Readable errors for a topic's authored quiz; empty when valid. */
export function topicQuizErrors(quiz, topicId) {
  const id = `${topicId}.topic_quiz`;
  if (!isObject(quiz)) return [`${id}: must be an object`];
  return [
    ...Object.keys(quiz).filter(key => !QUIZ_KEYS.includes(key)).map(key => `${id}: unknown field "${key}"`),
    ...questionErrors(quiz, id, { quick_check: [4, 5], your_turn: [3, 5], master_it: [1, 3] }),
  ];
}

/** Readable errors for one lesson's authored practice; empty when valid. */
export function practiceErrors(entry, id) {
  if (!isObject(entry)) return [`${id}: practice must be an object`];
  const errors = Object.keys(entry).filter(key => !LESSON_KEYS.includes(key)).map(key => `${id}: unknown field "${key}"`);
  errors.push(...questionErrors(entry, id, { quick_check: [2, 5], your_turn: [1, 5], master_it: [1, 2] }));
  errors.push(...listErrors(entry, id, 'examples', 1, 3, (item, path) => (text(item.french) && text(item.english) ? [] : [`${path}: needs french and english`])));
  const reading = entry.reading;
  if (!isObject(reading) || !text(reading.passage) || !text(reading.english) || !Array.isArray(reading.glosses)) errors.push(`${id}.reading: needs passage, english and glosses`);
  const task = entry.task;
  if (!isObject(task) || !text(task.prompt) || !texts(task.rubric, 1, 4) || !text(task.model) || !text(task.model_translation)) errors.push(`${id}.task: needs prompt, 1–4 rubric points, model and model_translation`);
  return errors;
}

// A sentence's word-bank tiles: words only, so a lone "?" or "!" is never a tile.
const tiles = sentence => sentence.split(/\s+/).filter(token => /[\p{L}\p{N}]/u.test(token));

// The player's question shapes from authored items. `why` reaches feedback.
function buildQuestions(entry, id, rule, provenance) {
  const feedback = why => ({ rule, error: 'Not quite.', remediation: why });
  const recognition = entry.quick_check.map((item, index) => ({
    id: `${id}-qc${index + 1}`, prompt: item.prompt,
    choices: item.choices.map((choice, choiceIndex) => ({ id: String(choiceIndex), text: choice })),
    correct_answers: [String(item.answer)], feedback: feedback(item.why), provenance,
  }));
  const guided = entry.your_turn.map((item, index) => ({
    id: `${id}-yt${index + 1}`, prompt: item.prompt, correct_answers: item.answers, feedback: feedback(item.why), provenance,
  }));
  const mastery = entry.master_it.map((item, index) => {
    const questionId = `${id}-mi${index + 1}`;
    return {
      id: questionId, prompt: `Build the French sentence: ${item.prompt}`, correct_answers: [item.answer],
      word_bank: bankOrder([...tiles(item.answer), ...item.distractors], questionId),
      feedback: feedback(`The answer is: ${item.answer}`), provenance,
    };
  });
  return { recognition, guided, mastery };
}

/**
 * A topic pack with its own questions replaced by the authored topic quiz:
 * the knowledge check that spans the topic's lessons, used by review and
 * checkpoints alongside each lesson's questions.
 */
export function applyTopicQuiz(pack, quiz, provenance) {
  const errors = topicQuizErrors(quiz, pack.topic_id);
  if (errors.length) throw new Error(`Invalid topic quiz: ${errors.join('; ')}`);
  const { recognition, guided, mastery } = buildQuestions(quiz, `${pack.topic_id}-quiz`, pack.feedback?.rule ?? pack.explanation, provenance);
  return { ...pack, recognition, guided_production: guided, mastery };
}

/** A generated subtopic lesson with its practice replaced by the authored entry. */
export function applyPractice(lesson, entry, provenance) {
  const errors = practiceErrors(entry, lesson.subtopic_id);
  if (errors.length) throw new Error(`Invalid practice: ${errors.join('; ')}`);
  const id = lesson.subtopic_id;
  const { recognition, guided, mastery } = buildQuestions(entry, id, lesson.feedback.rule, provenance);
  return {
    ...lesson,
    example_items: entry.examples.map(example => ({ french: example.french, english: example.english, provenance })),
    recognition, guided_production: guided, mastery,
    reading: { ...lesson.reading, french: entry.reading.passage, english: entry.reading.english, passage: entry.reading.passage, glosses: entry.reading.glosses },
    realistic_use: { prompt: entry.task.prompt, rubric: entry.task.rubric, model: entry.task.model, model_translation: entry.task.model_translation },
  };
}
