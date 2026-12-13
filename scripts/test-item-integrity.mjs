// FRA-300 / FRA-301: the "can a learner answer this?" check that guards
// import, publish and serving. Pure checks; the SQL twin is compared with
// this one against real Postgres in test-item-integrity-api.mjs.
import assert from 'node:assert/strict';
import { answerableSql, isAnswerable, isPlayableAudio, unanswerableItems, unanswerableReason, wordBankBuildsAnswer } from '../server/item-integrity.js';
import { evaluate } from '../server/evaluate.js';
import { validateContentRevision } from '../server/content-contract.js';

const wordOrder = (tokens, answer) => ({ item_type: 'word_order', response_json: { tokens, answer }, evaluation_json: { mode: 'token_order' } });
// Grading is the source of truth: a bank that "builds" the answer must grade
// correct when the learner taps the tokens in the answer's order.
const gradesCorrect = (tokens, answer) => evaluate(wordOrder(tokens, answer), tokens);

// Solvable banks, including the ways grading folds text.
for (const [tokens, answer, ordered] of [
  [['fêté', 'Il', 'est'], 'Il est fêté.', ['Il', 'est', 'fêté']],
  [['mai', 'Il', '22', 'le', 'est', 'fêté'], 'Il est fêté le 22 mai.', ['Il', 'est', 'fêté', 'le', '22', 'mai']],
  [['marché', 'vient', 'Il', 'du'], 'Il vient du marché.', ['Il', 'vient', 'du', 'marché']],
  [['arrive', 'J.A.', 'Smith'], 'J.A. Smith arrive.', ['J.A.', 'Smith', 'arrive']],
  [['homme', "L'", 'arrive'], "L'homme arrive.", ["L'", 'homme', 'arrive']],
  [['bière', 'de la', 'Je', 'bois'], 'Je bois de la bière.', ['Je', 'bois', 'de la', 'bière']],
  [['Il', 'est', '.', 'là'], 'Il est là.', ['Il', 'est', 'là', '.']],
]) {
  assert.equal(wordBankBuildsAnswer(tokens, answer), true, `${answer} should be buildable`);
  assert.equal(gradesCorrect(ordered, answer), true, `${answer} grades correct in order`);
}

// The three FRA-300 causes, and other banks no order can solve.
for (const [tokens, answer, why] of [
  [['est', 'fêté', 'Il', 'le', 'mai'], 'Il est fêté le 22 mai.', 'number dropped'],
  [['Il', 'vient', 'de', 'le', 'marché'], 'Il vient du marché.', 'du split into de + le'],
  [['Il', 'va', 'à', 'le', 'parc'], 'Il va au parc.', 'au split into à + le'],
  [['Smith', 'arrive'], 'J.A. Smith arrive.', 'initials dropped'],
  [['Je', 'ne', 'viens', 'pas', 'demain'], 'Je viens demain.', 'extra words'],
  [['bière', 'la de', 'Je', 'bois'], 'Je bois de la bière.', 'multi-word token in the wrong order'],
  [['Bonjour'], 'Bonjour', 'a one-token bank'],
  [['.', '!'], '', 'no words at all'],
  ['Il est', 'Il est', 'tokens are not a list'],
]) {
  assert.equal(wordBankBuildsAnswer(tokens, answer), false, `${why}: ${answer}`);
  if (Array.isArray(tokens) && tokens.length > 1 && answer) assert.equal(gradesCorrect(tokens, answer), false, `${why}: grading agrees`);
}

// A bank with no stored answer grades against its own tokens.
assert.equal(isAnswerable({ item_type: 'word_order', response_json: { tokens: ['Je', 'suis'] }, evaluation_json: { mode: 'token_order' } }), true);
// The answer may live in evaluation_json, as wordOrderReference allows.
assert.equal(isAnswerable({ item_type: 'word_order', response_json: { tokens: ['suis', 'Je'] }, evaluation_json: { mode: 'token_order', answer: 'Je suis' } }), true);
assert.equal(unanswerableReason(wordOrder(['est', 'Il'], 'Il est là.')), 'the word bank does not build the answer');
// The card submits a token array, so a matching bank still can't be answered
// unless grading uses token_order: exact compares the array as "Je,suis".
for (const evaluation_json of [{ mode: 'exact' }, { mode: 'normalized_text' }, {}]) {
  const item = { item_type: 'word_order', response_json: { tokens: ['suis', 'Je'], answer: 'Je suis' }, evaluation_json };
  assert.equal(unanswerableReason(item), 'word_order needs the token_order evaluator');
  assert.equal(evaluate(item, ['Je', 'suis']), false, 'grading agrees: correct order still fails');
}

// FRA-301: choice cards (multiple choice, reading, listening) need two choices; every item needs a revision.
const choices = [{ id: 'a', text: 'Oui' }, { id: 'b', text: 'Non' }];
assert.equal(unanswerableReason({ item_type: 'reading', response_json: { answer: 'En 1935, il devient militant.' }, evaluation_json: { mode: 'exact' } }), 'reading needs at least two choices');
assert.equal(unanswerableReason({ item_type: 'reading', response_json: { choices, answer: 'a' }, evaluation_json: { mode: 'choice' } }), null);
assert.equal(unanswerableReason({ item_type: 'multiple_choice', response_json: { choices: choices.slice(0, 1), answer: 'a' }, evaluation_json: { mode: 'choice' } }), 'multiple_choice needs at least two choices');
assert.equal(unanswerableReason({ item_type: 'multiple_choice', response_json: { choices, answer: 'a' }, evaluation_json: { mode: 'choice' } }), null);
// A choice card is answerable only when grading accepts one of the picks it shows.
const choiceCard = (type, response, evaluation = { mode: 'choice' }) => ({ item_type: type, response_json: response, evaluation_json: evaluation });
const picksThatGrade = (item) => item.response_json.choices.filter((choice) => String(choice.text ?? '').trim() && evaluate(item, choice.id ?? choice.key)).length;
for (const [item, why] of [
  [choiceCard('reading', { choices }), 'reading needs an answer that names one of its choices'],
  [choiceCard('multiple_choice', { choices, answer: 'z' }), 'multiple_choice needs an answer that names one of its choices'],
  [choiceCard('reading', { choices, answer: 'a' }, { mode: 'exact' }), 'reading needs the choice evaluator'],
  [choiceCard('multiple_choice', { choices: [{ id: 'a', text: 'Oui' }, { id: 'b', text: ' ' }], answer: 'a' }), 'multiple_choice needs at least two choices'],
  [{ ...choiceCard('listening', { answer: 'bonjour' }, { mode: 'normalized_text' }), has_audio: true }, 'listening needs at least two choices'],
  // Only those three render as a choice card in Practice: a cloze gets the
  // typing card, so it can't be graded by picking, even with good choices.
  [choiceCard('cloze', { choices, answer: 'a' }), "cloze can't use the choice evaluator: only multiple_choice, reading and listening show choices"],
  [choiceCard('cloze', { answer: 'a' }), "cloze can't use the choice evaluator: only multiple_choice, reading and listening show choices"],
]) {
  assert.equal(unanswerableReason(item), why);
  // Where the card shows two choices, grading accepts none of them.
  if (!why.includes('two choices') && !why.includes('show choices') && item.evaluation_json.mode === 'choice') assert.equal(picksThatGrade(item), 0, `${why}: grading agrees`);
}
// A listening question is about its clip: without one it can't be answered,
// however good its choices (a row says has_audio, a contract item lists media).
const listeningCard = (extra) => ({ ...choiceCard('listening', { choices, answer: 'b' }), ...extra });
// A clip needs an absolute http(s) URL: AudioPlayer shows nothing for a blank src.
const clip = (url) => ({ media: [{ kind: 'audio', url }] });
for (const extra of [{}, { has_audio: false }, { media: [] }, { media: [{ kind: 'image', url: 'https://example.test/a.png' }] }, { has_audio: 'true' },
  clip(''), clip('   '), clip('clip.mp3'), clip('/a.mp3'), clip('https://'), clip('https://example.test/a b.mp3'), clip(null),
  // A URL new URL() can't parse, or not http(s): the player can't load it either.
  clip('http://%'), clip('https://example.test:99999/a.mp3'), clip('http://999.1.1.1/a.mp3'), clip('ftp://example.test/a.mp3'),
  clip('http://example..test/a.mp3'), clip('http://example.test/a\u00a0b.mp3'),
  // The card plays the first clip, so a broken one beside a good one still fails.
  { media: [{ kind: 'audio', url: '' }, { kind: 'audio', url: 'https://example.test/a.mp3' }] },
  { media: [{ kind: 'audio', url: 'https://example.test/a.mp3' }, { kind: 'audio', url: 'http://%' }] }])
  assert.equal(unanswerableReason(listeningCard(extra)), 'listening needs an audio clip', JSON.stringify(extra));
const playable = ['https://example.test/a.mp3', 'http://www.archive.org/download/a.mp3', 'https://upload.wikimedia.org/wikipedia/commons/4/4b/Fr-bonjour.ogg',
  'https://example.test:8443/a.mp3', 'https://example.test/a.mp3?token=1#t=2', 'http://localhost/a.mp3'];
for (const url of playable) {
  assert.equal(unanswerableReason(listeningCard(clip(url))), null, `a contract item lists its clip: ${url}`);
  // Everything the pattern accepts, new URL() parses as http(s).
  assert.ok(['http:', 'https:'].includes(new URL(url).protocol), url);
}
assert.equal(isPlayableAudio({ kind: 'image', url: 'https://example.test/a.png' }), false, 'an image is not a clip');
// Other media beside the clip don't matter.
assert.equal(unanswerableReason(listeningCard({ media: [{ kind: 'image', url: ' ' }, { kind: 'audio', url: 'https://example.test/a.mp3' }] })), null);
for (const item of [
  listeningCard({ has_audio: true }),
  // Legacy imports store the answer as the choice text; grading accepts that pick.
  choiceCard('multiple_choice', { choices: [{ id: 'a', text: 'L’homme.' }, { id: 'b', text: 'Non' }], answer: "l'homme" }),
  // The answer may live in evaluation_json, and choices may use `key`.
  choiceCard('multiple_choice', { choices: [{ key: 'A', text: 'Oui' }, { key: 'B', text: 'Non' }] }, { mode: 'choice', answer: 'b' }),
]) {
  assert.equal(unanswerableReason(item), null, JSON.stringify(item.response_json));
  assert.equal(picksThatGrade(item), 1, `grading accepts one pick: ${JSON.stringify(item.response_json)}`);
}
for (const missing of [null, undefined]) assert.equal(unanswerableReason({ item_type: 'free_text', response_json: missing }), 'no current revision');
// Open-ended types only need a revision; a typed cloze is graded by text.
assert.equal(unanswerableReason({ item_type: 'cloze', response_json: { answer: 'parle' }, evaluation_json: { mode: 'exact' } }), null);
// A word-order card with the choice evaluator still fails on its evaluator.
assert.equal(unanswerableReason({ item_type: 'word_order', response_json: { choices, answer: 'a', tokens: ['Je', 'suis'] }, evaluation_json: { mode: 'choice' } }), 'word_order needs the token_order evaluator');
assert.equal(unanswerableReason({ item_type: 'free_text', response_json: { example: 'Je parle.' }, evaluation_json: { mode: 'rubric' } }), null);
// A typed answer is graded against a reference (evaluate()), so it needs one
// a learner can type; self-assessed and completion-graded items need none.
const typed = (type, response, evaluation) => ({ item_type: type, response_json: response, evaluation_json: evaluation });
for (const item of [
  typed('cloze', {}, { mode: 'exact' }),
  typed('cloze', { answer: '   ' }, { mode: 'exact' }),
  typed('cloze', { answer: '...' }, { mode: 'normalized_text' }),
  typed('cloze', { answer: { text: 'parle' } }, { mode: 'normalized_text' }),
  typed('vocabulary', {}, {}),
  // An explicit null still counts as the reference evaluate() grades against.
  typed('vocabulary', { expected: 'chat' }, { answer: null }),
  typed('vocabulary', { accepted_answers: ['', null] }, {}),
  typed('cloze', { answer: '?!' }, { mode: 'token_order' }),
]) {
  assert.equal(unanswerableReason(item), `${item.item_type} needs an answer to grade against`, JSON.stringify(item));
  for (const attempt of ['parle', 'chat', 'a']) assert.equal(evaluate(item, attempt), false, `grading agrees: ${JSON.stringify(item)}`);
}
for (const [item, attempt] of [
  [typed('cloze', { expected: 'parle' }, { mode: 'normalized_text' }), 'Parle'],
  [typed('cloze', {}, { mode: 'exact', answer: 'parle' }), 'parle'],
  [{ ...typed('listen_repeat', { answer: 'Bonjour' }, { scoring: 'exact_match_case_insensitive' }), has_audio: true }, 'bonjour'],
  [typed('vocabulary', { accepted_answers: ['chat'] }, {}), 'Chat'],
  [typed('vocabulary', { answer: 5 }, {}), '5'],
  [typed('writing_prompt', {}, { rubric: 'Explain why.' }), 'Parce que.'],
  [typed('cloze', {}, { mode: 'rubric' }), 'Une réponse.'],
  [typed('cloze', { answer: 'Je suis' }, { mode: 'token_order' }), 'je suis'],
]) {
  assert.equal(unanswerableReason(item), null, JSON.stringify(item));
  assert.equal(evaluate(item, attempt), true, `grading accepts it: ${JSON.stringify(item)}`);
}
// Graded on completion by the attempts endpoint, so no reference is needed.
for (const type of ['speaking_prompt', 'free_text', 'listen_repeat']) assert.equal(unanswerableReason({ ...typed(type, {}, { mode: 'exact' }), has_audio: true }), null, type);
// FRA-301: a listen-and-repeat card shows its answer controls only once its
// clip has played, so without a playable clip it can't be answered.
const listenRepeat = (extra) => ({ item_type: 'listen_repeat', response_json: { answer: 'Bonjour' }, evaluation_json: { mode: 'normalized_text' }, ...extra });
assert.equal(unanswerableReason(listenRepeat({ has_audio: true })), null);
assert.equal(unanswerableReason(listenRepeat(clip('https://example.test/a.mp3'))), null);
for (const extra of [{}, { has_audio: false }, clip(''), clip('http://%')])
  assert.equal(unanswerableReason(listenRepeat(extra)), 'listen_repeat needs an audio clip', JSON.stringify(extra));
// { clip: false } leaves the clip to the caller (the contract checks media on its own).
assert.equal(unanswerableReason(listenRepeat({}), { clip: false }), null);
assert.equal(unanswerableReason(listeningCard({}), { clip: false }), null);
// Contract-shaped items (type/response/evaluation) read the same.
assert.equal(unanswerableReason({ type: 'reading', response: { answer: 'x' }, evaluation: { mode: 'exact' } }), 'reading needs at least two choices');
assert.equal(unanswerableReason({ type: 'word_order', response: { tokens: ['du', 'Il', 'vient', 'marché'], answer: 'Il vient du marché.' }, evaluation: { mode: 'token_order' } }), null);

// The SQL twin uses the aliases it is given, and is never NULL (so NOT works).
const sql = answerableSql('ci', 'cr');
assert.match(sql, /^coalesce\(/);
assert.match(sql, /ci\.item_type/);
assert.match(sql, /cr\.response_json/);
assert.doesNotMatch(sql, /\b(i|r)\.(item_type|response_json|evaluation_json)\b/);

// Import and review edits reject the same items (content contract).
const revision = (type, response, evaluation) => validateContentRevision({ external_id: `integrity-${type}`, type, cefr: { level: 'A1', method: 'human_review' }, prompt: 'Prompt', response, evaluation });
assert.equal(revision('reading', { answer: 'x' }, { mode: 'exact' }).valid, false, 'reading without choices');
assert.equal(revision('reading', { choices, answer: 'a' }, { mode: 'choice' }).valid, true, 'reading with choices');
assert.equal(revision('reading', { choices }, { mode: 'choice' }).valid, false, 'reading without an answer');
assert.equal(revision('listening', { answer: 'bonjour' }, { mode: 'normalized_text' }).valid, false, 'listening without choices');
assert.equal(revision('listening', { choices, answer: 'a' }, { mode: 'choice' }).valid, true, 'listening with choices');
assert.equal(revision('word_order', { tokens: ['est', 'fêté', 'Il', 'le', 'mai'], answer: 'Il est fêté le 22 mai.' }, { mode: 'token_order' }).valid, false, 'missing number');
assert.equal(revision('word_order', { tokens: ['Il', 'vient', 'de', 'le', 'marché'], answer: 'Il vient du marché.' }, { mode: 'token_order' }).valid, false, 'split contraction');
assert.equal(revision('word_order', { tokens: ['Smith', 'arrive'], answer: 'J.A. Smith arrive.' }, { mode: 'token_order' }).valid, false, 'dropped initials');
assert.equal(revision('word_order', { tokens: ['22', 'mai', 'Il', 'est', 'fêté', 'le'], answer: 'Il est fêté le 22 mai.' }, { mode: 'token_order' }).valid, true, 'complete bank');
assert.equal(revision('word_order', { tokens: ['suis', 'Je'], answer: 'Je suis' }, { mode: 'exact' }).valid, false, 'word bank with the exact evaluator');

// FRA-321: direct importers check each item at its current revision.
const skippedItems = unanswerableItems([
  { id: 'reading-bare', item_type: 'reading', current_revision: 2 },
  { id: 'reading-fixed', item_type: 'reading', current_revision: 2 },
  { id: 'wo-text', item_type: 'word_order', current_revision: 1 },
  { id: 'dictation', item_type: 'dictation' },
  { id: 'no-revision', item_type: 'cloze', current_revision: 3 },
  { id: 'listening-clip', item_type: 'listening' },
  { id: 'listening-no-clip', item_type: 'listening' },
  { id: 'listening-mixed-clips', item_type: 'listening' },
  { id: 'listen-repeat-no-clip', item_type: 'listen_repeat' },
], [
  { item_id: 'reading-bare', revision: 1, response_json: { choices: [{ id: 'a', text: 'Oui' }, { id: 'b', text: 'Non' }], answer: 'a' }, evaluation_json: { mode: 'choice' } },
  { item_id: 'reading-bare', revision: 2, response_json: { answer: 'Une phrase.' }, evaluation_json: { mode: 'exact' } },
  { item_id: 'reading-fixed', revision: 2, response_json: { choices: [{ id: 'a', text: 'Oui' }, { id: 'b', text: 'Non' }], answer: 'a' }, evaluation_json: { mode: 'choice' } },
  { item_id: 'wo-text', revision: 1, response_json: JSON.stringify({ tokens: ['suis', 'Je'], answer: 'Je suis' }), evaluation_json: JSON.stringify({ mode: 'token_order' }) },
  { item_id: 'dictation', revision: 1, response_json: { answer: 'Bonjour' }, evaluation_json: { mode: 'normalized_text' } },
  { item_id: 'listen-repeat-no-clip', revision: 1, response_json: { answer: 'Bonjour' }, evaluation_json: { mode: 'normalized_text' } },
  ...['listening-clip', 'listening-no-clip', 'listening-mixed-clips'].map((item_id) => ({ item_id, revision: 1, response_json: { choices: [{ id: 'a', text: 'Oui' }, { id: 'b', text: 'Non' }], answer: 'b' }, evaluation_json: { mode: 'choice' } })),
], [
  { item_id: 'listening-clip', kind: 'audio', url: 'https://example.test/clip.mp3' },
  { item_id: 'listening-no-clip', kind: 'image', url: 'https://example.test/photo.png' },
  { item_id: 'listening-no-clip', kind: 'audio', url: '' },
  // The card plays the first clip: one good clip beside a broken one isn't enough.
  { item_id: 'listening-mixed-clips', kind: 'audio', url: 'https://example.test/clip.mp3' },
  { item_id: 'listening-mixed-clips', kind: 'audio', url: 'http://%' },
]);
assert.deepEqual([...skippedItems], [
  ['reading-bare', 'reading needs at least two choices'],
  ['no-revision', 'no current revision'],
  ['listening-no-clip', 'listening needs an audio clip'],
  ['listening-mixed-clips', 'listening needs an audio clip'],
  ['listen-repeat-no-clip', 'listen_repeat needs an audio clip'],
], 'the current revision decides; JSON text is parsed; a listening item needs its clip; other types pass');

console.log('item integrity checks passed');
