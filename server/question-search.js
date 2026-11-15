import { compareQuestions, questionSignature } from './question-duplicates.js';
import { contentQuestions, drillQuestions, examQuestions, learnQuestions } from './question-corpus.js';

export async function indexQuestions(client, questions) {
  for (let offset = 0; offset < questions.length; offset += 100) {
    const chunk = questions.slice(offset, offset + 100);
    const params = [];
    const values = chunk.map((question, index) => {
      const signature = questionSignature(question);
      params.push(question.kind, question.id, question.ownerId, question.level ?? null,
        question.status, question.prompt, question.context ?? '', question.answer ?? '',
        JSON.stringify(question.choices ?? []), signature.task, signature.exactHash);
      return `(${Array.from({ length: 11 }, (_, part) => `$${index * 11 + part + 1}`).join(',')})`;
    });
    if (!values.length) continue;
    await client.query(`INSERT INTO question_search_index(kind,question_id,owner_id,level,status,prompt,context,answer,choices,normalized_task,exact_hash)
      VALUES ${values.join(',')} ON CONFLICT(kind,question_id) DO UPDATE SET
      owner_id=EXCLUDED.owner_id,level=EXCLUDED.level,status=EXCLUDED.status,
      prompt=EXCLUDED.prompt,context=EXCLUDED.context,answer=EXCLUDED.answer,choices=EXCLUDED.choices,
      normalized_task=EXCLUDED.normalized_task,exact_hash=EXCLUDED.exact_hash,updated_at=NOW()`, params);
  }
}

export async function replaceOwnerQuestions(client, kind, ownerId, questions) {
  if (kind === 'lesson') {
    await client.query("DELETE FROM question_search_index WHERE kind='learn' AND owner_id=$1 AND NOT(question_id=ANY($2::text[]))",
      [ownerId, questions.map(question => question.id)]);
  }
  await indexQuestions(client, questions);
}

export async function rebuildQuestionIndex(client) {
  const started = (await client.query('SELECT clock_timestamp() AS at')).rows[0].at;
  let count = 0;
  const sources = [
    { key: 'id', sql: `SELECT i.id,i.cefr_level,i.status,r.prompt,r.context,r.response_json
      FROM content_items i JOIN content_revisions r ON r.item_id=i.id AND r.revision=i.current_revision
      WHERE i.id>$1 AND i.status<>'rejected' ORDER BY i.id LIMIT 200`, shape: contentQuestions },
    { key: 'topic_id', sql: 'SELECT topic_id,review_status,pack_json FROM curriculum_lessons WHERE topic_id>$1 ORDER BY topic_id LIMIT 200', shape: learnQuestions },
    { key: 'id', sql: 'SELECT id,cefr_section,prompt,context,answer,choices_json,review_status FROM exam_questions WHERE id>$1 ORDER BY id LIMIT 200', shape: examQuestions },
    { key: 'id', sql: 'SELECT id,cefr_section,prompt,answer,choices_json,review_status FROM exercise_items WHERE id>$1 ORDER BY id LIMIT 200', shape: drillQuestions },
  ];
  for (const source of sources) {
    let cursor = '';
    for (;;) {
      const rows = (await client.query(source.sql, [cursor])).rows;
      if (!rows.length) break;
      const questions = source.shape(rows);
      await indexQuestions(client, questions);
      count += questions.length;
      cursor = rows.at(-1)[source.key];
    }
  }
  await client.query('DELETE FROM question_search_index WHERE updated_at<$1', [started]);
  await client.query(`INSERT INTO question_index_state(id,completed_at,question_count) VALUES(1,NOW(),$1)
    ON CONFLICT(id) DO UPDATE SET completed_at=NOW(),question_count=EXCLUDED.question_count`, [count]);
  return count;
}

// A baseline scan runs once for existing rows. Subsequent reviews index just
// their pending targets, and final publication updates those indexed rows.
export async function ensureQuestionIndex(pool) {
  const client = await pool.connect();
  let locked = false;
  try {
    const complete = (await client.query('SELECT question_count FROM question_index_state WHERE id=1')).rows[0];
    if (complete) return { indexed: complete.question_count, rebuilt: false };
    await client.query('SELECT pg_advisory_lock(194, 2)');
    locked = true;
    const recheck = (await client.query('SELECT question_count FROM question_index_state WHERE id=1')).rows[0];
    if (recheck) return { indexed: recheck.question_count, rebuilt: false };
    const count = await rebuildQuestionIndex(client);
    return { indexed: count, rebuilt: true };
  } finally { if (locked) await client.query('SELECT pg_advisory_unlock(194, 2)'); client.release(); }
}

export async function searchQuestionDuplicates(client, questions, options = {}) {
  const matches = [];
  for (const question of questions) {
    const signature = questionSignature(question);
    if (!signature.prompt) continue;
    const { rows } = await client.query(`SELECT kind,question_id AS id,owner_id AS "ownerId",level,status,prompt,context,answer,choices,
      similarity(normalized_task,$2) AS lexical_similarity
      FROM question_search_index
      WHERE (exact_hash=$1 OR normalized_task % $2)
        AND NOT (kind=$3 AND question_id=$4)
        AND ($5::boolean=false OR status='published')
        AND ($6::boolean=false OR status<>'rejected')
      ORDER BY (exact_hash=$1) DESC, lexical_similarity DESC LIMIT 60`,
    [signature.exactHash, signature.task, question.kind, question.id, options.publishedOnly === true, options.excludeRejected === true]);
    for (const other of rows) {
      if (options.excludeRejected && other.status === 'rejected') continue;
      if (options.publishedOnly && other.status !== 'published') continue;
      const match = compareQuestions(question, other);
      if (match) matches.push({ question_id: question.id, other_kind: other.kind,
        other_id: other.id, other_owner_id: other.ownerId, other_prompt: other.prompt, other_answer: other.answer, ...(options.includeStatus ? { other_status: other.status } : {}), ...match });
    }
  }
  return matches;
}
