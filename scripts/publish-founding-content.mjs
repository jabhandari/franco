// Read-only audit of founding content that remains pending review.
//
// Usage (reads DATABASE_URL from .env via the npm script):
//   npm run publish:founding           # dry run
// Direct publication was retired when the staged review pipeline was added.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import pg from 'pg';

const { Pool } = pg;
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || databaseUrl.includes('[YOUR-PASSWORD]')) {
  throw new Error('Set DATABASE_URL (reads .env via npm script) before publishing.');
}
const apply = process.argv.includes('--yes');
if (apply) throw new Error('Direct founding-content publication is retired. Use /review for AI and final human approval.');

const dataset = JSON.parse(await readFile(resolve('normalized-content.json'), 'utf8'));
const foundingIds = [...new Set((dataset.content_items || []).map((i) => i.id))];
if (!foundingIds.length) throw new Error('No content_items found in normalized-content.json.');

const pool = new Pool({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false }, max: 1 });

try {
  const client = await pool.connect();
  try {
    const { rows } = await client.query(
      `SELECT id, status FROM public.content_items WHERE id = ANY($1)`,
      [foundingIds],
    );
    const byId = new Map(rows.map((r) => [r.id, r.status]));
    const missing = foundingIds.filter((id) => !byId.has(id));
    const pending = foundingIds.filter((id) => byId.get(id) === 'pending_review');
    const already = foundingIds.filter((id) => byId.get(id) === 'published');
    const other = foundingIds.filter((id) => byId.has(id) && !['pending_review', 'published'].includes(byId.get(id)));

    const unrelated = (await client.query(
      `SELECT COUNT(*)::int AS n FROM public.content_items
       WHERE status='pending_review' AND NOT (id = ANY($1))`,
      [foundingIds],
    )).rows[0].n;

    console.log(`Founding items in dataset: ${foundingIds.length}`);
    console.log(`  in DB, still pending_review: ${pending.length}`);
    console.log(`  in DB, already published:    ${already.length}`);
    if (other.length) console.log(`  in DB, other status:         ${other.length} (${other.slice(0, 5).join(', ')}…)`);
    if (missing.length) console.log(`  missing from DB:             ${missing.length} (${missing.slice(0, 5).join(', ')}…)`);
    console.log(`Unrelated pending_review rows (left untouched): ${unrelated}`);

    if (!pending.length) {
      console.log('\nNothing to publish.');
    } else console.log(`\n${pending.length} founding items remain pending. Review them in /review.`);
  } finally {
    client.release();
  }
} finally {
  await pool.end();
}
