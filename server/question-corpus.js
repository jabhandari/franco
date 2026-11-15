function answerText(question) {
  const candidate = question.answer ?? question.expected ?? question.accepted_answers ?? question.tokens;
  const keys = Array.isArray(question.correct_answers) ? question.correct_answers
    : Array.isArray(candidate) ? candidate : [candidate];
  const choices = Array.isArray(question.choices) ? question.choices : [];
  return keys.filter(value => value != null).map(value => {
    const choice = choices.find(entry => String(entry.id ?? entry.key) === String(value));
    return choice ? choice.text : value;
  }).join(' | ');
}

export function learnQuestions(rows) {
  const questions = [];
  for (const row of rows) {
    const pack = row.pack_json ?? {};
    const parts = [['overview', pack], ...Object.entries(pack.subtopic_lessons ?? {})];
    for (const [partId, part] of parts) {
      for (const section of ['recognition', 'guided_production', 'mastery']) {
        for (const [index, question] of (part?.[section] ?? []).entries()) {
          questions.push({ kind: 'learn', id: `${row.topic_id}:${partId}:${section}:${question.id ?? index}`,
            ownerId: row.topic_id, level: pack.level, prompt: question.prompt,
            context: question.context ?? '', answer: answerText(question),
            choices: question.choices ?? [], status: row.review_status ?? row.status });
        }
      }
    }
  }
  return questions;
}

export function contentQuestions(rows) {
  return rows.map(row => {
    const response = row.response_json ?? {};
    return { kind: 'content', id: row.id, ownerId: row.id, level: row.cefr_level,
      prompt: row.prompt, context: row.context ?? '', answer: answerText(response),
      choices: response.choices ?? [], status: row.status };
  });
}

export function examQuestions(rows) {
  return rows.map(row => ({ kind: 'exam', id: row.id, ownerId: row.id, level: row.cefr_section,
    prompt: row.prompt, context: row.context ?? '', answer: answerText({ answer: row.answer, choices: row.choices_json }),
    choices: row.choices_json ?? [], status: row.review_status ?? row.status ?? 'published' }));
}

export function drillQuestions(rows) {
  return rows.map(row => ({ kind: 'drill', id: row.id, ownerId: row.id, level: row.cefr_section,
    prompt: row.prompt, context: '', answer: String(row.answer ?? ''),
    choices: row.choices_json ?? [], status: row.review_status ?? row.status ?? 'published' }));
}

export async function loadQuestionCorpus(client) {
  const content = await client.query(`SELECT i.id,i.cefr_level,i.status,r.prompt,r.context,r.response_json
      FROM content_items i JOIN content_revisions r ON r.item_id=i.id AND r.revision=i.current_revision
      WHERE i.status <> 'rejected'`);
  const learn = await client.query('SELECT topic_id,review_status,pack_json FROM curriculum_lessons');
  const exam = await client.query('SELECT id,cefr_section,prompt,context,answer,choices_json,review_status FROM exam_questions');
  const drills = await client.query('SELECT id,cefr_section,prompt,answer,choices_json,review_status FROM exercise_items');
  return [
    ...contentQuestions(content.rows), ...learnQuestions(learn.rows),
    ...examQuestions(exam.rows), ...drillQuestions(drills.rows),
  ];
}
