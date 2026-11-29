// PostgreSQL integration: run only against CI's disposable database.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
if (!process.env.TEST_DATABASE_URL) throw new Error('TEST_DATABASE_URL must point to a disposable PostgreSQL database.');
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
const { pool, migrate } = await import('../server/database.js');
const migration = await readFile(new URL('../supabase/migrations/20261115220000_remove_legacy_exam_archive.sql', import.meta.url), 'utf8');
const id = `retirement-${randomUUID()}`;
const client = await pool.connect();
try {
  await migrate();
  assert.equal((await client.query("SELECT to_regclass('public.exam_questions') AS name")).rows[0].name, null, 'Fresh startup must not recreate the table');
  await client.query('CREATE TABLE public.exam_questions(id TEXT PRIMARY KEY, prompt TEXT)');
  await client.query('INSERT INTO public.exam_questions VALUES($1,$2)', [id, 'Synthetic unarchived question']);
  await client.query('INSERT INTO users(id,email,name,password_hash,password_salt) VALUES($1,$2,$3,$4,$5)', [id, `${id}@example.test`, 'Retirement test', 'unused', 'unused']);
  await client.query(`INSERT INTO learning_attempts(id,user_id,item_kind,legacy_ref,revision,response_json,evaluation_json)
    VALUES($1,$2,'exercise',$1,1,'"answer"','{}')`, [id,id]);
  await assert.rejects(client.query(migration), /archive is stale/);
  await client.query('ROLLBACK');
  assert.equal((await client.query('SELECT count(*)::int AS count FROM public.exam_questions')).rows[0].count, 1, 'Guard failure must leave source rows intact');
  await client.query('DELETE FROM public.exam_questions WHERE id=$1', [id]); // Synthetic fixture only.
  // Attempts alone also require an archive, even if the question table is empty.
  await client.query("UPDATE learning_attempts SET item_kind='exam_question' WHERE id=$1", [id]);
  await assert.rejects(client.query(migration), /archive is stale/);
  await client.query('ROLLBACK');
  await client.query("UPDATE learning_attempts SET item_kind='exercise' WHERE id=$1", [id]);
  await client.query(migration);
  assert.equal((await client.query("SELECT to_regclass('public.exam_questions') AS name")).rows[0].name, null);
  assert.equal((await client.query('SELECT count(*)::int AS count FROM learning_attempts WHERE id=$1', [id])).rows[0].count, 1, 'Drop must retain learner history');
  await migrate();
  assert.equal((await client.query("SELECT to_regclass('public.exam_questions') AS name")).rows[0].name, null, 'Restart after drop must succeed without recreating the table');
  await client.query(migration); // Retirement is idempotent.
  // Startup itself must perform the drop: an empty legacy table is dropped by
  // migrate(), not only by running the migration file directly.
  await client.query('CREATE TABLE public.exam_questions(id TEXT PRIMARY KEY, prompt TEXT)');
  await migrate();
  assert.equal((await client.query("SELECT to_regclass('public.exam_questions') AS name")).rows[0].name, null, 'migrate() must drop an empty legacy table');
  console.log('Archive guards, rollback, table removal, history retention and API restart passed');
} finally {
  await client.query('ROLLBACK');
  await client.query('DELETE FROM learning_attempts WHERE user_id=$1', [id]);
  await client.query('DELETE FROM users WHERE id=$1', [id]);
  client.release();
  await pool.end();
}
