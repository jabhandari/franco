import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { attachContentTags, DIALECT_VARIANTS, dialectPredicate, learnerVariant, variantExposure } from '../server/dialects.js';

const db = new DatabaseSync(':memory:');
db.exec(`PRAGMA foreign_keys=ON;
CREATE TABLE content_items(id TEXT PRIMARY KEY, status TEXT, cefr_level TEXT);
CREATE TABLE tags(id TEXT PRIMARY KEY, slug TEXT UNIQUE, label TEXT);
CREATE TABLE content_tags(item_id TEXT REFERENCES content_items(id),tag_id TEXT REFERENCES tags(id),PRIMARY KEY(item_id,tag_id));
CREATE TABLE learner_profiles(user_id TEXT PRIMARY KEY,dialect_variant TEXT);
CREATE TABLE learning_attempts(id TEXT PRIMARY KEY,user_id TEXT,item_id TEXT);
INSERT INTO tags VALUES('seed-shared','shared','Shared'),('seed-france','france','France'),('seed-quebec','quebec','Québec');
INSERT INTO learner_profiles VALUES('learner','quebec');`);
const query = async (sql, params = []) => {
  // PostgreSQL integer cast is irrelevant to SQLite's integer COUNT.
  const stmt = db.prepare(sql.replaceAll('::int', ''));
  if (/^SELECT/i.test(sql.trim())) return stmt.all(...params);
  stmt.run(...params); return [];
};
for (const [id,tags] of [['shared',['shared']],['france',['france']],['quebec',['Québec']],['dual',['france','quebec']],['shared-region',['shared','quebec']],['new-legacy',[]],['other',['grammar']]]) {
  await query('INSERT INTO content_items VALUES(?,?,?)',[id,'published','A1']);
  await attachContentTags(query,id,tags);
}
assert.deepEqual((await query("SELECT t.slug FROM tags t JOIN content_tags ct ON ct.tag_id=t.id WHERE ct.item_id=?", ['quebec'])).map(row=>row.slug), ['quebec']);
await query('INSERT INTO content_items VALUES(?,?,?)',['old-untagged','published','A1']);
await query('INSERT INTO content_items VALUES(?,?,?)',['pending','pending_review','A1']);
await attachContentTags(query,'pending',['quebec']);
await attachContentTags(query,'france',['france']); // seeded slug + retry are safe
for (const [variant, excluded] of [['france','quebec'],['quebec','france'],['both',null]]) {
  const rows = await query(`SELECT i.id FROM content_items i WHERE i.status='published' AND ${dialectPredicate(variant)} ORDER BY i.id`);
  assert.equal(rows.length,excluded ? 7 : 8);
  for (const id of ['shared','new-legacy','old-untagged','other','dual','shared-region']) assert(rows.some(row=>row.id===id),`${variant} lost ${id}`);
  if (excluded) assert(!rows.some(row=>row.id===excluded));
  const count = await query(`SELECT COUNT(*) AS total FROM content_items i WHERE i.status='published' AND ${dialectPredicate(variant)}`);
  assert.equal(count[0].total,rows.length);
  const page = await query(`SELECT i.id FROM content_items i WHERE i.status='published' AND ${dialectPredicate(variant)} ORDER BY i.id LIMIT 2 OFFSET 2`);
  assert.deepEqual(page.map(r=>r.id),rows.slice(2,4).map(r=>r.id));
}
assert.equal(await learnerVariant(query,'learner'),'quebec');
await query('UPDATE learner_profiles SET dialect_variant=? WHERE user_id=?',['france','learner']);
assert.equal(await learnerVariant(query,'learner'),'france');
assert.equal(await learnerVariant(query,'missing'),'both');
assert.equal(await learnerVariant(query,null),'both');
// A label that normalizes to a dialect slug must count as that dialect tag:
// 'france-' is stored as 'france' and must not also pick up 'shared', or a
// France-only item would leak to Quebec learners through the shared tag.
await query('INSERT INTO content_items VALUES(?,?,?)',['france-dash','published','A1']);
await attachContentTags(query,'france-dash',['france-']);
const dashTags = await query(`SELECT t.slug FROM content_tags ct JOIN tags t ON t.id=ct.tag_id WHERE ct.item_id=? ORDER BY t.slug`,['france-dash']);
assert.deepEqual(dashTags.map(row=>row.slug),['france']);
const quebecView = await query(`SELECT i.id FROM content_items i WHERE i.status='published' AND ${dialectPredicate('quebec')}`);
assert(!quebecView.some(row=>row.id==='france-dash'));
assert(!DIALECT_VARIANTS.has('invalid'));
await query('INSERT INTO learning_attempts VALUES(?,?,?)',['one','learner','dual']);
await query('INSERT INTO learning_attempts VALUES(?,?,?)',['two','learner','shared']);
await query('INSERT INTO learning_attempts VALUES(?,?,?)',['private','other','quebec']);
const exposure = await variantExposure(query,'learner');
assert.deepEqual(Object.fromEntries(exposure.map(r=>[r.variant,r.attempts])),{france:1,quebec:1,shared:1});
db.close();
console.log('Dialect tags, legacy fallback, filtering, pagination, saved preference and exposure checks passed');
