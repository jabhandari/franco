// FRA-249: applies a level's enrichment file (content/curriculum/<LEVEL>.enrichment.json)
// to its lesson packs. Used by scripts/build-subtopic-lessons.mjs, the offline
// authoring tool; pure, so the tests run it too.
//
// An enriched level gets:
// - topic and lesson readings as a glossed passage (reading.passage, reading.glosses);
//   `french` and `english` carry the passage and its translation;
// - every mastery word bank moved out of the prompt into word_bank, with
//   distractors, in a fixed shuffled order (the migration of the in-prompt banks);
// - the topic's common_mistakes;
// - the enrichment file's version, so the packs re-enter editorial review.
import { createHash } from 'node:crypto';
import { WORD_BANK_MARKER } from '../server/curriculum-contract.js';

/** The prompt without its "Word bank: a / b" tail, and those tokens (null when none). */
export function splitWordBank(prompt) {
  const at = prompt.indexOf(WORD_BANK_MARKER);
  if (at < 0) return { prompt, tokens: null };
  const tokens = prompt.slice(at + WORD_BANK_MARKER.length).split('/').map(token => token.trim()).filter(Boolean);
  return { prompt: prompt.slice(0, at).trim(), tokens };
}

// Same order on every build (seeded by the question id), never the answer's.
export function bankOrder(tokens, seed) {
  const keyed = tokens.map((token, index) => ({ token, key: createHash('sha256').update(`${seed}:${index}:${token}`).digest('hex') }));
  const order = keyed.sort((a, b) => a.key.localeCompare(b.key)).map(entry => entry.token);
  return order.every((token, index) => token === tokens[index]) ? [...order.slice(1), order[0]] : order;
}

/**
 * Moves a mastery question's bank into word_bank. `answerTokens` are the
 * tokens that build the answer; an in-prompt bank must hold exactly those.
 */
export function withWordBank(question, answerTokens, distractors) {
  const { prompt, tokens } = splitWordBank(question.prompt);
  if (tokens && [...tokens].sort().join('\n') !== [...answerTokens].sort().join('\n')) throw new Error(`${question.id}: the in-prompt word bank does not match the answer`);
  if (!distractors?.length) throw new Error(`${question.id}: word bank distractors are missing`);
  return { ...question, prompt, word_bank: bankOrder([...answerTokens, ...distractors], question.id) };
}

const reading = (base, passage, english, glosses) => ({ ...base, french: passage, english, passage, glosses });

/** A subtopic lesson built by the generator, enriched. `tokens` build its answer. */
export function enrichLesson(lesson, entry, tokens, version) {
  if (!entry) throw new Error(`${lesson.subtopic_id}: no enrichment entry`);
  const [mastery, ...rest] = lesson.mastery;
  return {
    ...lesson,
    reading: reading(lesson.reading, entry.passage, entry.english, entry.glosses),
    mastery: [withWordBank(mastery, tokens, entry.distractors), ...rest],
    version,
  };
}

/** A topic pack (its subtopic lessons already built), enriched. */
export function enrichPack(pack, entry, version) {
  if (!entry) throw new Error(`${pack.topic_id}: no enrichment entry`);
  const mastery = pack.mastery.map(question => {
    const distractors = entry.mastery_distractors?.[question.id];
    return withWordBank(question, question.correct_answers[0].split(/\s+/).filter(Boolean), distractors);
  });
  return {
    ...pack,
    version,
    reading: reading(pack.reading, pack.reading.passage ?? pack.reading.french, pack.reading.english, entry.reading_glosses),
    mastery,
    common_mistakes: entry.common_mistakes,
  };
}
