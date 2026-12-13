// FRA-300 / FRA-301: can a learner actually answer this item? One check, used
// where items are imported, published and served, so a card with nothing to
// answer never reaches a learner.
import { normalizeText, normalizeWordOrderSentence, wordOrderReference } from './evaluate.js';

const words = (text) => normalizeWordOrderSentence(text).split(' ').filter(Boolean);

/**
 * True when the word bank builds the answer the way grading compares them:
 * every word of the answer, and no other word, in some order of the tokens.
 * Tokens with no letters or digits (punctuation) never change a grade, so
 * they are ignored. Multi-word tokens ("de la") must fit the answer whole.
 */
export function wordBankBuildsAnswer(tokens, answer) {
  if (!Array.isArray(tokens) || tokens.length < 2) return false;
  const target = words(answer);
  const pieces = tokens.map((token) => words(String(token ?? ''))).filter((piece) => piece.length);
  if (!target.length || !pieces.length) return false;
  const bankWords = pieces.flat();
  if (bankWords.length !== target.length) return false;
  const sortedBank = [...bankWords].sort();
  const sortedTarget = [...target].sort();
  if (sortedBank.some((word, index) => word !== sortedTarget[index])) return false;
  if (pieces.every((piece) => piece.length === 1)) return true;
  // Multi-word tokens: search for an order of the pieces that spells the answer.
  const used = pieces.map(() => false);
  const dead = new Set();
  const fits = (piece, at) => piece.every((word, offset) => target[at + offset] === word);
  const search = (at) => {
    if (at === target.length) return true;
    const key = `${at}:${used.map(Number).join('')}`;
    if (dead.has(key)) return false;
    for (let index = 0; index < pieces.length; index += 1) {
      if (used[index] || !fits(pieces[index], at)) continue;
      used[index] = true;
      if (search(at + pieces[index].length)) return true;
      used[index] = false;
    }
    dead.add(key);
    return false;
  };
  return search(0);
}

// Item types the learner answers by picking a choice: ExerciseCard renders
// all three with MultipleChoice.
const CHOICE_TYPES = new Set(['multiple_choice', 'reading', 'listening']);
export const isChoiceType = (type) => CHOICE_TYPES.has(type);

const isRecord = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

// An absolute http(s) URL the player can load: a DNS host name (its last
// label starts with a letter, so it never parses as an IP address), an
// optional port up to 65535, then a path, query or fragment in printable
// ASCII. Every URL this accepts parses with new URL(); "http://%" does not
// match. JavaScript and PostgreSQL read this one pattern the same way, so the
// serving guard (hasAudioSql) and the contract check (isPlayableAudio) agree.
// It spells "optional" as {0,1} and the query mark as \x3f because query()
// turns every literal question mark into a placeholder.
const LABEL = '[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9]){0,1}';
const HOST = `(${LABEL}\\.)*[A-Za-z]([A-Za-z0-9-]*[A-Za-z0-9]){0,1}`;
const PORT = '(6553[0-5]|655[0-2][0-9]|65[0-4][0-9]{2}|6[0-4][0-9]{3}|[1-5][0-9]{4}|[1-9][0-9]{0,3}|0)';
export const PLAYABLE_URL_PATTERN = `^(https|http)://${HOST}(:${PORT}){0,1}([/#\\x3f][!-~]*){0,1}$`;
const PLAYABLE_URL = new RegExp(PLAYABLE_URL_PATTERN);

// A clip the player can load: an audio medium with a playable URL (every
// clip in the data has one; AudioPlayer shows nothing for a blank src).
export const isPlayableAudio = (media) => isRecord(media) && media.kind === 'audio'
  && typeof media.url === 'string' && PLAYABLE_URL.test(media.url);

// A listening question is about its clip, and a listen-and-repeat card shows
// its answer controls only once the learner has played it.
const CLIP_TYPES = new Set(['listening', 'listen_repeat']);

// The cards play an item's first audio clip, so an item has its clip only when
// it has one and every audio clip it has is playable (as the content contract
// requires). A content row says so in has_audio (select hasAudioSql() AS
// has_audio); a contract item lists its media. Without either, it has no clip.
const hasAudio = (item) => {
  if (item?.has_audio === true) return true;
  const clips = Array.isArray(item?.media) ? item.media.filter((media) => isRecord(media) && media.kind === 'audio') : [];
  return clips.length > 0 && clips.every(isPlayableAudio);
};

/** SQL for "this content item has its audio clip", as hasAudio() reads it. */
export function hasAudioSql(i = 'i') {
  return `(EXISTS (SELECT 1 FROM media_assets audio_clip WHERE audio_clip.item_id = ${i}.id AND audio_clip.kind = 'audio')
    AND NOT EXISTS (SELECT 1 FROM media_assets audio_clip WHERE audio_clip.item_id = ${i}.id AND audio_clip.kind = 'audio'
      AND audio_clip.url !~ '${PLAYABLE_URL_PATTERN}'))`;
}

/**
 * Why a choice card can't be answered, or null. The card shows each choice
 * that has text. The choice evaluator marks a pick correct when its id is the
 * answer, or when the answer is that choice's text (legacy imports). So the
 * card needs two choices with text, the choice evaluator, and an answer that
 * names one of the choices it shows.
 */
function choiceProblem(type, response, evaluation) {
  const shown = (Array.isArray(response.choices) ? response.choices : [])
    .filter((choice) => isRecord(choice) && String(choice.text ?? '').trim());
  if (shown.length < 2) return `${type} needs at least two choices`;
  if (evaluation.mode !== 'choice') return `${type} needs the choice evaluator`;
  const answer = normalizeText(response.answer ?? evaluation.answer);
  const named = Boolean(answer) && shown.some((choice) => {
    const id = normalizeText(choice.id ?? choice.key);
    return Boolean(id) && (id === answer || normalizeText(choice.text) === answer);
  });
  return named ? null : `${type} needs an answer that names one of its choices`;
}

/**
 * Why a learner can't answer this item, or null when they can. `item` is a
 * content row (item_type, response_json, evaluation_json, has_audio) or a
 * contract item (type, response, evaluation, media). A row with no current
 * revision has no response at all and is never answerable.
 */
export function unanswerableReason(item, { clip = true } = {}) {
  const type = item?.item_type ?? item?.type;
  const response = item?.response_json ?? item?.response;
  const evaluation = item?.evaluation_json ?? item?.evaluation;
  if (!isRecord(response)) return 'no current revision';
  // { clip: false } leaves the clip to the caller: the content contract checks
  // an item's media on its own, and a review edit carries none (it keeps the stored clip).
  if (clip && CLIP_TYPES.has(type) && !hasAudio(item)) return `${type} needs an audio clip`;
  if (CHOICE_TYPES.has(type)) return choiceProblem(type, response, isRecord(evaluation) ? evaluation : {});
  if (type === 'word_order') {
    // The card submits a token array; only the token_order evaluator can
    // grade it (exact/normalized_text compare the array as "Je,suis").
    if (!isRecord(evaluation) || evaluation.mode !== 'token_order') return 'word_order needs the token_order evaluator';
    const reference = wordOrderReference({ response_json: response, evaluation_json: evaluation });
    if (!wordBankBuildsAnswer(response.tokens, reference)) return 'the word bank does not build the answer';
    return null;
  }
  // Only those three types render as a choice card everywhere; Practice shows
  // any other type (a cloze, say) as a typing card with no choices to pick.
  if (isRecord(evaluation) && evaluation.mode === 'choice') return `${type} can't use the choice evaluator: only multiple_choice, reading and listening show choices`;
  if (COMPLETION_TYPES.has(type)) return null;
  return referenceProblem(type, response, isRecord(evaluation) ? evaluation : {});
}

// The attempts endpoint grades these without a reference: a speaking prompt
// or a free-text answer counts once completed, and a listen-and-repeat drill
// accepts a spoken repeat (a typed one falls back to the audio transcript).
const COMPLETION_TYPES = new Set(['speaking_prompt', 'free_text', 'listen_repeat']);

// A reference only a string or a number can be typed back.
const textOf = (value) => (typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '');

/**
 * Why evaluate() can never accept a typed answer, or null. It compares the
 * answer with a reference, so every mode but rubric and external needs one a
 * learner can type. The branches follow evaluate()'s mode switch.
 */
function referenceProblem(type, response, ev) {
  const mode = ev.mode ?? (ev.scoring === 'exact_match_case_insensitive' ? 'normalized_text' : undefined);
  const answer = response.answer ?? ev.answer;
  const expected = response.expected ?? ev.expected;
  let usable;
  switch (mode) {
    case 'rubric':
    case 'external':
      return null;
    case 'normalized_text':
      usable = normalizeText(textOf(answer ?? expected)) !== '';
      break;
    case 'exact':
      usable = textOf(answer ?? expected).trim() !== '';
      break;
    case 'token_order':
      usable = normalizeWordOrderSentence(wordOrderReference({ response_json: response, evaluation_json: ev })) !== '';
      break;
    default:
      // Dataset-authored items with no contract mode.
      if (answer !== undefined) usable = normalizeText(textOf(answer)) !== '';
      else if (expected !== undefined) usable = normalizeText(textOf(expected)) !== '';
      else if (ev.rubric || ev.expected_points) return null;
      else usable = Array.isArray(response.accepted_answers) && response.accepted_answers.some((accepted) => typeof accepted === 'string' && normalizeText(accepted) !== '');
  }
  return usable ? null : `${type} needs an answer to grade against`;
}

export const isAnswerable = (item) => unanswerableReason(item) === null;

// FRA-321: for importers that write content_items rows directly. Each item is
// checked at its current revision, with the audio clips in `media` (media_assets
// rows); returns item id -> reason for the ones a learner couldn't answer, so
// the importer can leave them out.
export function unanswerableItems(items, revisions, media = []) {
  const json = (value) => {
    if (typeof value !== 'string') return value;
    try { return JSON.parse(value); } catch { return value; }
  };
  const current = new Map(revisions.map((row) => [`${row.item_id}:${row.revision}`, row]));
  // Each item's own media rows, read by the same clip rule the serving guard uses.
  const mediaOf = new Map();
  for (const row of media) mediaOf.set(row.item_id, [...(mediaOf.get(row.item_id) ?? []), row]);
  const reasons = new Map();
  for (const item of items) {
    const revision = current.get(`${item.id}:${item.current_revision ?? 1}`);
    const reason = unanswerableReason({ item_type: item.item_type, response_json: json(revision?.response_json), evaluation_json: json(revision?.evaluation_json), media: mediaOf.get(item.id) ?? [] });
    if (reason) reasons.set(item.id, reason);
  }
  return reasons;
}

// The same rules in SQL, for queries that page or LIMIT (the session plan,
// Practice listings, puzzles, races), so filtering never shortens a page.
// `i` and `r` are the content_items and content_revisions aliases.

// normalizeText: NFKC, curly apostrophes folded, lower case, whitespace runs
// collapsed and trimmed, trailing sentence punctuation dropped. No literal
// question mark: server/database.js turns every one into a parameter.
const normText = (expr) => {
  const folded = `regexp_replace(normalize(coalesce(${expr}, ''), NFKC), '[‘’‛ʼ]', '''', 'g')`;
  const spaced = `regexp_replace(regexp_replace(lower(${folded}), '\\s+', ' ', 'g'), '^ | $', '', 'g')`;
  return `regexp_replace(regexp_replace(${spaced}, '[.!\\u003F…]+$', ''), '^ | $', '', 'g')`;
};

// normalizeWordOrderSentence split into words: every run of characters that
// are not letters or digits is a break.
const wordsInOrder = (expr) => `string_to_array(btrim(regexp_replace(lower(normalize(${expr}, NFKC)), '[^[:alnum:]]+', ' ', 'g')), ' ')`;
const sortedWords = (expr) => `(SELECT coalesce(array_agg(w ORDER BY w), '{}'::text[]) FROM unnest(${wordsInOrder(expr)}) AS w)`;

function choiceSql(r) {
  const shown = `(SELECT c FROM jsonb_array_elements(CASE WHEN jsonb_typeof(${r}.response_json->'choices') = 'array' THEN ${r}.response_json->'choices' ELSE '[]'::jsonb END) AS e(c)
    WHERE jsonb_typeof(c) = 'object' AND btrim(coalesce(c->>'text', '')) <> '')`;
  const answer = normText(`coalesce(${r}.response_json->>'answer', ${r}.evaluation_json->>'answer')`);
  const id = normText(`coalesce(s.c->>'id', s.c->>'key')`);
  return `((SELECT count(*) FROM ${shown} AS s) >= 2
    AND ${r}.evaluation_json->>'mode' = 'choice'
    AND ${answer} <> ''
    AND EXISTS (SELECT 1 FROM ${shown} AS s WHERE ${id} <> '' AND (${id} = ${answer} OR ${normText(`s.c->>'text'`)} = ${answer})))`;
}

// wordBankBuildsAnswer: the bank holds exactly the answer's words, and when a
// token has more than one word, some order of the tokens spells the answer.
// That search walks (position in the answer, tokens used) states.
// A non-array value would make the jsonb array functions throw.
const tokensOf = (r) => `(CASE WHEN jsonb_typeof(${r}.response_json->'tokens') = 'array' THEN ${r}.response_json->'tokens' ELSE '[]'::jsonb END)`;
const tokenTextOf = (r) => `(SELECT string_agg(t, ' ') FROM jsonb_array_elements_text(${tokensOf(r)}) AS t)`;
// wordOrderReference
const wordOrderAnswer = (r) => `trim(coalesce(${r}.response_json->>'answer', ${r}.response_json->>'expected', ${r}.evaluation_json->>'answer', ${r}.evaluation_json->>'expected', ${tokenTextOf(r)}, ''))`;

function wordOrderSql(r) {
  const tokens = tokensOf(r);
  const tokenText = tokenTextOf(r);
  const answer = wordOrderAnswer(r);
  const multiWord = `EXISTS (SELECT 1 FROM jsonb_array_elements_text(${tokens}) AS t WHERE cardinality(${wordsInOrder('t')}) > 1)`;
  const spells = `EXISTS (WITH RECURSIVE target AS (SELECT ${wordsInOrder(answer)} AS a),
      piece AS (SELECT (e.o - 1)::int AS k, ${wordsInOrder('e.t')} AS ws FROM jsonb_array_elements_text(${tokens}) WITH ORDINALITY AS e(t, o)),
      walk(at, used) AS (
        SELECT 0, repeat('0', (SELECT count(*)::int FROM piece))
        UNION
        SELECT walk.at + cardinality(piece.ws), overlay(walk.used PLACING '1' FROM piece.k + 1 FOR 1)
        FROM walk CROSS JOIN piece CROSS JOIN target
        WHERE cardinality(piece.ws) > 0 AND substr(walk.used, piece.k + 1, 1) = '0'
          AND target.a[walk.at + 1 : walk.at + cardinality(piece.ws)] = piece.ws
          AND NOT EXISTS (SELECT 1 FROM piece AS twin WHERE twin.ws = piece.ws AND twin.k < piece.k AND substr(walk.used, twin.k + 1, 1) = '0'))
      SELECT 1 FROM walk CROSS JOIN target WHERE walk.at = cardinality(target.a))`;
  // Identical tokens are interchangeable, so the walk takes them in index order.
  return `(${r}.evaluation_json->>'mode' = 'token_order'
    AND jsonb_array_length(${tokens}) >= 2
    AND cardinality(${sortedWords(answer)}) > 0 AND ${sortedWords(answer)} = ${sortedWords(tokenText)}
    AND CASE WHEN ${multiWord} THEN ${spells} ELSE true END)`;
}

// referenceProblem. `->` keeps a JSON null apart from a missing key, which
// decides evaluate()'s `!== undefined` checks; nullif drops it where `??` would.
function referenceSql(r) {
  const resp = `${r}.response_json`, ev = `${r}.evaluation_json`;
  const value = (obj, key) => `nullif(${obj}->'${key}', 'null'::jsonb)`;
  const textOf = (json) => `(CASE WHEN jsonb_typeof(${json}) IN ('string', 'number') THEN ${json} #>> '{}' END)`;
  const truthy = (json) => `(CASE jsonb_typeof(${json}) WHEN 'string' THEN ${json} #>> '{}' <> '' WHEN 'number' THEN (${json} #>> '{}')::numeric <> 0
    WHEN 'boolean' THEN ${json} = 'true'::jsonb WHEN 'object' THEN true WHEN 'array' THEN true ELSE false END)`;
  const mode = `coalesce(${ev}->>'mode', CASE WHEN ${ev}->>'scoring' = 'exact_match_case_insensitive' THEN 'normalized_text' END)`;
  const either = `coalesce(${value(resp, 'answer')}, ${value(ev, 'answer')}, ${value(resp, 'expected')}, ${value(ev, 'expected')})`;
  const answer = `coalesce(${value(resp, 'answer')}, ${ev}->'answer')`;
  const expected = `coalesce(${value(resp, 'expected')}, ${ev}->'expected')`;
  const accepted = `${resp}->'accepted_answers'`;
  return `(CASE ${mode}
    WHEN 'rubric' THEN true
    WHEN 'external' THEN true
    WHEN 'normalized_text' THEN ${normText(textOf(either))} <> ''
    WHEN 'exact' THEN regexp_replace(coalesce(${textOf(either)}, ''), '^\\s+|\\s+$', '', 'g') <> ''
    WHEN 'token_order' THEN cardinality(${wordsInOrder(wordOrderAnswer(r))}) > 0
    ELSE CASE
      WHEN ${answer} IS NOT NULL THEN ${normText(textOf(answer))} <> ''
      WHEN ${expected} IS NOT NULL THEN ${normText(textOf(expected))} <> ''
      WHEN ${truthy(`${ev}->'rubric'`)} OR ${truthy(`${ev}->'expected_points'`)} THEN true
      WHEN jsonb_typeof(${accepted}) = 'array' THEN EXISTS (SELECT 1 FROM jsonb_array_elements(${accepted}) AS a(v)
        WHERE jsonb_typeof(a.v) = 'string' AND ${normText(`a.v #>> '{}'`)} <> '')
      ELSE false END
  END)`;
}

export function answerableSql(i = 'i', r = 'r') {
  // coalesce: a missing field is a plain false, never NULL, so NOT (...) counts it.
  // CASE, unlike AND/OR, fixes the order: the costly checks run only for their type.
  return `coalesce(CASE WHEN jsonb_typeof(${r}.response_json) IS DISTINCT FROM 'object' THEN false
    WHEN ${i}.item_type IN ('listening', 'listen_repeat') AND NOT ${hasAudioSql(i)} THEN false
    WHEN ${i}.item_type IN ('multiple_choice', 'reading', 'listening') THEN ${choiceSql(r)}
    WHEN ${i}.item_type = 'word_order' THEN ${wordOrderSql(r)}
    WHEN ${r}.evaluation_json->>'mode' = 'choice' THEN false
    WHEN ${i}.item_type IN ('speaking_prompt', 'free_text', 'listen_repeat') THEN true
    ELSE ${referenceSql(r)} END, false)`;
}
