import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import pg from 'pg';
import { rebuildQuestionIndex } from '../server/question-search.js';
import { unanswerableItems } from '../server/item-integrity.js';

const { Pool } = pg;
const datasetPath = resolve(process.argv[2] || 'normalized-content.json');
const dataset = JSON.parse(await readFile(datasetPath, 'utf8'));
const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl || databaseUrl.includes('[YOUR-PASSWORD]')) {
  throw new Error('Set DATABASE_URL to the Supabase PostgreSQL connection string before importing.');
}

// Parent tables must be loaded before rows that reference them.
const tables = [
  'content_sources',
  'example_sentences',
  'content_items',
  'content_revisions',
  'media_assets',
  'learning_topics',
];
// FRA-321: leave out items a learner couldn't answer, with their revisions
// and media, instead of importing them for review.
const skipped = unanswerableItems(dataset.content_items || [], dataset.content_revisions || [], dataset.media_assets || []);
if (skipped.size) {
  dataset.content_items = dataset.content_items.filter((row) => !skipped.has(row.id));
  for (const table of ['content_revisions', 'media_assets']) {
    if (Array.isArray(dataset[table])) dataset[table] = dataset[table].filter((row) => !skipped.has(row.item_id));
  }
  console.log(`Skipped ${skipped.size} item(s) a learner couldn't answer:`);
  for (const [id, reason] of [...skipped].slice(0, 10)) console.log(`  ${id}: ${reason}`);
}

const pool = new Pool({
  connectionString: databaseUrl,
  ssl: { rejectUnauthorized: false },
  max: 2,
});

async function insertRows(client, table, rows) {
  if (!Array.isArray(rows)) throw new Error(`Expected ${table} to be an array.`);
  if (!rows.length) return 0;

  const cleaned = table === 'content_items'
      ? rows.map(row => ({ ...row, status: 'pending_review' }))
      : rows;

  const columns = Object.keys(cleaned[0]);
  let inserted = 0;
  for (let offset = 0; offset < cleaned.length; offset += 500) {
    const chunk = cleaned.slice(offset, offset + 500);
    const values = [];
    const records = chunk.map((row) => {
      const placeholders = columns.map((column) => {
        values.push(row[column] ?? null);
        return `$${values.length}`;
      });
      return `(${placeholders.join(', ')})`;
    });
    const sql = `INSERT INTO public.${table} (${columns.join(', ')}) VALUES ${records.join(', ')} ON CONFLICT DO NOTHING`;
    const result = await client.query(sql, values);
    inserted += result.rowCount;
  }

  return inserted;
}

try {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const totals = {};
    for (const table of tables) {
      totals[table] = await insertRows(client, table, dataset[table] || []);
    }
    await rebuildQuestionIndex(client);
    await client.query('COMMIT');
    for (const [table, count] of Object.entries(totals)) {
      console.log(`${table}: inserted ${count} rows`);
    }
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
} finally {
  await pool.end();
}
