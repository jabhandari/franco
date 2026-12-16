import { examTagErrors } from '../shared/exam-tags.js';
import { typedAnswerKey } from '../shared/typed-answer.js';

export function validateCurriculumTopic(topic) {
  const errors = [];
  const need = (condition, message) => { if (!condition) errors.push(message); };
  need(/^(A1|A2|B1|B2|C1|C2)-(0[1-9]|1[0-5])$/.test(topic?.topic_id), 'Invalid topic_id');
  need(topic?.level === topic?.topic_id?.slice(0, 2), 'Level must match topic_id');
  need(typeof topic?.topic_title === 'string' && topic.topic_title.trim(), 'Missing topic_title');
  need(Number.isInteger(topic?.order_index) && topic.order_index >= 0, 'Invalid order_index');
  need(Array.isArray(topic?.subtopics) && topic.subtopics.length > 0 && topic.subtopics.every(s => typeof s.subtopic_id === 'string' && typeof s.title === 'string' && s.title.trim()), 'Missing subtopics');
  need(Array.isArray(topic?.prerequisite_concept_ids) && topic.prerequisite_concept_ids.every(id => typeof id === 'string' && id !== topic.topic_id), 'Invalid prerequisites');
  return { valid: !errors.length, errors };
}
// FRA-248: one topic's exam tags as content/curriculum/exam-tags.json
// carries them: the tags (from the fixed vocabulary, shared/exam-tags.js; empty
// when no task applies), why they apply, and a version that bumps on change.
export const EXAM_TAG_RATIONALE_MAX = 400;
export function validateExamTagEntry(entry) {
  const errors = [];
  const need = (condition, message) => { if (!condition) errors.push(message); };
  need(/^(A1|A2|B1|B2|C1|C2)-(0[1-9]|1[0-5])$/.test(entry?.topic_id), 'Invalid topic_id');
  need(Number.isInteger(entry?.version) && entry.version >= 1, 'version must be a whole number from 1');
  errors.push(...examTagErrors(entry?.exam_tags));
  need(typeof entry?.rationale === 'string' && entry.rationale.trim().length > 0 && entry.rationale.length <= EXAM_TAG_RATIONALE_MAX, `rationale must be 1-${EXAM_TAG_RATIONALE_MAX} characters`);
  return { valid: !errors.length, errors };
}
// The whole file: every curriculum topic exactly once, each entry valid.
export function validateExamTagFile(entries, topics) {
  if (!Array.isArray(entries)) return { valid: false, errors: ['The exam tag file must be a list.'] };
  const errors = entries.flatMap(entry => validateExamTagEntry(entry).errors.map(error => `${entry?.topic_id ?? '?'}: ${error}`));
  const ids = entries.map(entry => entry?.topic_id);
  for (const topic of topics) if (!ids.includes(topic.topic_id)) errors.push(`${topic.topic_id}: no exam tag entry`);
  for (const id of new Set(ids.filter((value, index) => ids.indexOf(value) !== index))) errors.push(`${id}: more than one entry`);
  for (const id of ids) if (!topics.some(topic => topic.topic_id === id)) errors.push(`${id}: not a curriculum topic`);
  return { valid: !errors.length, errors };
}
// FRA-249: the lesson fields behind tap-to-gloss reading, word-bank builds
// and "Watch out". Each check returns error strings; lessonErrors
// (server/curriculum-editorial.js) runs them on every pack and lesson.
const plain = value => typeof value === 'string' && value.trim().length > 0;
const MARKUP = /[<>*_`#[\]]/;
const WORD_CHAR = String.raw`[\p{L}\p{M}\p{N}]`;
const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const WORD_BANK_MARKER = 'Word bank:';
// A gloss matches as the lesson player finds it (passageSegments in
// src/presenters/curriculum.presenter.ts): whole words, any case, either
// apostrophe, any run of spaces.
export function glossFound(passage, text) {
  const pattern = escapeRegExp(text.trim().normalize('NFC')).replace(/['’]/g, "['’]").replace(/\s+/g, '\\s+');
  return new RegExp(`(?<!${WORD_CHAR})${pattern}(?!${WORD_CHAR})`, 'iu').test(passage.normalize('NFC'));
}
export const passageSentences = passage => passage.trim().split(/(?<=[.!?…])\s+/u).filter(sentence => /\p{L}/u.test(sentence));
export function readingErrors(reading) {
  const errors = [];
  if (reading?.passage === undefined && reading?.glosses === undefined) return errors;
  if (!plain(reading.passage)) return ['reading.passage is required with glosses'];
  const sentences = passageSentences(reading.passage).length;
  if (sentences < 2 || sentences > 4) errors.push(`reading.passage needs 2–4 sentences (has ${sentences})`);
  if (!Array.isArray(reading.glosses) || !reading.glosses.length) return [...errors, 'reading.glosses needs at least one gloss'];
  const seen = new Set();
  for (const gloss of reading.glosses) {
    if (!['text', 'lemma', 'gloss'].every(key => plain(gloss?.[key]))) { errors.push('Glosses need text, lemma and gloss'); continue; }
    if (!glossFound(reading.passage, gloss.text)) errors.push(`Gloss "${gloss.text}" is not in the passage`);
    const key = gloss.text.trim().toLocaleLowerCase('fr');
    if (seen.has(key)) errors.push(`Gloss "${gloss.text}" is repeated`);
    seen.add(key);
  }
  return errors;
}
// The bank tokens that spell one answer (as the grader compares them), in
// order, or null. Small banks: a depth-first search over unused tokens.
export function wordBankBuild(tokens, answer) {
  const target = typedAnswerKey(answer);
  const keys = tokens.map(token => typedAnswerKey(token));
  const used = new Array(keys.length).fill(false);
  const path = [];
  const search = at => {
    if (at === target.length) return true;
    for (const [index, key] of keys.entries()) {
      if (used[index] || !key || !target.startsWith(key, at)) continue;
      used[index] = true; path.push(index);
      if (search(at + key.length)) return true;
      used[index] = false; path.pop();
    }
    return false;
  };
  return target && search(0) ? path : null;
}
export function wordBankErrors(question) {
  if (question?.word_bank === undefined) return [];
  const bank = question.word_bank;
  if (!Array.isArray(bank) || !bank.length || !bank.every(token => plain(token) && typedAnswerKey(token))) return ['word_bank needs words (each with a letter or digit)'];
  const errors = [];
  if (question.prompt?.includes(WORD_BANK_MARKER)) errors.push('The prompt still carries an in-prompt word bank');
  const build = (question.correct_answers ?? []).map(answer => wordBankBuild(bank, answer)).find(Boolean);
  if (!build) errors.push('word_bank cannot build the correct answer');
  else if (build.length === bank.length) errors.push('word_bank needs at least one distractor');
  return errors;
}
export function commonMistakeErrors(mistakes) {
  if (mistakes === undefined) return [];
  if (!Array.isArray(mistakes) || mistakes.length < 2 || mistakes.length > 4) return ['common_mistakes needs 2–4 mistakes'];
  const errors = [];
  for (const [index, mistake] of mistakes.entries()) {
    for (const key of ['wrong', 'right', 'why']) {
      if (!plain(mistake?.[key])) errors.push(`common_mistakes[${index}] is missing ${key}`);
      else if (MARKUP.test(mistake[key])) errors.push(`common_mistakes[${index}].${key} must be plain text`);
    }
    if (plain(mistake?.wrong) && plain(mistake?.right) && typedAnswerKey(mistake.wrong) === typedAnswerKey(mistake.right)) errors.push(`common_mistakes[${index}]: wrong and right are the same`);
  }
  return errors;
}
// FRA-248: only exam tags a reviewer published reach learners, as
// metadata.exam_tags, whether or not the topic's lesson is published yet.
export async function curriculumConcepts(query, concepts) {
  const curriculum = concepts.filter(c => /^(A1|A2|B1|B2|C1|C2)-\d{2}$/.test(c.slug));
  if (!curriculum.length) return concepts;
  const lessons = await query('SELECT topic_id,review_status,published_pack_json FROM curriculum_lessons');
  const byTopic = new Map(lessons.map(l => [l.topic_id, l]));
  const tagRows = await query('SELECT topic_id,published_exam_tags FROM curriculum_exam_tags WHERE published_exam_tags IS NOT NULL');
  const tagsByTopic = new Map(tagRows.filter(row => Array.isArray(row.published_exam_tags)).map(row => [row.topic_id, row.published_exam_tags]));
  return curriculum.map(c => {
    const lesson = byTopic.get(c.slug);
    // Learners see the last published snapshot, which stays live while a
    // newer version of the topic is in review (a reseed resets review_status).
    const published = Boolean(lesson?.published_pack_json);
    const examTags = tagsByTopic.has(c.slug) ? { exam_tags: tagsByTopic.get(c.slug) } : {};
    if (!published) return { ...c, metadata_json: { ...c.metadata_json, ...examTags, review_status: lesson?.review_status || 'draft', stub: true } };
    // Keep the large subtopic collection only inside `lesson`, not duplicated
    // at the metadata root. Parent publication covers the validated children.
    const { subtopic_lessons, ...overview } = lesson.published_pack_json;
    const questions = [...overview.recognition, ...overview.guided_production, ...overview.mastery];
    const publishedPack = {
      ...overview,
      ...(subtopic_lessons ? { subtopic_lessons: Object.fromEntries(Object.entries(subtopic_lessons).map(([id, pack]) => [id, { ...pack, review_status: 'published' }])) } : {}),
      review_status: 'published',
    };
    return { ...c, metadata_json: {
      ...c.metadata_json, ...overview, ...examTags, review_status: 'published', stub: false,
      question_items: questions, correct_answers: questions.map(question => question.correct_answers),
      lesson: publishedPack,
    } };
  });
}
