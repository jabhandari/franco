import { LEARNING_SKILL_ITEM_TYPES } from '../shared/learning-skills.js';
import { mediaByItemId, shapeContentItem } from './content-entries.js';
import { dialectPredicate, learnerVariant } from './dialects.js';
import { answerableSql } from './item-integrity.js';

// FRA-51: the learner's mistakes that are due again, one deck per skill.
export const MISTAKE_SKILLS = Object.keys(LEARNING_SKILL_ITEM_TYPES);
export const MISTAKES_PAGE = 100;
const ANSWER_MAX = 200;

// Each item counts toward one skill: the first, in exam order, whose types
// include it (listen_repeat is listening, free_text is writing).
const SKILL_SQL = `CASE ${Object.entries(LEARNING_SKILL_ITEM_TYPES).map(([skill, types]) =>
  `WHEN i.item_type IN (${types.map(type => `'${type}'`).join(',')}) THEN '${skill}'`).join(' ')} END`;

// A mistake is a due item the learner has answered wrong. The first answer
// never counts as an SM-2 lapse (the state row starts at 0), so a first-try
// miss shows only as last_result='incorrect' — and a later right answer flips
// that to 'correct' without recording a lapse. Neither the lapse count nor the
// last result can therefore say whether the item was ever missed, so the deck
// keeps any due item with a wrong attempt on record: it comes back at a longer
// gap each time, as the review screen promises, and the note still shows the
// last miss. Same eligibility as the session queue (published, the learner's
// accent), so the deck and the counts agree.
// The topic is the item's best-tagged concept that My path can open: active
// (seed-concepts retires old ones but keeps their tags) and on a level.
// The variant comes from the validated profile enum, never from the request.
function mistakesFrom(variant, { missed = false } = {}) {
  return `FROM learner_item_state s
    JOIN content_items i ON i.id=s.item_id
    JOIN content_revisions r ON r.item_id=i.id AND r.revision=i.current_revision
    LEFT JOIN LATERAL (
      SELECT c.slug, c.title, c.level_code FROM content_concepts cc JOIN concepts c ON c.id=cc.concept_id
      WHERE cc.item_id=i.id AND c.status='active' AND c.level_code IS NOT NULL
      ORDER BY cc.is_primary DESC, cc.weight DESC, c.id LIMIT 1) t ON TRUE
    ${missed ? `LEFT JOIN LATERAL (
      SELECT a.response_json, a.created_at FROM learning_attempts a
      WHERE a.user_id=s.user_id AND a.item_id=i.id AND a.correct=FALSE
      ORDER BY a.created_at DESC, a.id DESC LIMIT 1) m ON TRUE` : ''}
    WHERE s.user_id=$1 AND s.due_at<=NOW() AND (s.lapses>0 OR s.last_result='incorrect'
      OR EXISTS (SELECT 1 FROM learning_attempts a WHERE a.user_id=s.user_id AND a.item_id=i.id AND a.correct=FALSE))
      AND i.status='published' AND ${dialectPredicate(variant)} AND ${answerableSql()}`;
}

// What the learner answered, as text: the chosen option's words, the word
// order as a sentence, or what they typed. Null when there is nothing to show
// (a spoken answer with no transcript).
export function missedAnswerText(responseJson, response) {
  let text = null;
  if (Array.isArray(response)) text = response.filter(token => typeof token === 'string').join(' ');
  else if (response && typeof response === 'object') {
    text = typeof response.text === 'string' ? response.text : typeof response.typed_text === 'string' ? response.typed_text : null;
  } else if (typeof response === 'string' || typeof response === 'number') {
    const value = String(response).trim().toLowerCase();
    const choices = responseJson?.choices;
    const options = Array.isArray(choices)
      ? choices.map(choice => [String(choice?.key ?? choice?.id ?? ''), choice?.text])
      : choices && typeof choices === 'object' ? Object.entries(choices) : [];
    const picked = options.find(([key]) => key.trim().toLowerCase() === value);
    text = picked && typeof picked[1] === 'string' ? picked[1] : String(response);
  }
  text = text?.trim() ?? '';
  if (!text) return null;
  return text.length > ANSWER_MAX ? `${text.slice(0, ANSWER_MAX - 1)}…` : text;
}

function readLimit(raw) {
  if (raw === null) return MISTAKES_PAGE;
  if (!/^\d{1,3}$/.test(raw)) return null;
  const limit = Number(raw);
  return limit <= MISTAKES_PAGE ? limit : null;
}

export async function getMistakes(query, userId, params) {
  const skill = params.get('skill');
  if (skill !== null && !MISTAKE_SKILLS.includes(skill)) return { status: 400, body: { error: 'skill must be ecouter, lire, ecrire or parler.' } };
  const limit = readLimit(params.get('limit'));
  if (limit === null) return { status: 400, body: { error: `limit must be a whole number from 0 to ${MISTAKES_PAGE}.` } };
  const variant = await learnerVariant(query, userId);
  const from = mistakesFrom(variant);
  const [skillRows, topicRows, rows] = await Promise.all([
    query(`SELECT ${SKILL_SQL} AS skill, COUNT(*)::int AS count ${from} GROUP BY 1`, [userId]),
    query(`SELECT t.slug, t.title, t.level_code AS level, COUNT(*)::int AS count ${from}
      GROUP BY t.slug, t.title, t.level_code ORDER BY count DESC, t.title NULLS LAST`, [userId]),
    limit === 0 ? [] : query(`SELECT i.id, i.external_id, i.item_type, i.cefr_level, r.title, r.prompt, r.instructions,
        r.context, r.response_json, r.evaluation_json, s.due_at, s.lapses, s.last_result, ${SKILL_SQL} AS skill,
        t.slug AS topic_slug, t.title AS topic_title, t.level_code AS topic_level,
        m.response_json AS missed_response, m.created_at AS missed_at
      ${mistakesFrom(variant, { missed: true })}${skill ? ` AND ${SKILL_SQL}=$2` : ''}
      ORDER BY s.due_at, i.id LIMIT ${limit}`, skill ? [userId, skill] : [userId]),
  ]);
  const media = await mediaByItemId(query, rows.map(row => row.id));
  return {
    status: 200,
    body: {
      total: skillRows.reduce((sum, row) => sum + Number(row.count), 0),
      skills: MISTAKE_SKILLS.map(id => ({ skill: id, count: Number(skillRows.find(row => row.skill === id)?.count ?? 0) })),
      topics: topicRows.map(row => ({ slug: row.slug, title: row.title, level: row.level, count: Number(row.count) })),
      items: rows.map(row => ({
        entry: shapeContentItem(row, 'review', media),
        skill: row.skill,
        topic: row.topic_title ? { slug: row.topic_slug, title: row.topic_title, level: row.topic_level } : null,
        missed_at: row.missed_at,
        missed_answer: missedAnswerText(row.response_json, row.missed_response),
        last_result: row.last_result,
        due_at: row.due_at,
      })),
    },
  };
}
