// FRA-257: the level checkpoint. A learner who already knows part of a
// level answers 2 or 3 questions per topic, drawn from the level's published
// lesson packs (recognition: multiple choice; guided production: typed).
// Topics answered all right are marked done on My path (source
// 'checkpoint'), so the path skips ahead. A checkpoint never undoes a
// completion and never schedules lesson reviews: only lessons taken do.
//
// Answer keys stay on the server: the stored items keep them, and choices
// go out shuffled under opaque ids (an HMAC of the checkpoint's secret), as
// puzzles do with choice_secret. Packs list the right choice first.
import { createHmac, randomUUID } from 'node:crypto';
import { typedAnswerMatch } from '../shared/typed-answer.js';
import { nextSubtopic } from './today.js';

export const CHECKPOINT_LEVELS = Object.freeze(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
// About 15 minutes: 2 or 3 questions for each of a level's 15 topics.
export const CHECKPOINT_MINUTES = 15;
const MAX_RESPONSE = 500;

export class CheckpointError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const isText = value => typeof value === 'string' && value.trim().length > 0;

// A question the server can grade: multiple choice with its right answers
// among the choices, or a typed answer with at least one accepted answer.
export function checkableQuestion(question) {
  if (!question || typeof question !== 'object' || !isText(question.id) || !isText(question.prompt)) return null;
  const answers = Array.isArray(question.correct_answers) ? question.correct_answers.filter(isText) : [];
  if (!answers.length) return null;
  const choices = Array.isArray(question.choices) ? question.choices : [];
  if (choices.length) {
    if (choices.length < 2 || !choices.every(choice => isText(choice?.id) && isText(choice?.text))) return null;
    const ids = new Set(choices.map(choice => choice.id));
    if (ids.size !== choices.length || !answers.every(answer => ids.has(answer))) return null;
    return 'choice';
  }
  return 'typed';
}

// Every gradable question of a topic's pack, by kind: the topic's own
// recognition and guided production plus each lesson's.
export function topicQuestions(pack) {
  const pool = { choice: [], typed: [] };
  const seen = new Set();
  const add = (questions, subtopicId) => {
    for (const question of Array.isArray(questions) ? questions : []) {
      const kind = checkableQuestion(question);
      if (!kind || seen.has(question.id)) continue;
      seen.add(question.id);
      pool[kind].push({ question, subtopic_id: subtopicId });
    }
  };
  add(pack?.recognition, null);
  add(pack?.guided_production, null);
  const lessons = pack?.subtopic_lessons && typeof pack.subtopic_lessons === 'object' ? pack.subtopic_lessons : {};
  for (const [subtopicId, lesson] of Object.entries(lessons)) {
    add(lesson?.recognition, subtopicId);
    add(lesson?.guided_production, subtopicId);
  }
  return pool;
}

// 3 questions for a topic of 4 or more lessons, else 2.
export const questionCount = lessonCount => (lessonCount >= 4 ? 3 : 2);

function shuffled(list, random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// One typed question and the rest multiple choice, spread over different
// lessons where the pack allows. Fewer than 2 gradable questions: the topic
// can't be checked (empty).
export function pickTopicItems(pool, count, random = Math.random) {
  const choice = shuffled(pool.choice, random);
  const typed = shuffled(pool.typed, random);
  if (choice.length + typed.length < 2) return [];
  const used = new Set();
  const picked = [];
  const take = list => {
    if (!list.length) return false;
    const index = Math.max(0, list.findIndex(entry => entry.subtopic_id === null || !used.has(entry.subtopic_id)));
    const [entry] = list.splice(index, 1);
    if (entry.subtopic_id) used.add(entry.subtopic_id);
    picked.push(entry);
    return true;
  };
  take(typed);
  while (picked.length < count && (take(choice) || take(typed)));
  return picked;
}

// The checkpoint for one level: every topic with its state, and the
// questions for the topics not done yet. `topics` come in path order:
// { topic_id, title, subtopics: [{ subtopic_id }], pack | null }.
export function buildCheckpoint(topics, completedRows, random = Math.random) {
  const done = new Set(completedRows.map(row => `${row.topic_id}\u0000${row.subtopic_id}`));
  const items = [];
  const snapshot = topics.map(topic => {
    const lessons = (topic.subtopics ?? []).map(subtopic => subtopic.subtopic_id);
    const remaining = lessons.filter(id => !done.has(`${topic.topic_id}\u0000${id}`));
    const base = { topic_id: topic.topic_id, title: topic.title, lessons: remaining };
    if (lessons.length && !remaining.length) return { ...base, state: 'already_done' };
    const picked = topic.pack ? pickTopicItems(topicQuestions(topic.pack), questionCount(lessons.length), random) : [];
    if (!lessons.length || !picked.length) return { ...base, state: 'not_checked' };
    for (const entry of picked) {
      const kind = checkableQuestion(entry.question);
      const { id, prompt, choices, correct_answers, feedback } = entry.question;
      items.push({
        id: `q${items.length + 1}`, topic_id: topic.topic_id, subtopic_id: entry.subtopic_id, kind,
        question: { id, prompt, ...(kind === 'choice' ? { choices: choices.map(c => ({ id: c.id, text: c.text })) } : {}), correct_answers, rule: feedback?.rule ?? '' },
      });
    }
    return { ...base, state: 'checking' };
  });
  return { topics: snapshot, items };
}

export function publicChoiceId(secret, itemId, choiceId) {
  return createHmac('sha256', secret).update(`${itemId}\u0000${choiceId}`).digest('base64url').slice(0, 12);
}

// What the learner sees: no answers, choices shuffled under opaque ids.
export function publicItem(item, secret) {
  const base = { id: item.id, topic_id: item.topic_id, kind: item.kind, prompt: item.question.prompt };
  if (item.kind !== 'choice') return base;
  const choices = item.question.choices
    .map(choice => ({ id: publicChoiceId(secret, item.id, choice.id), text: choice.text }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { ...base, choices };
}

// The right answer as text: the first right choice, or the first accepted answer.
export function itemAnswer(item) {
  const [first] = item.question.correct_answers;
  if (item.kind !== 'choice') return first;
  return item.question.choices.find(choice => item.question.correct_answers.includes(choice.id))?.text ?? first;
}

// Grades one response. Null when it isn't an answer to this item (an
// unknown choice id, an empty typed answer).
export function gradeItem(item, response, secret) {
  if (typeof response !== 'string' || response.length > MAX_RESPONSE) return null;
  if (item.kind === 'choice') {
    const choice = item.question.choices.find(entry => publicChoiceId(secret, item.id, entry.id) === response);
    return choice ? { correct: item.question.correct_answers.includes(choice.id), accents_missed: null } : null;
  }
  if (!response.trim()) return null;
  const match = typedAnswerMatch(item.question.correct_answers, response);
  return { correct: match.correct, accents_missed: match.accentsMissed };
}

// The outcome. A topic is mastered when every question asked for it was
// answered right; an unanswered question counts as not right. Mastered
// topics are "skipped": their remaining lessons get marked done.
export function checkpointResult(topics, items, answers) {
  const rows = topics.map(topic => {
    const asked = items.filter(item => item.topic_id === topic.topic_id);
    const right = asked.filter(item => answers[item.id]?.correct === true).length;
    const state = topic.state === 'checking' ? (right === asked.length ? 'skipped' : 'not_yet') : topic.state;
    return { topic_id: topic.topic_id, title: topic.title, state, asked: asked.length, right };
  });
  const count = state => rows.filter(row => row.state === state).length;
  return {
    asked: items.length,
    right: items.filter(item => answers[item.id]?.correct === true).length,
    skipped: count('skipped'),
    topics_done: count('skipped') + count('already_done'),
    topics_total: rows.length,
    topics: rows,
  };
}

// Lessons to mark done: the remaining lessons of every mastered topic.
export function lessonsToMark(topics, result) {
  const skipped = new Set(result.topics.filter(row => row.state === 'skipped').map(row => row.topic_id));
  return topics.filter(topic => skipped.has(topic.topic_id)).map(topic => ({ topic_id: topic.topic_id, subtopic_ids: topic.lessons }));
}

const minutesBetween = (start, end) => Math.max(1, Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60_000));

function publicCheckpoint(row) {
  return { id: row.id, level: row.level_code, status: row.status, started_at: row.started_at, finished_at: row.finished_at, minutes: CHECKPOINT_MINUTES, total: row.items.length, answered: Object.keys(row.answers ?? {}).length };
}

// A level's topics in path order, with the published pack's questions.
async function levelTopics(query, level) {
  const rows = await query(`SELECT c.slug AS topic_id, c.title, c.metadata_json,
    CASE WHEN l.published_pack_json IS NOT NULL THEN jsonb_build_object(
      'recognition', l.published_pack_json->'recognition',
      'guided_production', l.published_pack_json->'guided_production',
      'subtopic_lessons', CASE WHEN jsonb_typeof(l.published_pack_json->'subtopic_lessons')='object' THEN (
        SELECT jsonb_object_agg(e.key, jsonb_build_object('recognition', e.value->'recognition', 'guided_production', e.value->'guided_production'))
        FROM jsonb_each(l.published_pack_json->'subtopic_lessons') e) END) END AS pack
    FROM concepts c LEFT JOIN curriculum_lessons l ON l.topic_id=c.slug
    WHERE c.status='active' AND c.level_code=$1 ORDER BY c.list_order NULLS LAST, c.title, c.id`, [level]);
  return rows.map(row => ({ topic_id: row.topic_id, title: row.title, subtopics: row.metadata_json?.subtopics ?? [], pack: row.pack }));
}

const completedIn = (query, userId, topicIds) => topicIds.length
  ? query(`SELECT topic_id, subtopic_id FROM learner_subtopic_progress WHERE user_id=$1 AND status='completed' AND topic_id = ANY($2::text[])`, [userId, topicIds])
  : [];

// POST /api/me/checkpoints {level}: a new checkpoint (any unfinished one is
// abandoned), its topics and its questions, without answers.
export async function startCheckpoint(transaction, userId, input, random = Math.random) {
  const level = String(input?.level ?? '').toUpperCase();
  if (!CHECKPOINT_LEVELS.includes(level)) return { status: 400, body: { error: 'Choose a CEFR level (A1 to C2).' } };
  return createCheckpoint(transaction, userId, level, random).catch(error => {
    // Two starts at once: the one-active-checkpoint index lets one through.
    if (error?.code === '23505') return { status: 409, body: { error: 'A checkpoint is already starting. Try again in a moment.' } };
    throw error;
  });
}

function createCheckpoint(transaction, userId, level, random) {
  return transaction(async query => {
    const topics = await levelTopics(query, level);
    const completed = await completedIn(query, userId, topics.map(topic => topic.topic_id));
    const built = buildCheckpoint(topics, completed, random);
    if (!built.items.length) {
      const allDone = built.topics.length > 0 && built.topics.every(topic => topic.state === 'already_done');
      return { status: 409, body: { error: allDone ? `You've finished every ${level} topic already.` : `No ${level} lessons are ready for a checkpoint yet.` } };
    }
    await query(`UPDATE learner_checkpoints SET status='abandoned' WHERE user_id=$1 AND status='active'`, [userId]);
    const secret = randomUUID();
    const [row] = await query(`INSERT INTO learner_checkpoints(id,user_id,level_code,choice_secret,topics,items)
      VALUES($1,$2,$3,$4,$5::jsonb,$6::jsonb) RETURNING *`, [randomUUID(), userId, level, secret, JSON.stringify(built.topics), JSON.stringify(built.items)]);
    return { status: 201, body: {
      checkpoint: publicCheckpoint(row),
      topics: built.topics.map(({ topic_id, title, state }) => ({ topic_id, title, state, questions: built.items.filter(item => item.topic_id === topic_id).length })),
      items: built.items.map(item => publicItem(item, secret)),
    } };
  });
}

async function lockedCheckpoint(query, userId, id) {
  if (typeof id !== 'string' || id.length > 64) throw new CheckpointError(404, 'Checkpoint not found.');
  const [row] = await query('SELECT * FROM learner_checkpoints WHERE id=$1 AND user_id=$2 FOR UPDATE', [id, userId]);
  if (!row) throw new CheckpointError(404, 'Checkpoint not found.');
  return row;
}

const answerBody = (item, stored, row) => ({
  item_id: item.id, correct: stored.correct, accents_missed: stored.accents_missed, answer: itemAnswer(item), rule: item.question.rule,
  answered: Object.keys(row.answers).length, total: row.items.length,
});

// POST /api/me/checkpoints/:id/answer {item_id, response}: one answer per
// question, graded here. Sending the same question again returns the first
// answer's result (a retried request), never a second grade.
export async function answerCheckpoint(transaction, userId, id, input) {
  return transaction(async query => {
    const row = await lockedCheckpoint(query, userId, id);
    const item = row.items.find(entry => entry.id === input?.item_id);
    if (!item) return { status: 404, body: { error: 'That question is not in this checkpoint.' } };
    const stored = row.answers[item.id];
    if (stored) return { status: 200, body: answerBody(item, stored, row) };
    if (row.status !== 'active') return { status: 409, body: { error: 'This checkpoint is over. Start a new one from My path.' } };
    const graded = gradeItem(item, input?.response, row.choice_secret);
    if (!graded) return { status: 400, body: { error: item.kind === 'choice' ? 'Choose one of the answers shown.' : 'Type an answer first.' } };
    const answers = { ...row.answers, [item.id]: graded };
    await query('UPDATE learner_checkpoints SET answers=$2::jsonb WHERE id=$1', [row.id, JSON.stringify(answers)]);
    return { status: 200, body: answerBody(item, graded, { ...row, answers }) };
  });
}

// POST /api/me/checkpoints/:id/finish: marks the mastered topics' lessons
// done (never touching one already completed) and returns the outcome.
// Finishing again returns the same outcome.
export async function finishCheckpoint(transaction, userId, id, now = new Date()) {
  return transaction(async query => {
    const row = await lockedCheckpoint(query, userId, id);
    if (row.status === 'finished') return { status: 200, body: { checkpoint: publicCheckpoint(row), result: row.result } };
    if (row.status !== 'active') return { status: 409, body: { error: 'This checkpoint was replaced by a newer one.' } };
    const result = checkpointResult(row.topics, row.items, row.answers);
    for (const { topic_id, subtopic_ids } of lessonsToMark(row.topics, result)) {
      if (!subtopic_ids.length) continue;
      await query(`INSERT INTO learner_subtopic_progress(user_id,topic_id,subtopic_id,status,source,completed_at,updated_at)
        SELECT $1::text, $2::text, s, 'completed', 'checkpoint', $4::timestamptz, $4::timestamptz FROM unnest($3::text[]) AS s
        ON CONFLICT (user_id,topic_id,subtopic_id) DO UPDATE
          SET status='completed', source='checkpoint', completed_at=COALESCE(learner_subtopic_progress.completed_at, EXCLUDED.completed_at), updated_at=EXCLUDED.updated_at
          WHERE learner_subtopic_progress.status<>'completed'`, [userId, topic_id, subtopic_ids, now]);
    }
    const next = await nextLesson(query, userId, row.level_code);
    const outcome = { ...result, level: row.level_code, minutes: minutesBetween(row.started_at, now), next };
    const [saved] = await query(`UPDATE learner_checkpoints SET status='finished', finished_at=$2, result=$3::jsonb WHERE id=$1 RETURNING *`, [row.id, now, JSON.stringify(outcome)]);
    return { status: 200, body: { checkpoint: publicCheckpoint(saved), result: outcome } };
  });
}

// The level's next playable lesson after the checkpoint (as Today picks it).
async function nextLesson(query, userId, level) {
  const topics = await query(`SELECT c.slug AS topic_id, c.title, c.level_code, c.metadata_json,
    ARRAY(SELECT jsonb_object_keys(CASE WHEN jsonb_typeof(l.published_pack_json->'subtopic_lessons')='object' THEN l.published_pack_json->'subtopic_lessons' END)) AS playable
    FROM concepts c JOIN curriculum_lessons l ON l.topic_id=c.slug AND l.published_pack_json IS NOT NULL
    WHERE c.status='active' AND c.level_code=$1 ORDER BY c.list_order NULLS LAST, c.title, c.id`, [level]);
  const completed = await completedIn(query, userId, topics.map(topic => topic.topic_id));
  const pick = nextSubtopic(topics, completed, null);
  if (!pick) return null;
  const subtopic = pick.topic.metadata_json.subtopics[pick.index];
  return { level, topic_id: pick.topic.topic_id, topic_title: pick.topic.title, subtopic_id: subtopic.subtopic_id, title: subtopic.title ?? pick.topic.title };
}
