// FRA-301 against real Postgres (CI Integration B): the boot migration deletes
// the published UD-GSD items a learner can't answer, with every row that points
// at them, keeps every answerable, unpublished or other-source item and its
// learner data as it is, and runs only once.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const url = process.env.TEST_DATABASE_URL;
if (!url || process.env.DATABASE_URL !== url || !['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) {
  throw new Error('DATABASE_URL and TEST_DATABASE_URL must match and point to local PostgreSQL.');
}
const { pool, migrate } = await import('../server/database.js');
const { DELETE_SOURCE, DELETE_VERSION, deleteUnanswerableSql } = await import('../server/delete-unanswerable.js');

const run = `delete-${randomUUID()}`;
const otherSource = `${run}-source`;
const learner = `${run}-learner`;
const tag = `${run}-tag`;
const reviewerKey = `${run}-key`;
const concept = `${run}-concept`;
const itemIds = [];
let createdSource = false;
const choices = [{ id: 'a', text: 'Oui' }, { id: 'b', text: 'Non' }];

async function item(name, source, type, response, evaluation, { status = 'published', revision = true } = {}) {
  const id = `${run}-${name}`; itemIds.push(id);
  await pool.query('INSERT INTO content_items(id,source_id,external_id,item_type,status,cefr_level,cefr_method,exact_hash) VALUES($1,$2,$1,$3,$4,$5,$6,$1)', [id, source, type, status, 'A2', 'human']);
  if (revision) await pool.query('INSERT INTO content_revisions(item_id,revision,prompt,response_json,evaluation_json) VALUES($1,1,$2,$3,$4)', [id, `Prompt ${name}`, response, evaluation]);
  return id;
}
// One row in every table the migration cleans: the review studio's delete set
// and the learner tables. `neighbor` is the other side of a duplicate pair.
async function attach(id, neighbor) {
  await pool.query("INSERT INTO content_tags(item_id,tag_id) VALUES($1,$2)", [id, tag]);
  await pool.query('INSERT INTO content_concepts(item_id,concept_id) VALUES($1,$2)', [id, concept]);
  await pool.query("INSERT INTO media_assets(id,item_id,kind,url) VALUES($1,$1,'image','https://example.test/picture.png')", [id]);
  await pool.query("INSERT INTO content_duplicates(id,item_id,candidate_item_id,similarity) VALUES($1,$1,$2,0.9),($1||'-reverse',$2,$1,0.9)", [id, neighbor]);
  await pool.query("INSERT INTO content_ai_review_errors(target_kind,target_id,version,stage) VALUES('content',$1,'v1',1)", [id]);
  await pool.query("INSERT INTO content_ai_review_chunks(target_kind,target_id,version,stage,chunk_index,verdict,model,findings) VALUES('content',$1,'v1',1,0,'approve','test','[]')", [id]);
  await pool.query("INSERT INTO content_fix_proposals(id,target_kind,target_id,version,type,fixed_by,findings) VALUES($1,'content',$1,'v1','assessment','muse','[]')", [id]);
  await pool.query("INSERT INTO content_final_reviews(id,target_kind,target_id,version,reviewer,note) VALUES($1,'content',$1,'v1','test','test')", [id]);
  await pool.query("INSERT INTO content_reviews(id,item_id,action,reviewer) VALUES($1,$1,'approve','test')", [id]);
  await pool.query("INSERT INTO content_reports(id,item_id,user_id,reason) VALUES($1,$1,$2,'test')", [id, learner]);
  // One search row where the item is the question, one where it is the owner.
  await pool.query(`INSERT INTO question_search_index(kind,question_id,owner_id,level,status,prompt,normalized_task,exact_hash)
    VALUES('content',$1,$1||'-owner','A2','published','test','test',$1),('content',$1||'-question',$1,'A2','published','test','test',$1)`, [id]);
  await pool.query("INSERT INTO content_ai_reviews(id,target_kind,target_id,version,stage,verdict,model,findings) VALUES($1,'content',$1,'v1',1,'approve','test','[]')", [id]);
  await pool.query("INSERT INTO content_ai_review_claims(target_kind,target_id,version,stage,reviewer_key_id,reviewer_name,expires_at) VALUES('content',$1,'v1',2,$2,'test',NOW())", [id, reviewerKey]);
  await pool.query("INSERT INTO learning_attempts(id,user_id,item_id,revision,response_json,evaluation_json) VALUES($1,$2,$1,1,'{}','{}')", [id, learner]);
  await pool.query('INSERT INTO learner_item_state(user_id,item_id) VALUES($1,$2)', [learner, id]);
  await pool.query("INSERT INTO speech_transcriptions(id,user_id,item_id,model,duration_seconds) VALUES($1,$2,$1,'test',1)", [id, learner]);
}
const exists = async id => (await pool.query('SELECT 1 FROM content_items WHERE id=$1', [id])).rowCount === 1;
const statusOf = async id => (await pool.query('SELECT status FROM content_items WHERE id=$1', [id])).rows[0].status;
// Rows left anywhere that still name the item, by table.
async function references(id) {
  const { rows: [counts] } = await pool.query(`SELECT
    (SELECT count(*)::int FROM content_revisions WHERE item_id=$1) AS revisions,
    (SELECT count(*)::int FROM content_tags WHERE item_id=$1) AS tags,
    (SELECT count(*)::int FROM content_concepts WHERE item_id=$1) AS concepts,
    (SELECT count(*)::int FROM media_assets WHERE item_id=$1) AS media,
    (SELECT count(*)::int FROM content_duplicates WHERE item_id=$1 OR candidate_item_id=$1) AS duplicates,
    (SELECT count(*)::int FROM content_reviews WHERE item_id=$1) AS reviews,
    (SELECT count(*)::int FROM content_reports WHERE item_id=$1) AS reports,
    (SELECT count(*)::int FROM question_search_index WHERE question_id=$1 OR owner_id=$1) AS search,
    (SELECT count(*)::int FROM content_ai_reviews WHERE target_id=$1) AS ai_reviews,
    (SELECT count(*)::int FROM content_ai_review_claims WHERE target_id=$1) AS ai_claims,
    (SELECT count(*)::int FROM content_ai_review_errors WHERE target_id=$1) AS ai_errors,
    (SELECT count(*)::int FROM content_ai_review_chunks WHERE target_id=$1) AS ai_chunks,
    (SELECT count(*)::int FROM content_fix_proposals WHERE target_id=$1) AS fix_proposals,
    (SELECT count(*)::int FROM content_final_reviews WHERE target_id=$1) AS final_reviews,
    (SELECT count(*)::int FROM learning_attempts WHERE item_id=$1) AS attempts,
    (SELECT count(*)::int FROM learner_item_state WHERE item_id=$1) AS schedule,
    (SELECT count(*)::int FROM speech_transcriptions WHERE item_id=$1) AS speech,
    (SELECT count(*)::int FROM puzzle_runs WHERE current_item_id=$1 OR $1 = ANY(seen_item_ids)) AS puzzles`, [id]);
  return counts;
}
const none = counts => Object.values(counts).every(n => n === 0);

// migrate() gives these foreign keys cascades; supabase/schema.sql, the schema
// of record, gives them none. The deletion runs with plain keys, as there, so
// each of its explicit deletes is needed for the test to pass.
let foreignKeys = [];
let plainKeys = false;
async function useForeignKeys(plain) {
  for (const key of foreignKeys) {
    const definition = plain ? key.definition.replace(/ ON DELETE (CASCADE|SET NULL|RESTRICT)/u, '') : key.definition;
    await pool.query(`ALTER TABLE ${key.tbl} DROP CONSTRAINT ${key.name}, ADD CONSTRAINT ${key.name} ${definition}`);
  }
  plainKeys = plain;
}

try {
  await migrate();
  createdSource = (await pool.query("INSERT INTO content_sources(id,name,url,license,attribution) VALUES($1,$1,'https://example.test','test','test') ON CONFLICT DO NOTHING RETURNING id", [DELETE_SOURCE])).rowCount === 1;
  await pool.query("INSERT INTO content_sources(id,name,url,license,attribution) VALUES($1,$1,'https://example.test','test','test')", [otherSource]);
  await pool.query("INSERT INTO users(id,email,name,password_hash,password_salt,email_verified) VALUES($1,$2,'Delete Test','unused','unused',TRUE)", [learner, `${learner}@example.test`]);
  await pool.query('INSERT INTO tags(id,slug,label) VALUES($1,$1,$1)', [tag]);
  await pool.query("INSERT INTO content_api_keys(id,key_hash,name,scopes) VALUES($1,$1,'test',ARRAY['content:ai-review'])", [reviewerKey]);
  await pool.query("INSERT INTO concepts(id,concept_type,slug,title) VALUES($1,'test',$1,'Test')", [concept]);

  const doomed = {
    // The legacy shapes: a "read aloud" card and a sentence that answers itself.
    readAloud: await item('read-aloud', DELETE_SOURCE, 'reading', { answer: 'Lisez cette phrase.' }, { mode: 'exact' }),
    echo: await item('echo', DELETE_SOURCE, 'reading', { answer: 'En 1935, il devient militant.' }, { mode: 'normalized_text' }),
    shell: await item('shell', DELETE_SOURCE, 'free_text', null, null, { revision: false }),
    order: await item('order', DELETE_SOURCE, 'word_order', { tokens: ['est', 'fêté', 'Il', 'le', 'mai'], answer: 'Il est fêté le 22 mai.' }, { mode: 'token_order' }),
  };
  const kept = {
    choice: await item('choice', DELETE_SOURCE, 'multiple_choice', { choices, answer: 'a' }, { mode: 'choice' }),
    goodOrder: await item('good-order', DELETE_SOURCE, 'word_order', { tokens: ['marché', 'du', 'vient', 'Il'], answer: 'Il vient du marché.' }, { mode: 'token_order' }),
    pending: await item('pending', DELETE_SOURCE, 'reading', { answer: 'Une phrase.' }, { mode: 'exact' }, { status: 'pending_review' }),
    otherSource: await item('other-source', otherSource, 'reading', { answer: 'Une phrase.' }, { mode: 'exact' }),
  };
  // The doomed items are duplicates of a kept item; the kept item's pair is
  // with another kept item, so it must survive.
  await attach(doomed.order, kept.choice);
  await attach(doomed.shell, kept.choice);
  await attach(kept.goodOrder, kept.pending);
  // A puzzle run that saw a kept item, then two doomed ones, and is on one now.
  const seen = [kept.goodOrder, doomed.order, kept.choice, doomed.readAloud];
  await pool.query("INSERT INTO puzzle_runs(id,user_id,lives_total,lives_left,current_item_id,seen_item_ids,choice_secret) VALUES($1,$2,3,3,$3,$4,'secret')", [run, learner, doomed.readAloud, seen]);
  // Two live races: one pinned a doomed item, the other only kept ones.
  const ref = id => ({ kind: 'content_item', id });
  const rooms = { doomed: `${run}-race-doomed`, kept: `${run}-race-kept` };
  const roomCode = () => randomUUID().replaceAll('-', '').slice(0, 8);
  // Boot expires rooms from other sources (the legacy exam archive), so these use lessons'.
  await pool.query(`INSERT INTO race_rooms(id,code,status,config_json,question_ids,choice_secret,expires_at) VALUES
    ($1,$2,'live','{"source":"lesson_exercises"}',$3,'secret',NOW()+INTERVAL '1 hour'),
    ($4,$5,'live','{"source":"lesson_exercises"}',$6,'secret',NOW()+INTERVAL '1 hour')`,
  [rooms.doomed, roomCode(), JSON.stringify([ref(kept.choice), ref(doomed.order)]), rooms.kept, roomCode(), JSON.stringify([ref(kept.choice), ref(kept.goodOrder)])]);

  // A boot with the deletion already recorded deletes nothing; it lets the
  // other boot steps (tag backfill) settle before the kept item's snapshot.
  await migrate();
  for (const id of Object.values(doomed)) assert.equal(await exists(id), true, 'nothing is deleted before the version is cleared');
  const keptRows = await references(kept.goodOrder);
  assert.ok(Object.values(keptRows).every(n => n > 0), `the kept item has every kind of row: ${JSON.stringify(keptRows)}`);

  foreignKeys = (await pool.query(`SELECT conrelid::regclass::text AS tbl, conname AS name, pg_get_constraintdef(oid) AS definition
    FROM pg_constraint WHERE contype='f' AND confrelid='content_items'::regclass`)).rows;
  assert.ok(foreignKeys.length >= 12, 'every foreign key to content_items');
  await useForeignKeys(true);

  // migrate() already ran on this database; boot again as production will on deploy.
  await pool.query('DELETE FROM schema_migrations WHERE version=$1', [DELETE_VERSION]);
  await migrate();

  for (const [name, id] of Object.entries(doomed)) {
    assert.equal(await exists(id), false, `${name} is deleted`);
    const left = await references(id);
    assert.ok(none(left), `nothing points at ${name}: ${JSON.stringify(left)}`);
  }
  for (const [name, id] of Object.entries(kept)) assert.equal(await exists(id), true, `${name} is kept`);
  assert.equal(await statusOf(kept.choice), 'published', 'an answerable item stays published');
  assert.equal(await statusOf(kept.goodOrder), 'published', 'a word bank that builds its answer stays published');
  assert.equal(await statusOf(kept.pending), 'pending_review', 'only published items are deleted');
  assert.equal(await statusOf(kept.otherSource), 'published', 'other sources are out of scope');
  // A kept item keeps everything that points at it: tags, reviews, attempts, search row.
  assert.deepEqual(await references(kept.goodOrder), keptRows, 'a kept item keeps its rows');
  const [puzzle] = (await pool.query('SELECT current_item_id,seen_item_ids FROM puzzle_runs WHERE id=$1', [run])).rows;
  assert.equal(puzzle.current_item_id, null, 'a run on a deleted item loses it');
  assert.deepEqual(puzzle.seen_item_ids, [kept.goodOrder, kept.choice], 'puzzle history keeps the rest in order');
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM speech_transcriptions WHERE user_id=$1', [learner])).rows[0].n, 3, 'transcriptions stay, unlinked');
  const roomState = async id => (await pool.query('SELECT status,jsonb_array_length(question_ids) AS questions FROM race_rooms WHERE id=$1', [id])).rows[0];
  assert.deepEqual(await roomState(rooms.doomed), { status: 'expired', questions: 0 }, 'a race that pinned a deleted item ends');
  assert.deepEqual(await roomState(rooms.kept), { status: 'live', questions: 2 }, 'other races go on');
  assert.equal((await pool.query('SELECT 1 FROM schema_migrations WHERE version=$1', [DELETE_VERSION])).rowCount, 1);
  assert.equal((await pool.query('SELECT 1 FROM tags WHERE id=$1', [tag])).rowCount, 1, 'shared tags stay');
  assert.equal((await pool.query('SELECT 1 FROM concepts WHERE id=$1', [concept])).rowCount, 1, 'shared concepts stay');
  assert.equal((await references(kept.choice)).duplicates, 0, 'duplicate pairs with a deleted item go from both sides');

  // Once only: the next boot leaves even a new unanswerable row to the publish guard.
  const late = await item('late', DELETE_SOURCE, 'reading', { answer: 'Plus tard.' }, { mode: 'exact' });
  await migrate();
  assert.equal(await statusOf(late), 'published');

  // Two processes booting at once: both finish, and the item is deleted once.
  // A third connection holds the item's row until both runs are waiting, so
  // they really overlap.
  const race = await item('race', DELETE_SOURCE, 'word_order', { tokens: ['Il', 'vient'], answer: 'Il vient du marché.' }, { mode: 'token_order' });
  await pool.query('DELETE FROM schema_migrations WHERE version=$1', [DELETE_VERSION]);
  const holder = await pool.connect();
  let pending;
  try {
    await holder.query('BEGIN');
    await holder.query('SELECT 1 FROM content_items WHERE id=$1 FOR UPDATE', [race]);
    pending = Promise.allSettled([pool.query(deleteUnanswerableSql()), pool.query(deleteUnanswerableSql())]);
    let waiting = 0;
    for (let i = 0; i < 200 && waiting < 2; i++) {
      await new Promise(resolve => setTimeout(resolve, 25));
      waiting = (await pool.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE wait_event_type='Lock' AND query LIKE 'DO $fra301$%'")).rows[0].n;
    }
    assert.equal(waiting, 2, 'both runs are waiting at once');
  } finally {
    await holder.query('COMMIT');
    holder.release();
  }
  const runs = await pending;
  assert.deepEqual(runs.map(outcome => outcome.status), ['fulfilled', 'fulfilled'], String(runs.find(outcome => outcome.status === 'rejected')?.reason));
  assert.equal(await exists(race), false);
  assert.equal(await exists(late), false, 'the second run picked up the late row too');
  console.log('FRA-301 delete migration: deleted with every reference, kept the rest, runs once, safe under concurrent boots');
} finally {
  if (plainKeys) await useForeignKeys(false);
  await pool.query('DELETE FROM puzzle_runs WHERE id=$1', [run]);
  await pool.query('DELETE FROM race_rooms WHERE id LIKE $1', [`${run}-race-%`]);
  if (itemIds.length) {
    for (const table of ['content_ai_reviews', 'content_ai_review_claims', 'content_ai_review_errors', 'content_ai_review_chunks', 'content_fix_proposals', 'content_final_reviews']) {
      await pool.query(`DELETE FROM ${table} WHERE target_id = ANY($1::text[])`, [itemIds]);
    }
    await pool.query('DELETE FROM content_duplicates WHERE item_id = ANY($1::text[]) OR candidate_item_id = ANY($1::text[])', [itemIds]);
    await pool.query('DELETE FROM question_search_index WHERE owner_id = ANY($1::text[]) OR question_id = ANY($1::text[])', [itemIds]);
    for (const table of ['learning_attempts', 'learner_item_state', 'content_reports', 'content_reviews', 'content_tags', 'content_concepts', 'media_assets', 'content_revisions']) {
      await pool.query(`DELETE FROM ${table} WHERE item_id = ANY($1::text[])`, [itemIds]);
    }
    await pool.query('DELETE FROM content_items WHERE id = ANY($1::text[])', [itemIds]);
  }
  await pool.query('DELETE FROM users WHERE id=$1', [learner]);
  await pool.query('DELETE FROM tags WHERE id=$1', [tag]);
  await pool.query('DELETE FROM concepts WHERE id=$1', [concept]);
  await pool.query('DELETE FROM content_api_keys WHERE id=$1', [reviewerKey]);
  await pool.query('DELETE FROM content_sources WHERE id=$1', [otherSource]);
  if (createdSource) await pool.query('DELETE FROM content_sources WHERE id=$1', [DELETE_SOURCE]);
  await pool.end();
}
