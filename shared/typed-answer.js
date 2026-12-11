// A typed answer against the authored answers, shared by the lesson player
// (src/presenters/curriculum.presenter.ts) and the level checkpoint, which
// grades on the server (server/checkpoints.js), so both accept the same
// answers.
//
// Lessons assess letters and their order, independent of typing conventions:
// case, spaces, punctuation, apostrophe style (’ or '), œ/æ and accents.

/** The comparison key: what a typed or built answer is graded on. @param {string} value */
export const typedAnswerKey = value => value.normalize('NFD').toLocaleLowerCase('fr').replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[^\p{L}\p{N}]/gu, '');
// The same, but accents count: tells a right answer typed without them.
/** @param {string} value */
const normalizeAccented = value => value.normalize('NFC').toLocaleLowerCase('fr').replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[^\p{L}\p{N}]/gu, '');

/**
 * `accentsMissed` is the authored answer when the letters match but an
 * accent is off, so feedback can show the right spelling without marking
 * the answer wrong.
 * @param {readonly string[]} answers
 * @param {string} response
 * @returns {{ correct: boolean, accentsMissed: string | null }}
 */
export function typedAnswerMatch(answers, response) {
  const typed = typedAnswerKey(response);
  const match = typed ? answers.find(answer => typedAnswerKey(answer) === typed) : undefined;
  if (match === undefined) return { correct: false, accentsMissed: null };
  const exact = answers.some(answer => normalizeAccented(answer) === normalizeAccented(response));
  return { correct: true, accentsMissed: exact ? null : match };
}
