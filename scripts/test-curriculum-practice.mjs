// FRA-326: authored practice replaces a lesson's generated practice.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { applyPractice, applyTopicQuiz, practiceErrors, topicQuizErrors } from './curriculum-practice.mjs';
import { enrichLesson, enrichPack } from './curriculum-enrichment.mjs';
import { lessonErrors, } from '../server/curriculum-editorial.js';
import { wordBankBuild } from '../server/curriculum-contract.js';

const entry = {
  examples: [{ french: 'Je monte dans le bus.', english: 'I get on the bus.' }],
  quick_check: [
    { prompt: 'Which one is right? I go into the office.', choices: ["J'entre le bureau.", "J'entre dans le bureau."], answer: 1, why: 'Entrer takes dans before a place.' },
    { prompt: 'Pick the verb that takes no preposition.', choices: ['traverser', 'entrer', 'monter'], answer: 0, why: 'Traverser takes a direct object: traverser le pont.' },
  ],
  your_turn: [{ prompt: 'Write in French: I leave Montréal.', answers: ['Je quitte Montréal.', 'Je pars de Montréal.'], why: 'Quitter takes a direct object; partir takes de.' }],
  master_it: [{ prompt: 'We go through Kingston.', answer: 'Nous passons par Kingston.', distractors: ['dans', 'de'] }],
  reading: { passage: 'Je quitte le bureau à 17 h. Je monte dans le bus.', english: 'I leave the office at 5 p.m. I get on the bus.', glosses: [{ text: 'quitte', lemma: 'quitter', gloss: 'leave' }] },
  task: { prompt: 'Describe your commute in three sentences.', rubric: ['Use two movement verbs with the right preposition.'], model: 'Je quitte la maison à 8 h, je monte dans le métro et je descends à Berri.', model_translation: 'I leave home at 8, I get on the subway and I get off at Berri.' },
};
assert.deepEqual(practiceErrors(entry, 'X'), [], 'A complete entry is valid');
const errorFor = (patch, needle) => {
  const errors = practiceErrors({ ...entry, ...patch }, 'X');
  assert.ok(errors.some(error => error.includes(needle)), `Expected "${needle}" in ${JSON.stringify(errors)}`);
};
errorFor({ quick_check: [entry.quick_check[0]] }, 'quick_check: needs 2–5');
errorFor({ quick_check: [entry.quick_check[0], { ...entry.quick_check[1], answer: 3 }] }, 'answer must be the index');
errorFor({ quick_check: [entry.quick_check[0], { ...entry.quick_check[1], choices: ['a', 'a'] }] }, 'different choices');
errorFor({ quick_check: [entry.quick_check[0], { ...entry.quick_check[1], why: '' }] }, 'missing why');
errorFor({ your_turn: [{ prompt: 'x', answers: [], why: 'y' }] }, 'accepted answers');
errorFor({ master_it: [{ prompt: 'x', answer: 'y', distractors: [] }] }, 'distractors');
errorFor({ reading: { passage: 'x' } }, 'reading');
errorFor({ task: { prompt: 'x', rubric: [], model: 'y', model_translation: 'z' } }, 'task');
errorFor({ hints: [] }, 'unknown field "hints"');

// Applied to a real generated lesson, the result still passes the lesson contract.
const packs = JSON.parse(await readFile(new URL('../content/curriculum/A2.lessons.json', import.meta.url), 'utf8'));
const generated = packs.find(pack => pack.topic_id === 'A2-03').subtopic_lessons['A2-03-1'];
const lesson = applyPractice(generated, entry, generated.example_items[0].provenance);
assert.deepEqual(lessonErrors(lesson, true), [], 'An applied lesson passes the contract');
assert.equal(lesson.recognition.length, 2);
assert.deepEqual(lesson.recognition[0].correct_answers, ['1'], 'The answer key is the authored choice');
assert.equal(lesson.recognition[0].choices[1].text, "J'entre dans le bureau.");
assert.equal(lesson.recognition[0].feedback.remediation, 'Entrer takes dans before a place.', 'The explanation reaches feedback');
assert.deepEqual(lesson.guided_production[0].correct_answers, entry.your_turn[0].answers, 'Every accepted answer is kept');
assert.ok(wordBankBuild(lesson.mastery[0].word_bank, lesson.mastery[0].correct_answers[0]), 'The word bank builds the answer');
assert.ok(lesson.mastery[0].word_bank.includes('dans') && lesson.mastery[0].word_bank.includes('de'), 'Distractors are in the bank');
assert.equal(lesson.reading.passage, entry.reading.passage);
assert.equal(lesson.realistic_use.model, entry.task.model);
assert.throws(() => applyPractice(generated, { ...entry, quick_check: [] }, null), /Invalid practice/);

// A topic quiz replaces the topic pack's own questions and still passes.
const quiz = {
  quick_check: Array.from({ length: 4 }, (_, i) => ({ prompt: `Question ${i + 1}: which one is right?`, choices: ['Je monte dans le bus.', 'Je monte le bus.'], answer: 0, why: 'Monter takes dans before a vehicle.' })),
  your_turn: [{ prompt: 'Write in French: I cross the bridge.', answers: ['Je traverse le pont.'], why: 'Traverser takes a direct object.' }, { prompt: 'Write in French: I leave the office.', answers: ['Je quitte le bureau.'], why: 'Quitter takes a direct object.' }, { prompt: 'Write in French: I go into the bank.', answers: ['J\'entre dans la banque.'], why: 'Entrer takes dans.' }],
  master_it: [{ prompt: 'I get off the train.', answer: 'Je descends du train.', distractors: ['de', 'le'] }],
};
assert.deepEqual(topicQuizErrors(quiz, 'A2-10'), [], 'A complete quiz is valid');
assert.ok(topicQuizErrors({ ...quiz, quick_check: quiz.quick_check.slice(0, 3) }, 'A2-10').some(error => error.includes('quick_check: needs 4–5')));
assert.ok(topicQuizErrors({ ...quiz, extra: [] }, 'A2-10').some(error => error.includes('unknown field "extra"')));
const topicPack = packs.find(pack => pack.topic_id === 'A2-03');
const quizzed = applyTopicQuiz(topicPack, quiz, generated.example_items[0].provenance);
assert.deepEqual(lessonErrors(quizzed), [], 'A quizzed topic pack passes the contract');
assert.equal(quizzed.recognition.length, 4);
assert.equal(quizzed.recognition[0].id, 'A2-03-quiz-qc1');
assert.equal(quizzed.guided_production[1].correct_answers[0], 'Je quitte le bureau.');
assert.ok(wordBankBuild(quizzed.mastery[0].word_bank, quizzed.mastery[0].correct_answers[0]), 'The quiz word bank builds the answer');
assert.throws(() => applyTopicQuiz(topicPack, { ...quiz, your_turn: [] }, null), /Invalid topic quiz/);

// Regression (review on #256): on an enriched level (B1 has an enrichment
// file), the builder enriches first and applies authored practice after.
// The other order rebuilt the mastery bank from the generated answer's
// tokens, discarded the authored reading, and threw on the topic quiz
// (no enrichment distractors for the authored question IDs).
const generatedLesson = {
  subtopic_id: 'B1-01-1', feedback: { rule: 'Generated rule.' },
  reading: { french: 'Je pars.', english: 'I leave.', prompt: 'Read.', provenance: null },
  mastery: [{ id: 'B1-01-1-build', prompt: 'Build the French sentence: I leave. Word bank: pars / Je', correct_answers: ['Je pars'] }],
};
const enrichedLesson = enrichLesson(generatedLesson, { passage: 'Enrichment passage.', english: 'Enrichment.', glosses: [], distractors: ['tu'] }, ['Je', 'pars'], 9);
const authoredLesson = applyPractice(enrichedLesson, entry, null);
assert.equal(authoredLesson.reading.passage, entry.reading.passage, 'The authored reading survives enrichment');
assert.ok(wordBankBuild(authoredLesson.mastery[0].word_bank, authoredLesson.mastery[0].correct_answers[0]), 'The authored word bank builds the authored answer');
assert.ok(!authoredLesson.mastery[0].word_bank.includes('pars'), 'No generated-answer tokens leak into the authored bank');
assert.equal(authoredLesson.version, 9, 'The enrichment version survives authored practice');
const enrichedPack = enrichPack(
  { topic_id: 'B1-01', feedback: { rule: 'Generated rule.' }, reading: { french: 'Je pars.', english: 'I leave.' }, mastery: [{ id: 'B1-01-build', prompt: 'Build. Word bank: pars / Je', correct_answers: ['Je pars'] }], common_mistakes: [] },
  { mastery_distractors: { 'B1-01-build': ['tu'] }, reading_glosses: [], common_mistakes: [{ wrong: 'enrichment', right: 'enrichment', why: 'enrichment' }] },
  9,
);
const authoredPack = applyTopicQuiz(enrichedPack, quiz, null);
assert.equal(authoredPack.mastery[0].id, 'B1-01-quiz-mi1', 'The authored topic quiz survives enrichment');
assert.ok(wordBankBuild(authoredPack.mastery[0].word_bank, authoredPack.mastery[0].correct_answers[0]), 'The quiz word bank builds the quiz answer');

// Every authored practice file is complete and every built lesson passes.
const directory = new URL('../content/curriculum/', import.meta.url);
const files = (await readdir(new URL('practice/', directory)).catch(() => [])).filter(name => name.endsWith('.json'));
let checked = 0;
const built = new Map();
for (const name of (await readdir(directory)).filter(file => file.endsWith('.lessons.json'))) for (const pack of JSON.parse(await readFile(new URL(name, directory), 'utf8'))) built.set(pack.topic_id, pack);
for (const name of files) {
  const topicId = name.slice(0, -'.json'.length);
  const file = JSON.parse(await readFile(new URL(`practice/${name}`, directory), 'utf8'));
  const pack = built.get(topicId);
  assert.deepEqual(pack.common_mistakes, file.common_mistakes, `${topicId}: common mistakes reach the pack`);
  assert.deepEqual(topicQuizErrors(file.topic_quiz, topicId), [], `${topicId}: topic quiz`);
  assert.equal(pack.recognition[0].id, `${topicId}-quiz-qc1`, `${topicId}: the topic quiz reaches the pack`);
  assert.deepEqual(lessonErrors(pack), [], `${topicId}: built topic pack`);
  for (const [id, lessonEntry] of Object.entries(file.lessons)) {
    assert.deepEqual(practiceErrors(lessonEntry, id), [], `${id} practice`);
    assert.deepEqual(lessonErrors(pack.subtopic_lessons[id], true), [], `${id} built lesson`);
    assert.equal(pack.subtopic_lessons[id].recognition[0].id, `${id}-qc1`, `${id} uses its authored practice`);
    checked += 1;
  }
  assert.deepEqual(Object.keys(file.lessons).sort(), Object.keys(pack.subtopic_lessons).sort(), `${topicId}: every lesson has practice`);
}
console.log(`Curriculum practice passed (${checked} authored lessons checked).`);
