// FRA-300 / FRA-301 against real Postgres and the real API (CI Integration B).
// An item a learner can't answer (no revision, a reading item without
// choices, a word bank that doesn't build its answer) is never served,
// listed or counted for learners, can't be published through the final
// review queue (not even by override), and can still be rejected. The SQL guard agrees with the
// JS guard row for row.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { answerableSql, hasAudioSql, isAnswerable } from '../server/item-integrity.js';
import { reviewVersion } from '../server/ai-content-review.js';
import { loadExamTasks } from '../server/exam-sessions.js';

const url = process.env.TEST_DATABASE_URL;
if (!url || !['localhost', '127.0.0.1'].includes(new URL(url).hostname)) throw new Error('TEST_DATABASE_URL must point to local PostgreSQL.');
const db = new Pool({ connectionString: url });
// Below Linux's ephemeral range (32768+), so an outgoing connection can't hold the port.
const port = 20000 + Math.floor(Math.random() * 10000), root = `http://127.0.0.1:${port}`;
const reviewKey = `integrity-${randomUUID()}`;
const api = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, DATABASE_URL: url, PORT: String(port), HOST: '127.0.0.1', CONTENT_API_KEY: reviewKey }, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; api.stdout.on('data', c => { log += c; }); api.stderr.on('data', c => { log += c; });
const run = `integrity-${randomUUID()}`;
const sourceId = `${run}-source`, userId = `${run}-learner`, token = randomUUID();
const itemIds = [];
const choices = [{ id: 'a', text: 'Oui' }, { id: 'b', text: 'Non' }];
const LEVEL = 'C2';

async function item(name, type, response, evaluation, { status = 'published', revision = true, metadata = {}, media = [] } = {}) {
  const id = `${run}-${name}`; itemIds.push(id);
  // difficulty 0 puts these first in the session plan's fresh list, so a
  // missing guard would show up there.
  await db.query('INSERT INTO content_items(id,source_id,external_id,item_type,status,cefr_level,cefr_method,exact_hash,difficulty_score) VALUES($1,$2,$1,$3,$4,$5,$6,$1,0)', [id, sourceId, type, status, LEVEL, 'human']);
  if (revision) await db.query('INSERT INTO content_revisions(item_id,revision,prompt,response_json,evaluation_json,metadata_json) VALUES($1,1,$2,$3,$4,$5)', [id, `Prompt ${name}`, response, evaluation, metadata]);
  for (const medium of media) {
    const { kind, url = `https://example.test/${name}.${kind}` } = typeof medium === 'string' ? { kind: medium } : medium;
    await db.query('INSERT INTO media_assets(id,item_id,kind,url) VALUES($1,$2,$3,$4)', [randomUUID(), id, kind, url]);
  }
  return id;
}
async function call(path, { method = 'GET', body, auth = 'learner' } = {}) {
  const headers = { 'content-type': 'application/json', ...(auth === 'learner' ? { authorization: `Bearer ${token}` } : {}), ...(auth === 'review' ? { 'x-api-key': reviewKey } : {}) };
  const response = await fetch(root + path, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: response.status, body: await response.json() };
}
const ids = list => new Set(list.map(entry => entry.id));
const listed = async auth => ids((await call(`/api/content/v1/items?status=published&level=${LEVEL}&limit=100`, { auth })).body.items);
const counts = async () => (await call(`/api/content/v1/item-counts?level=${LEVEL}`)).body.byType;

try {
  let healthy = false;
  for (let i = 0; i < 100 && api.exitCode === null; i++) {
    try { if ((await fetch(`${root}/api/health`)).ok) { healthy = true; break; } } catch { /* starting */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert(healthy, `API did not start: ${log}`);
  await db.query('INSERT INTO content_sources(id,name,url,license,attribution) VALUES($1,$1,$2,$3,$4)', [sourceId, 'https://example.test', 'test', 'test']);
  await db.query('INSERT INTO users(id,email,name,password_hash,password_salt,email_verified) VALUES($1,$2,$3,$4,$5,TRUE)', [userId, `${userId}@example.test`, 'Integrity Test', 'unused', 'unused']);
  await db.query("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES($1,$2,$3,NOW()+INTERVAL '1 hour')", [randomUUID(), userId, createHash('sha256').update(token).digest('hex')]);

  const good = {
    wordOrder: await item('wo-good', 'word_order', { tokens: ['22', 'mai', 'Il', 'est', 'fêté', 'le'], answer: 'Il est fêté le 22 mai.' }, { mode: 'token_order' }),
    contraction: await item('wo-du', 'word_order', { tokens: ['marché', 'du', 'vient', 'Il'], answer: 'Il vient du marché.' }, { mode: 'token_order' }),
    reading: await item('reading-good', 'reading', { choices, answer: 'a' }, { mode: 'choice' }),
    choice: await item('mc-good', 'multiple_choice', { choices, answer: 'a' }, { mode: 'choice' }),
    phrase: await item('wo-de-la', 'word_order', { tokens: ['bière', 'de la', 'Je', 'bois'], answer: 'Je bois de la bière.' }, { mode: 'token_order' }),
    listening: await item('listening-good', 'listening', { choices, answer: 'b' }, { mode: 'choice' }, { media: ['audio'] }),
    listenRepeat: await item('listen-repeat-good', 'listen_repeat', { answer: 'Bonjour' }, { mode: 'normalized_text' }, { media: ['audio'] }),
    // Legacy imports store the answer as the choice text; grading folds case and the trailing "?".
    legacy: await item('mc-legacy-text', 'multiple_choice', { choices: [{ id: 'a', text: 'Ça va ?' }, { id: 'b', text: 'Non' }], answer: 'ça va' }, { mode: 'choice' }),
  };
  const bad = {
    number: await item('wo-number', 'word_order', { tokens: ['est', 'fêté', 'Il', 'le', 'mai'], answer: 'Il est fêté le 22 mai.' }, { mode: 'token_order' }),
    split: await item('wo-split', 'word_order', { tokens: ['Il', 'vient', 'de', 'le', 'marché'], answer: 'Il vient du marché.' }, { mode: 'token_order' }),
    initials: await item('wo-initials', 'word_order', { tokens: ['Smith', 'arrive'], answer: 'J.A. Smith arrive.' }, { mode: 'token_order' }),
    reading: await item('reading-bare', 'reading', { answer: 'En 1935, il devient militant.' }, { mode: 'exact' }),
    noRevision: await item('free-text-empty', 'free_text', null, null, { revision: false }),
    phraseOrder: await item('wo-la-de', 'word_order', { tokens: ['bière', 'la de', 'Je', 'bois'], answer: 'Je bois de la bière.' }, { mode: 'token_order' }),
    noAnswer: await item('reading-no-answer', 'reading', { choices }, { mode: 'choice' }),
    listening: await item('listening-bare', 'listening', { answer: 'bonjour' }, { mode: 'normalized_text' }, { media: ['audio'] }),
    // Good choices, but no clip to listen to (an image isn't one).
    listeningNoClip: await item('listening-no-clip', 'listening', { choices, answer: 'b' }, { mode: 'choice' }, { media: ['image'] }),
    // A stored clip with a blank or relative URL plays nothing.
    listeningBlankClip: await item('listening-blank-clip', 'listening', { choices, answer: 'b' }, { mode: 'choice' }, { media: [{ kind: 'audio', url: '' }, { kind: 'audio', url: 'clip.mp3' }] }),
    // Not blank, but no URL a player loads: new URL() rejects both.
    listeningMalformedClip: await item('listening-malformed-clip', 'listening', { choices, answer: 'b' }, { mode: 'choice' }, { media: [{ kind: 'audio', url: 'http://%' }, { kind: 'audio', url: 'https://example.test:99999/a.mp3' }] }),
    // The card plays the first clip: a good clip beside a broken one isn't enough.
    listeningMixedClips: await item('listening-mixed-clips', 'listening', { choices, answer: 'b' }, { mode: 'choice' }, { media: [{ kind: 'audio', url: 'clip.mp3' }, 'audio'] }),
    // A listen-and-repeat card shows its answer controls only after its clip plays.
    listenRepeatNoClip: await item('listen-repeat-no-clip', 'listen_repeat', { answer: 'Bonjour' }, { mode: 'normalized_text' }),
    // Matching bank, wrong evaluator: the card submits a token array the exact evaluator can't match.
    exactEvaluator: await item('wo-exact', 'word_order', { tokens: ['suis', 'Je'], answer: 'Je suis' }, { mode: 'exact' }),
    // A cloze graded by the choice evaluator: Practice shows a typing card with no choices to pick.
    clozeChoice: await item('cloze-choice', 'cloze', { choices, answer: 'a' }, { mode: 'choice' }),
    // A typed answer with nothing to grade against: every answer is wrong.
    typedNoAnswer: await item('cloze-no-answer', 'cloze', {}, { mode: 'exact' }),
  };
  // Every branch of the typed-answer check, for the SQL/JS agreement below.
  // Rejected, so no learner surface sees them.
  const typed = async (name, type, response, evaluation) => item(name, type, response, evaluation, { status: 'rejected' });
  const typedGood = [
    await typed('t-expected', 'cloze', { expected: 'parle' }, { mode: 'normalized_text' }),
    await typed('t-eval-answer', 'cloze', {}, { mode: 'exact', answer: 'parle' }),
    await typed('t-scoring', 'vocabulary', { answer: 'Bonjour' }, { scoring: 'exact_match_case_insensitive' }),
    await typed('t-accepted', 'vocabulary', { accepted_answers: ['', 'chat'] }, {}),
    await typed('t-number', 'vocabulary', { answer: 5 }, {}),
    await typed('t-rubric-default', 'writing_prompt', {}, { rubric: 'Explain why.' }),
    await typed('t-rubric', 'cloze', {}, { mode: 'rubric' }),
    await typed('t-token-order', 'cloze', { answer: 'Je suis' }, { mode: 'token_order' }),
    await typed('t-speaking', 'speaking_prompt', {}, { mode: 'exact' }),
  ];
  const typedBad = [
    await typed('t-blank', 'cloze', { answer: '   ' }, { mode: 'exact' }),
    await typed('t-punctuation', 'cloze', { answer: '...' }, { mode: 'normalized_text' }),
    await typed('t-object', 'cloze', { answer: { text: 'parle' } }, { mode: 'normalized_text' }),
    await typed('t-nothing', 'vocabulary', {}, {}),
    await typed('t-null-answer', 'vocabulary', { expected: 'chat' }, { answer: null }),
    await typed('t-accepted-empty', 'vocabulary', { accepted_answers: ['', null] }, {}),
    await typed('t-token-punctuation', 'cloze', { answer: '?!' }, { mode: 'token_order' }),
    await typed('t-no-rubric', 'writing_prompt', {}, { rubric: '' }),
  ];
  const pendingBad = await item('pending-bare', 'reading', { answer: 'Une phrase.' }, { mode: 'exact' }, { status: 'pending_review' });
  const pendingGood = await item('pending-good', 'multiple_choice', { choices, answer: 'b' }, { mode: 'choice' }, { status: 'pending_review' });
  const pendingNoClip = await item('pending-no-clip', 'listening', { choices, answer: 'b' }, { mode: 'choice' }, { status: 'pending_review' });
  const pendingClip = await item('pending-clip', 'listening', { choices, answer: 'b' }, { mode: 'choice' }, { status: 'pending_review', media: ['audio'] });

  // The SQL guard and the JS guard agree on every row, revision or not.
  const rows = (await db.query(`SELECT i.id,i.item_type,r.response_json,r.evaluation_json,${hasAudioSql()} AS has_audio,${answerableSql()} AS sql_ok
    FROM content_items i LEFT JOIN content_revisions r ON r.item_id=i.id AND r.revision=i.current_revision WHERE i.id=ANY($1)`, [itemIds])).rows;
  assert.equal(rows.length, itemIds.length);
  for (const row of rows) assert.equal(row.sql_ok, isAnswerable(row), `${row.id}: SQL and JS disagree`);
  assert.deepEqual(rows.filter(row => !row.sql_ok).map(row => row.id).sort(), [...Object.values(bad), ...typedBad, pendingBad, pendingNoClip].sort());
  assert(typedGood.every(id => rows.find(row => row.id === id).sql_ok), 'typed items with a reference are answerable');

  // Learner listing leaves them out; reviewers still see them to reject them.
  const learnerList = await listed('learner');
  for (const id of Object.values(good)) assert(learnerList.has(id), `${id} is listed`);
  for (const id of Object.values(bad)) assert(!learnerList.has(id), `${id} is hidden from learners`);
  const reviewerList = await listed('review');
  for (const id of [bad.number, bad.reading, bad.phraseOrder, bad.noAnswer, bad.exactEvaluator]) assert(reviewerList.has(id), `${id} is listed for reviewers`);
  // ...and so does the single-item read: learners get 404, reviewers get the row.
  for (const id of [bad.number, bad.reading, bad.noRevision, bad.exactEvaluator, bad.listeningNoClip]) assert.equal((await call(`/api/content/v1/items/${encodeURIComponent(id)}`)).status, 404, `${id} can't be read by id`);
  assert.equal((await call(`/api/content/v1/items/${encodeURIComponent(bad.number)}`, { auth: 'review' })).status, 200, 'reviewers can still read it');
  assert.equal((await call(`/api/content/v1/items/${encodeURIComponent(good.wordOrder)}`)).status, 200, 'answerable items read as before');
  const listeningRead = await call(`/api/content/v1/items/${encodeURIComponent(good.listening)}`);
  assert.equal(listeningRead.status, 200, 'a listening item with its clip reads as before');
  assert(!('has_audio' in listeningRead.body), 'the guard column stays out of the item body');
  // Grading refuses them too: a client holding the id gets 404, no attempt and no answer.
  for (const id of [bad.number, bad.reading, bad.noRevision, bad.exactEvaluator, bad.listeningNoClip]) {
    const attempt = await call('/api/me/attempts', { method: 'POST', body: { item_id: id, response: ['Il', 'est'] } });
    assert.equal(attempt.status, 404, `${id} can't be graded`);
    assert(!('reveal' in attempt.body), `${id} reveals no answer`);
  }
  assert.equal(Number((await db.query('SELECT COUNT(*) FROM learning_attempts WHERE user_id=$1', [userId])).rows[0].count), 0, 'no attempt was recorded');
  const graded = await call('/api/me/attempts', { method: 'POST', body: { item_id: good.wordOrder, response: ['Il', 'est', 'fêté', 'le', '22', 'mai'] } });
  assert.deepEqual([graded.status, graded.body.correct], [201, true], 'answerable items grade as before');
  await db.query('DELETE FROM learning_attempts WHERE user_id=$1', [userId]);
  await db.query('DELETE FROM learner_item_state WHERE user_id=$1', [userId]);
  const readingCard = (await call(`/api/content/v1/items?status=published&level=${LEVEL}&type=reading&limit=100`)).body.items.find(entry => entry.id === good.reading);
  assert.deepEqual(readingCard.choices, choices, 'reading items reach the card with their choices');
  const listeningCard = (await call(`/api/content/v1/items?status=published&level=${LEVEL}&type=listening&limit=100`)).body.items.find(entry => entry.id === good.listening);
  assert.deepEqual(listeningCard.choices, choices, 'listening items reach the card with their choices');

  // FRA-321: the legacy section reads no longer serve exercise_items drills,
  // and grading refuses one, so a stale client gets nothing to answer.
  const drillSection = `T${run.slice(-8).toUpperCase()}`;
  await db.query(`INSERT INTO example_sentences(id,source_id,source_sentence_id,text,cefr_section,token_count,verb_count,noun_count,adjective_count,adposition_count,difficulty_score,metadata_json)
    VALUES($1,$2,$1,'Je parle français.',$3,3,1,1,0,0,1,'{}')`, [`${run}-sentence`, sourceId, drillSection]);
  await db.query("INSERT INTO exercise_items(id,example_id,cefr_section,exercise_type,prompt,answer,review_status) VALUES($1,$2,$3,'spelling','Écrivez la phrase.','Je parle français.','published')", [`${run}-drill`, `${run}-sentence`, drillSection]);
  const legacySection = await call(`/api/content/sections/${drillSection}`, { auth: 'none' });
  assert.equal(legacySection.status, 200);
  assert.deepEqual([legacySection.body.examples.length, legacySection.body.exercises], [1, []], 'the section keeps its examples and serves no drills');
  const legacySummary = (await call('/api/content/sections', { auth: 'none' })).body.sections.find(row => row.section === drillSection);
  assert.equal(Number(legacySummary.exercise_count), 0, 'the summary counts no drills');
  const drillAttempt = await call('/api/me/attempts', { method: 'POST', body: { item_kind: 'exercise', legacy_ref: `${run}-drill`, response: 'Je parle français.' } });
  assert.equal(drillAttempt.status, 404, 'a drill is not graded');
  assert(!('reveal' in drillAttempt.body), 'a drill reveals no answer');
  assert.equal(Number((await db.query('SELECT COUNT(*) FROM learning_attempts WHERE user_id=$1', [userId])).rows[0].count), 0, 'no drill attempt was recorded');

  // Session plan: fresh items and due reviews skip them, and so do the counts.
  for (const id of [...Object.values(good), ...Object.values(bad)]) {
    await db.query("INSERT INTO learner_item_state(user_id,item_id,due_at) VALUES($1,$2,NOW()-INTERVAL '1 minute')", [userId, id]);
  }
  let plan = (await call(`/api/me/session-plan?section=${LEVEL}`)).body;
  const reviews = plan.queue.filter(entry => entry.queue_kind === 'review').map(entry => entry.id);
  for (const id of Object.values(bad)) assert(!reviews.includes(id), `${id} is not a due review`);
  assert.equal(plan.reviewsDue, Object.values(good).length, 'due count only counts answerable items');
  const dueList = ids((await call('/api/me/review-due')).body.items);
  for (const id of Object.values(good)) assert(dueList.has(id), `${id} is due`);
  for (const id of Object.values(bad)) assert(!dueList.has(id), `${id} is not due`);
  await db.query('DELETE FROM learner_item_state WHERE user_id=$1', [userId]);
  plan = (await call(`/api/me/session-plan?section=${LEVEL}`)).body;
  const fresh = plan.queue.filter(entry => entry.queue_kind === 'new').map(entry => entry.id);
  for (const id of Object.values(bad)) assert(!fresh.includes(id), `${id} is not served as new`);
  for (const id of Object.values(good)) assert(fresh.includes(id), `${id} is served as new`);

  // Mock exam: its task loader is a query of its own. A reading task with no
  // choices is left out, so its paper is incomplete (validateExamTasks) and no mock starts on it.
  const paper = `${run}-paper`;
  const examTask = order => ({ practice_stage: 'exam', context_region: 'france', exam_section: 'CE', exam_language: 'fr', exam_reviewed: 'true',
    exam_family: 'DALF', exam_paper: paper, exam_order: order, exam_count: 2 });
  const examGood = await item('exam-ce-good', 'reading', { choices, answer: 'a' }, { mode: 'choice' }, { metadata: examTask(1) });
  const examBad = await item('exam-ce-bare', 'reading', { answer: 'a' }, { mode: 'exact' }, { metadata: examTask(2) });
  assert.deepEqual((await loadExamTasks(db, LEVEL, 'france', 'CE', paper)).map(task => [task.id, task.choices.length]), [[examGood, 2]], 'the bare reading task is not an exam task');

  // Publish guard. The item route no longer publishes (409); the final review
  // queue does, and even a human override refuses an item with nothing to answer.
  for (const action of ['approve', 'publish']) {
    assert.equal((await call(`/api/content/v1/items/${encodeURIComponent(pendingBad)}/${action}`, { method: 'POST', auth: 'review', body: {} })).status, 409);
  }
  const version = async id => reviewVersion({ ...(await db.query(`SELECT i.id,i.item_type,i.current_revision AS version,i.review_cycle,i.cefr_level,i.status,r.metadata_json,r.prompt,r.context,r.response_json,r.evaluation_json
    FROM content_items i JOIN content_revisions r ON r.item_id=i.id AND r.revision=i.current_revision WHERE i.id=$1`, [id])).rows[0], kind: 'content' });
  const forcePublish = async id => call('/api/content/v1/review/force-publish', { method: 'POST', auth: 'review',
    body: { items: [{ kind: 'content', id, version: await version(id) }], reviewer: 'integrity test', note: 'FRA-300/301', override_note: 'testing the guard' } });
  const refused = await forcePublish(pendingBad);
  assert.equal(refused.status, 422, JSON.stringify(refused.body));
  assert.deepEqual(refused.body.errors, ["A learner can't answer this item: reading needs at least two choices."]);
  assert.equal((await db.query('SELECT status FROM content_items WHERE id=$1', [pendingBad])).rows[0].status, 'pending_review', 'status unchanged');
  const published = await forcePublish(pendingGood);
  assert.equal(published.status, 200, JSON.stringify(published.body));
  // A listening item needs its clip to pass final review.
  const noClip = await forcePublish(pendingNoClip);
  assert.equal(noClip.status, 422, JSON.stringify(noClip.body));
  assert.deepEqual(noClip.body.errors, ["A learner can't answer this item: listening needs an audio clip."]);
  const withClip = await forcePublish(pendingClip);
  assert.equal(withClip.status, 200, JSON.stringify(withClip.body));

  // Counts never included them, so retiring them through reject changes nothing.
  const before = await counts();
  for (const id of Object.values(bad)) {
    const rejected = await call(`/api/content/v1/items/${encodeURIComponent(id)}/reject`, { method: 'POST', auth: 'review', body: { note: 'FRA-300/301: nothing to answer' } });
    assert.deepEqual([rejected.status, rejected.body.status], [200, 'rejected'], `${id} can be retired`);
  }
  assert.deepEqual(await counts(), before, 'unanswerable items were never counted');
  assert.equal(Number((await db.query("SELECT COUNT(*) FROM content_reviews WHERE item_id=ANY($1) AND action='reject'", [Object.values(bad)])).rows[0].count), Object.values(bad).length, 'each retirement is audited');
  console.log('item integrity API checks passed');
} catch (error) {
  console.error(log);
  throw error;
} finally {
  api.kill();
  try {
    await db.query('DELETE FROM sessions WHERE user_id=$1', [userId]);
    await db.query('DELETE FROM learner_item_state WHERE user_id=$1', [userId]);
    for (const table of ['learning_attempts', 'learner_activity_days', 'learner_concept_mastery']) await db.query(`DELETE FROM ${table} WHERE user_id=$1`, [userId]);
    await db.query('DELETE FROM users WHERE id=$1', [userId]);
    await db.query('DELETE FROM content_reviews WHERE item_id=ANY($1)', [itemIds]);
    await db.query("DELETE FROM content_final_reviews WHERE target_kind='content' AND target_id=ANY($1)", [itemIds]);
    await db.query("DELETE FROM question_search_index WHERE kind='content' AND owner_id=ANY($1)", [itemIds]);
    await db.query('DELETE FROM media_assets WHERE item_id=ANY($1)', [itemIds]);
    await db.query('DELETE FROM content_revisions WHERE item_id=ANY($1)', [itemIds]);
    await db.query('DELETE FROM content_items WHERE id=ANY($1)', [itemIds]);
    await db.query('DELETE FROM exercise_items WHERE id=$1', [`${run}-drill`]);
    await db.query('DELETE FROM example_sentences WHERE id=$1', [`${run}-sentence`]);
    await db.query('DELETE FROM content_sources WHERE id=$1', [sourceId]);
  } finally {
    await db.end();
  }
}
