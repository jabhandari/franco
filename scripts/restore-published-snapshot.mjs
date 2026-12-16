// FRA-343: restore the published snapshot of topics whose approved pack was
// overwritten by a reseed before published_pack_json existed (A1, A2 and B1
// after the December 2026 seed), so learners see those lessons again while
// the new versions go through review.
//
// For every topic with no snapshot, it looks for the pack in the given git
// refs and restores it only if its exact content was published: the pack's
// hash must match a final-review publish (content_final_reviews) or an
// editorial publish (curriculum_editorial_reviews). Nothing unverified is
// written unless --allow-unverified=<version> is given: then a topic with no
// matching record gets the newest committed pack at that version (use it
// only for a version that was live, e.g. 3). Dry run by default; --apply writes.
//
//   node scripts/restore-published-snapshot.mjs            # report only
//   node scripts/restore-published-snapshot.mjs --apply    # write snapshots
//   node scripts/restore-published-snapshot.mjs --refs=abc123,def456
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import pg from 'pg';

const FILES = ['A1a', 'A1b', 'A2', 'B1', 'B2', 'C1', 'C2'].map(level => `content/curriculum/${level}.lessons.json`);
// By default every commit that touched a lesson file, newest first: the pack
// that was approved is in one of them. Override with --refs.
const historyRefs = () => execFileSync('git', ['log', '--format=%H', '--', ...FILES], { encoding: 'utf8' }).split('\n').filter(Boolean);

const apply = process.argv.includes('--apply');
const refsArg = process.argv.find(arg => arg.startsWith('--refs='));
const unverifiedArg = process.argv.find(arg => arg.startsWith('--allow-unverified='));
const unverifiedVersion = unverifiedArg ? Number(unverifiedArg.slice('--allow-unverified='.length)) : null;
if (unverifiedArg && !(Number.isInteger(unverifiedVersion) && unverifiedVersion > 0)) throw new Error('--allow-unverified needs a version number, e.g. --allow-unverified=3');
const refs = refsArg ? refsArg.slice('--refs='.length).split(',').filter(Boolean) : historyRefs();
if (!process.env.DATABASE_URL && existsSync('.env')) process.loadEnvFile('.env');
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set (add it to .env or the environment).');

/** Every pack found in the refs, by topic: [{ ref, version, pack }]. */
function candidatePacks() {
  const byTopic = new Map();
  for (const ref of refs) for (const file of FILES) {
    let text;
    try { text = execFileSync('git', ['show', `${ref}:${file}`], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] }); }
    catch { continue; }
    for (const pack of JSON.parse(text)) {
      if (!byTopic.has(pack.topic_id)) byTopic.set(pack.topic_id, []);
      byTopic.get(pack.topic_id).push({ ref, version: pack.version, pack });
    }
  }
  return byTopic;
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await client.connect();
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
try {
  const missing = (await client.query(`SELECT topic_id,version,review_status FROM curriculum_lessons
    WHERE published_pack_json IS NULL ORDER BY topic_id`)).rows;
  const finals = (await client.query(`SELECT target_id,version FROM content_final_reviews WHERE target_kind='lesson'`)).rows;
  const editorial = (await client.query(`SELECT topic_id,version,pack_hash FROM curriculum_editorial_reviews WHERE state='published'`)).rows;
  const published = new Set([
    ...finals.map(row => `${row.target_id}:${row.version}`),
    ...editorial.map(row => `${row.topic_id}:${row.version}:${row.pack_hash}`),
  ]);
  const candidates = candidatePacks();
  const report = { restored: [], unverified: [], not_found: [] };
  for (const row of missing) {
    const options = candidates.get(row.topic_id) ?? [];
    if (!options.length) { report.not_found.push(row.topic_id); continue; }
    let match = null;
    const seen = new Set();
    for (const option of options) {
      const key = JSON.stringify(option.pack);
      if (seen.has(key)) continue;
      seen.add(key);
      // Round-trip through jsonb so key order matches what the review hashed.
      const { pack } = (await client.query('SELECT $1::jsonb AS pack', [JSON.stringify(option.pack)])).rows[0];
      if (published.has(`${row.topic_id}:${option.version}:${hash(pack)}`)) { match = { ...option, pack }; break; }
    }
    if (!match && unverifiedVersion) {
      const newest = options.find(option => option.version === unverifiedVersion);
      if (newest) {
        const { pack } = (await client.query('SELECT $1::jsonb AS pack', [JSON.stringify(newest.pack)])).rows[0];
        match = { ...newest, pack, unverified: true };
      }
    }
    if (!match) { report.unverified.push(`${row.topic_id} (${seen.size} distinct packs in ${refs.length} commits)`); continue; }
    report.restored.push(`${row.topic_id} v${match.version} from ${match.ref.slice(0, 7)}${match.unverified ? ' (no publish record: --allow-unverified)' : ''}`);
    if (apply) await client.query(`UPDATE curriculum_lessons SET published_pack_json=$2,published_version=$3
      WHERE topic_id=$1 AND published_pack_json IS NULL`, [row.topic_id, JSON.stringify(match.pack), match.version]);
  }
  console.log(`${apply ? 'Restored' : 'Would restore'} ${report.restored.length} topic(s):`);
  for (const line of report.restored) console.log(`  ${line}`);
  if (report.unverified.length) {
    console.log(`Not restored, no matching publish record (${report.unverified.length}):`);
    for (const line of report.unverified) console.log(`  ${line}`);
  }
  if (report.not_found.length) console.log(`No pack in the refs: ${report.not_found.join(', ')}`);
  if (!apply && report.restored.length) console.log('Dry run. Re-run with --apply to write the snapshots.');
} finally {
  await client.end();
}
