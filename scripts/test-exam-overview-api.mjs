// FRA-274: GET /api/me/exam/overview against real Postgres and the real API
// (CI Integration B). A new learner (empty history), a DELF learner with a
// completed attempt, its FRA-192 report and an attempt in progress, the
// ?exam= override for each exam kind, ownership and authentication.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { Pool } from 'pg';

const url = process.env.TEST_DATABASE_URL;
if (!url || !['localhost', '127.0.0.1'].includes(new URL(url).hostname)) throw new Error('TEST_DATABASE_URL must point to local PostgreSQL.');
const db = new Pool({ connectionString: url });
const port = 32000 + Math.floor(Math.random() * 10000), root = `http://127.0.0.1:${port}`;
const api = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, DATABASE_URL: url, PORT: String(port), HOST: '127.0.0.1' }, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; api.stdout.on('data', c => log += c); api.stderr.on('data', c => log += c);
const id = `exam-overview-test-${randomUUID()}`;
const users = ['new', 'delf', 'other'].map(name => ({ name, id: `${id}-${name}`, token: randomUUID() }));
const [fresh, delf, other] = users;
async function call(path, token) {
  const r = await fetch(root + path, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: r.status, body: await r.json(), cache: r.headers.get('cache-control') };
}
const overview = (who, query = '') => call(`/api/me/exam/overview${query}`, who.token);
const sections = [{ key: 'CO', label: 'Compréhension orale', seconds: 1500 }, { key: 'CE', label: 'Compréhension écrite', seconds: 2700 }, { key: 'PE', label: 'Production écrite', seconds: 2700 }, { key: 'PREP', label: 'Préparation', seconds: 600 }, { key: 'PO', label: 'Production orale', seconds: 900 }];
const state = (status, sectionIndex) => ({ paper: 'P1', level: 'B1', variant: 'france', identity: 'DELF', sections, sectionIndex, oralTaskIndex: 0, oralTaskCount: 3, status, deadline: null, tasks: {}, answers: {} });
try {
  let healthy = false; for (let i = 0; i < 150; i++) { if (api.exitCode !== null) break; try { if ((await fetch(root + '/api/health')).ok) { healthy = true; break; } } catch {} await new Promise(r => setTimeout(r, 100)); } assert(healthy, log);
  for (const who of users) {
    await db.query('INSERT INTO users(id,email,name,first_name,password_hash,password_salt,email_verified) VALUES($1,$2,$3,$4,$5,$6,TRUE)', [who.id, `${who.id}@example.test`, 'Exam Overview Test', 'Lina', 'unused', 'unused']);
    await db.query("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES($1,$2,$3,NOW()+INTERVAL '1 hour')", [randomUUID(), who.id, createHash('sha256').update(who.token).digest('hex')]);
  }
  assert.equal((await call('/api/me/exam/overview')).status, 401);

  // A new learner: empty history, default exam, nothing unavailable.
  let res = await overview(fresh);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.cache, 'no-store');
  assert.deepEqual([res.body.exam, res.body.exam_source, res.body.level, res.body.target], ['tcf_canada', 'default', 'A1', null]);
  assert.deepEqual(res.body.history, []);
  assert.equal(res.body.sections.length, 4);
  assert.ok(res.body.sections.every(s => s.last_attempt === null));
  assert.equal(res.body.next_mock.status, 'unavailable');
  assert.deepEqual(res.body.unavailable, [], log);

  // Each exam kind via ?exam=, still empty.
  for (const kind of ['tcf_canada', 'tef_canada', 'delf_dalf']) {
    res = await overview(fresh, `?exam=${kind}`);
    assert.equal(res.status, 200);
    assert.deepEqual([res.body.exam, res.body.exam_source, res.body.history.length], [kind, 'query', 0]);
    assert.deepEqual(res.body.unavailable, []);
  }
  assert.equal((await overview(fresh, '?exam=ielts')).status, 400);

  // A DELF learner at B1: one completed attempt with its report, one in progress.
  await db.query("INSERT INTO learner_profiles(user_id,learning_goal,goal_detail,current_level,target_score) VALUES($1,'exam','delf_dalf','B1',6)", [delf.id]);
  const done = `${id}-done`, open = `${id}-open`, unreported = `${id}-unreported`, reviewedLate = `${id}-reviewed-late`;
  await db.query("INSERT INTO exam_sessions(id,user_id,state,created_at) VALUES($1,$2,$3,NOW()-INTERVAL '2 days')", [done, delf.id, JSON.stringify(state('completed', 5))]);
  await db.query('INSERT INTO exam_sessions(id,user_id,state) VALUES($1,$2,$3)', [open, delf.id, JSON.stringify(state('between_sections', 2))]);
  const report = { sessionId: done, version: 1, createdAt: new Date().toISOString(), identity: 'DELF', variant: 'france', targetLevel: 'B1', assessedLevel: null, mapping: 'CEFR', disclaimer: 'x',
    sections: [
      { key: 'CO', label: 'Compréhension orale', skill: 'ecouter', status: 'graded', score: 6, max: 9, criteria: [] },
      { key: 'CE', label: 'Compréhension écrite', skill: 'lire', status: 'graded', score: 7, max: 9, criteria: [] },
      { key: 'PE', label: 'Production écrite', skill: 'ecrire', status: 'ungraded', score: null, max: null, criteria: [] },
      { key: 'PO', label: 'Production orale', skill: 'parler', status: 'ungraded', score: null, max: null, criteria: [] },
    ] };
  await db.query("INSERT INTO exam_reports(session_id,user_id,report,created_at) VALUES($1,$2,$3,NOW()-INTERVAL '1 hour')", [done, delf.id, JSON.stringify(report)]);
  // An older finished mock whose report was never opened (reports are generated on demand).
  await db.query("INSERT INTO exam_sessions(id,user_id,state,created_at,updated_at) VALUES($1,$2,$3,NOW()-INTERVAL '5 days',NOW()-INTERVAL '4 days')", [unreported, delf.id, JSON.stringify(state('completed', 5))]);
  // The oldest mock, finished 6 days ago, whose report was only opened now:
  // it stays last and dated by completion, and never becomes the "last attempt".
  await db.query("INSERT INTO exam_sessions(id,user_id,state,created_at,updated_at) VALUES($1,$2,$3,NOW()-INTERVAL '7 days',NOW()-INTERVAL '6 days')", [reviewedLate, delf.id, JSON.stringify(state('completed', 5))]);
  const lateReport = { ...report, sessionId: reviewedLate, sections: report.sections.map(section => section.status === 'graded' ? { ...section, score: 2 } : section) };
  await db.query('INSERT INTO exam_reports(session_id,user_id,report,created_at) VALUES($1,$2,$3,NOW())', [reviewedLate, delf.id, JSON.stringify(lateReport)]);
  const finished = (await db.query('SELECT updated_at FROM exam_sessions WHERE id=$1', [reviewedLate])).rows[0].updated_at.toISOString();

  res = await overview(delf);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const body = res.body;
  assert.deepEqual([body.exam, body.exam_source, body.level], ['delf_dalf', 'profile', 'B1']);
  assert.deepEqual(body.target, { score: 6, scale: 'cefr' });
  assert.deepEqual([body.next_mock.status, body.next_mock.session_id, body.next_mock.section], ['in_progress', open, 'PE']);
  assert.equal(body.history.length, 12, 'the reported attempt, the unreported one, then the oldest one reviewed late');
  assert.deepEqual(body.history.slice(0, 4).map(row => [row.section, row.score, row.max, row.estimated_nclc]), [['CO', 6, 9, null], ['CE', 7, 9, null], ['PE', null, null, null], ['PO', null, null, null]]);
  assert.deepEqual(body.history.slice(4, 8).map(row => [row.session_id, row.section, row.status, row.score]), ['CO', 'CE', 'PE', 'PO'].map(key => [unreported, key, 'pending', null]), 'no report yet: pending, PREP left out');
  assert.equal(body.history[4].review_link, `/app/exam-reports?session=${encodeURIComponent(unreported)}`);
  assert.equal(body.history[0].review_link, `/app/exam-reports?session=${encodeURIComponent(done)}`);
  assert.deepEqual(body.history.slice(8).map(row => [row.session_id, row.section, row.score]), [[reviewedLate, 'CO', 2], [reviewedLate, 'CE', 2], [reviewedLate, 'PE', null], [reviewedLate, 'PO', null]], 'ordered by completion, not by when the report was generated');
  assert.equal(body.history[8].date, finished, 'dated by completion');
  assert.equal(body.sections.find(s => s.key === 'CE').last_attempt.score, 7, 'the newest attempt, not the latest report');
  assert.deepEqual(body.sections.map(s => s.minutes), [25, 45, 45, 15]);
  assert.equal(body.estimates, null);
  assert.deepEqual(body.unavailable, []);

  // The same learner on TCF: DELF attempts are not TCF history; no TCF mock exists.
  res = await overview(delf, '?exam=tcf_canada');
  assert.deepEqual([res.body.history.length, res.body.next_mock.status, res.body.target], [0, 'unavailable', null]);
  assert.equal(res.body.estimates.basis, 'tcf_canada');

  // Ownership: another learner never sees these attempts.
  res = await overview(other, '?exam=delf_dalf');
  assert.deepEqual([res.body.history.length, res.body.next_mock.status], [0, 'unavailable']);

  console.log('exam overview API: ok (401, new learner, each exam kind, 400, DELF history and in-progress mock, TCF switch, ownership)');
} finally {
  for (const who of users) await db.query('DELETE FROM users WHERE id=$1', [who.id]).catch(() => {});
  api.kill(); await db.end();
}
