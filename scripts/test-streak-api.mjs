// FRA-292: every counted completion lights the streak through the shared
// write path, and the response carries the reward. Real PostgreSQL + the
// real API (CI Integration B).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { localDateString, shiftDate } from '../server/streak.js';
import { examSections } from '../server/exam-rules.js';

const url = process.env.TEST_DATABASE_URL;
if (!url || !['localhost', '127.0.0.1'].includes(new URL(url).hostname)) throw new Error('TEST_DATABASE_URL must point to local PostgreSQL.');
const db = new Pool({ connectionString: url });
const port = 32000 + Math.floor(Math.random() * 10000), root = `http://127.0.0.1:${port}`;
const api = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, DATABASE_URL: url, PORT: String(port), HOST: '127.0.0.1' }, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; api.stdout.on('data', (c) => { log += c; }); api.stderr.on('data', (c) => { log += c; });

// A far-east zone, so the learner-local date differs from UTC most of the day.
const ZONE = 'Pacific/Kiritimati';
const prefix = `streak-test-${randomUUID()}`;
const users = [];
const sourceId = `${prefix}-src`, itemId = `${prefix}-item`, topic = `${prefix}-topic`;

async function learner(name) {
  const id = `${prefix}-${name}`, token = randomUUID();
  await db.query('INSERT INTO users(id,email,name,password_hash,password_salt,email_verified) VALUES($1,$2,$3,$4,$5,TRUE)', [id, `${id}@example.test`, 'Streak Test', 'unused', 'unused']);
  await db.query("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES($1,$2,$3,NOW()+INTERVAL '1 hour')", [randomUUID(), id, createHash('sha256').update(token).digest('hex')]);
  users.push(id);
  return { id, token };
}
async function call(who, path, body) {
  const r = await fetch(root + path, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${who.token}`, 'content-type': 'application/json', 'x-timezone': ZONE }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: r.status, body: await r.json() };
}
const day = async (who, date) => (await db.query('SELECT attempts_count, sources FROM learner_activity_days WHERE user_id=$1 AND activity_date=$2', [who.id, date])).rows[0];

try {
  let healthy = false;
  for (let i = 0; i < 150; i++) { if (api.exitCode !== null) break; try { if ((await fetch(root + '/api/health')).ok) { healthy = true; break; } } catch {} await new Promise((r) => setTimeout(r, 100)); }
  assert(healthy, log);
  assert.equal((await db.query("SELECT data_type FROM information_schema.columns WHERE table_name='learner_activity_days' AND column_name='sources'")).rows[0]?.data_type, 'ARRAY', 'boot DDL adds sources');
  const today = localDateString(new Date(), ZONE);

  await db.query('INSERT INTO content_sources(id,name,url,license,attribution) VALUES($1,$1,$2,$3,$4)', [sourceId, 'https://example.test', 'test', 'test']);
  await db.query('INSERT INTO content_items(id,source_id,external_id,item_type,status,cefr_level,cefr_method,exact_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8)', [itemId, sourceId, itemId, 'multiple_choice', 'published', 'A1', 'human', itemId]);
  await db.query('INSERT INTO content_revisions(item_id,revision,prompt,response_json,evaluation_json) VALUES($1,1,$2,$3,$4)', [itemId, 'Question', { choices: [{ id: 'a', text: 'Oui' }, { id: 'b', text: 'Non' }], answer: 'a' }, { mode: 'choice' }]);
  await db.query("INSERT INTO concepts(id,slug,title,concept_type,level_code,metadata_json) VALUES($1,$1,'Test','grammar','A1',$2)", [topic, { subtopics: [{ subtopic_id: `${topic}-1`, title: 'Lesson' }] }]);

  // Practice: the first answer lights the day, the second does not.
  const fresh = await learner('practice');
  let r = await call(fresh, '/api/me/attempts', { item_id: itemId, item_kind: 'content_item', response: 'a', timezone: ZONE });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.streak.today, today, 'learner-local day');
  assert.equal(r.body.streak.current, 1); assert.equal(r.body.streak.extended_today, true); assert.equal(r.body.streak.source, 'practice');
  assert.equal(r.body.streak.finish, false); assert.equal(r.body.streak.milestone, null); assert.equal(r.body.streak.week.length, 7);
  assert.equal(r.body.streak.week.filter((cell) => cell.today && cell.active).length, 1);
  r = await call(fresh, '/api/me/attempts', { item_id: itemId, item_kind: 'content_item', response: 'b', timezone: ZONE });
  assert.equal(r.body.streak.extended_today, false); assert.equal(r.body.streak.current, 1);

  // Lesson completion: counts and is a finish; an in-progress save does not count.
  r = await call(fresh, '/api/me/learn/progress', { topic_id: topic, subtopic_id: `${topic}-1`, status: 'in_progress', time_zone: ZONE });
  assert.equal(r.status, 200); assert.equal(r.body.streak, undefined);
  r = await call(fresh, '/api/me/learn/progress', { topic_id: topic, subtopic_id: `${topic}-1`, status: 'completed', time_zone: ZONE });
  assert.equal(r.status, 200); assert.equal(r.body.streak.source, 'lesson'); assert.equal(r.body.streak.finish, true);
  assert.deepEqual(await day(fresh, today), { attempts_count: 3, sources: ['practice', 'lesson'] });

  // A lesson alone lights a day for a learner who never practised.
  const reader = await learner('lesson');
  r = await call(reader, '/api/me/learn/progress', { topic_id: topic, subtopic_id: `${topic}-1`, status: 'completed', time_zone: ZONE });
  assert.equal(r.body.streak.extended_today, true); assert.equal(r.body.streak.current, 1);

  // Story answer: counts via the x-timezone header.
  const storyReader = await learner('story');
  const story = (await call(storyReader, '/api/me/stories')).body.stories[0];
  if (story) {
    const detail = (await call(storyReader, `/api/me/stories/${story.id}`)).body.story;
    const question = detail.questions[0];
    r = await call(storyReader, `/api/me/stories/${story.id}/answer`, { version: detail.version, question_id: question.id, option_id: question.options[0].id });
    assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.streak.source, 'story'); assert.equal(r.body.streak.today, today);
    assert.deepEqual((await day(storyReader, today)).sources, ['story']);
  }

  // Placement completion: counts and is a finish.
  const placed = await learner('placement');
  await db.query('INSERT INTO learner_profiles(user_id) VALUES($1)', [placed.id]);
  r = await call(placed, '/api/me/placement', { level: 'A2', timezone: ZONE });
  assert.equal(r.status, 200); assert.equal(r.body.level, 'A2'); assert.equal(r.body.streak.source, 'placement'); assert.equal(r.body.streak.finish, true);

  // Freeze: seven straight days earn one; a missed yesterday is bridged by today's answer.
  const frozen = await learner('freeze');
  for (let back = 8; back >= 2; back--) {
    await db.query("INSERT INTO learner_activity_days(user_id,activity_date,attempts_count,first_activity_at,last_activity_at) VALUES($1,$2,1,NOW(),NOW())", [frozen.id, shiftDate(today, -back)]);
  }
  const before = (await call(frozen, `/api/me/streak?tz=${ZONE}`)).body;
  assert.equal(before.currentStreak, 7); assert.equal(before.freezePending, true); assert.equal(before.freezes, 0, 'the banked freeze is spoken for');
  r = await call(frozen, '/api/me/attempts', { item_id: itemId, item_kind: 'content_item', response: 'a', timezone: ZONE });
  assert.equal(r.body.streak.current, 8); assert.equal(r.body.streak.freeze_used, true); assert.equal(r.body.streak.freezes, 0);

  // Milestone: the answer that reaches day 3 says so.
  const steady = await learner('milestone');
  for (const back of [2, 1]) await db.query("INSERT INTO learner_activity_days(user_id,activity_date,attempts_count,first_activity_at,last_activity_at) VALUES($1,$2,1,NOW(),NOW())", [steady.id, shiftDate(today, -back)]);
  r = await call(steady, '/api/me/attempts', { item_id: itemId, item_kind: 'content_item', response: 'a', timezone: ZONE });
  assert.equal(r.body.streak.current, 3); assert.equal(r.body.streak.milestone, 3);

  // Mock exam: a written answer counts; an empty draft save still saves but does not light the day.
  const candidate = await learner('exam');
  const sections = examSections('B1');
  const writing = sections.findIndex((section) => !['PREP', 'PO'].includes(section.key));
  const section = sections[writing].key;
  const examId = randomUUID();
  await db.query('INSERT INTO exam_sessions(id,user_id,state) VALUES($1,$2,$3)', [examId, candidate.id, JSON.stringify({
    paper: 'streak-test', level: 'B1', variant: 'france', identity: 'DELF', sections, sectionIndex: writing, oralTaskIndex: 0, oralTaskCount: 0,
    status: 'active', deadline: Date.now() + 3600000, tasks: { [section]: [{ id: 'task-1', prompt: 'Écrivez.', choices: [] }] }, answers: {},
  })]);
  r = await call(candidate, `/api/exam/sessions/${examId}/answer`, { taskId: 'task-1', answer: '   ' });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.streak, undefined, 'an empty draft is saved without streak credit');
  assert.equal(await day(candidate, today), undefined);
  r = await call(candidate, `/api/exam/sessions/${examId}/answer`, { taskId: 'task-1', answer: 'Je prends le bus.' });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.streak.source, 'mock_exam'); assert.equal(r.body.streak.extended_today, true);

  // Typed conversation feedback: only a successful conversation feedback counts;
  // a failed one (no provider here) writes nothing.
  const talker = await learner('conversation');
  r = await call(talker, '/api/me/content-feedback', { response: 'Je voudrais un café.', prompt: 'Au café', activity: 'conversation' });
  if (r.status !== 200) assert.equal(await day(talker, today), undefined, 'failed feedback does not light the day');
  else assert.equal(r.body.streak.source, 'conversation');

  // Words of the day never touch the streak table (FRA-154) — covered statically in test-words-of-day.mjs.
  console.log(`PASS Streak API: practice, lesson, ${story ? 'story, ' : ''}placement, a written exam answer light the day with a reward; empty exam drafts and failed feedback do not; sources recorded; freeze and milestone`);
} finally {
  api.kill();
  await db.query('DELETE FROM exam_sessions WHERE user_id=ANY($1)', [users]);
  for (const table of ['learning_attempts', 'learner_activity_days', 'learner_item_state', 'learner_concept_mastery', 'learner_subtopic_progress', 'learner_story_progress', 'learner_profiles', 'sessions']) await db.query(`DELETE FROM ${table} WHERE user_id=ANY($1)`, [users]);
  await db.query('DELETE FROM users WHERE id=ANY($1)', [users]);
  await db.query('DELETE FROM content_revisions WHERE item_id=$1', [itemId]);
  await db.query('DELETE FROM content_items WHERE id=$1', [itemId]);
  await db.query('DELETE FROM content_sources WHERE id=$1', [sourceId]);
  await db.query('DELETE FROM concepts WHERE id=$1', [topic]);
  await db.end();
}
