// Read-only audit of every stored Practice and Learn question. Writes candidate
// pairs outside the repository so content and answer keys are not committed.
import { writeFile } from 'node:fs/promises';
import pg from 'pg';
import { loadQuestionCorpus } from '../server/question-corpus.js';
import { auditQuestionDuplicates } from '../server/question-duplicates.js';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const output = process.argv[2] ?? '/tmp/franco-question-duplicates.json';
const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
try {
  await client.connect();
  await client.query('BEGIN READ ONLY');
  const questions = await loadQuestionCorpus(client);
  await client.query('COMMIT');
  const matches = auditQuestionDuplicates(questions).map(({ left, right, kind, similarity }) => ({
    kind, similarity,
    left: { kind: left.kind, id: left.id, level: left.level, prompt: left.prompt, answer: left.answer },
    right: { kind: right.kind, id: right.id, level: right.level, prompt: right.prompt, answer: right.answer },
  }));
  await writeFile(output, JSON.stringify({ question_count: questions.length, match_count: matches.length, matches }, null, 2));
  console.log(`Audited ${questions.length} questions; ${matches.length} candidate pairs. Report: ${output}`);
} finally {
  await client.end();
}
