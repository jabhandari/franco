// FRA-249: glossed reading passages, structured word banks and common
// mistakes. The contract (server/curriculum-contract.js) and the B1 rollout.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { commonMistakeErrors, glossFound, passageSentences, readingErrors, wordBankBuild, wordBankErrors } from '../server/curriculum-contract.js';
import { lessonErrors } from '../server/curriculum-editorial.js';
import { bankOrder, splitWordBank, withWordBank } from './curriculum-enrichment.mjs';

const directory = new URL('../content/curriculum/', import.meta.url);
const read = async name => JSON.parse(await readFile(new URL(name, directory), 'utf8'));

// Glosses must be found in the passage, as the lesson player finds them.
const passage = "Il faut que tu viennes à l'heure. Je veux que nous parlions du projet.";
assert.equal(glossFound(passage, 'viennes'), true);
assert.equal(glossFound(passage, 'À L’HEURE'), true, 'any case, either apostrophe');
assert.equal(glossFound(passage, 'parlions  du'), true, 'any run of spaces');
assert.equal(glossFound(passage, 'vienne'), false, 'whole words only');
assert.equal(glossFound(passage, 'projets'), false);
assert.deepEqual(passageSentences('Tu as des frères ? Oui, j’en ai deux. Super !'), ['Tu as des frères ?', 'Oui, j’en ai deux.', 'Super !']);
const reading = { french: passage, english: 'x', prompt: 'x', passage, glosses: [{ text: 'viennes', lemma: 'venir', gloss: 'come' }] };
assert.deepEqual(readingErrors(reading), []);
assert.deepEqual(readingErrors({ french: 'x' }), [], 'not enriched yet');
assert.deepEqual(readingErrors({ ...reading, glosses: [{ text: 'venez', lemma: 'venir', gloss: 'come' }] }), ['Gloss "venez" is not in the passage']);
assert.deepEqual(readingErrors({ ...reading, glosses: [{ text: 'viennes', lemma: '', gloss: 'come' }] }), ['Glosses need text, lemma and gloss']);
assert.deepEqual(readingErrors({ ...reading, glosses: [...reading.glosses, { text: 'Viennes', lemma: 'venir', gloss: 'come' }] }), ['Gloss "Viennes" is repeated']);
assert.deepEqual(readingErrors({ ...reading, passage: 'Une phrase.' }), ['reading.passage needs 2–4 sentences (has 1)', 'Gloss "viennes" is not in the passage']);
assert.deepEqual(readingErrors({ ...reading, passage: undefined }), ['reading.passage is required with glosses']);
assert.deepEqual(readingErrors({ ...reading, glosses: [] }), ['reading.glosses needs at least one gloss']);

// A word bank must build a correct answer (graded as typed answers are) and
// carry at least one distractor; the prompt no longer carries the bank.
const question = { id: 'q', prompt: 'Build the French sentence: I want you to come tomorrow.', correct_answers: ['Je veux que vous veniez demain.'] };
const good = { ...question, word_bank: ['veniez', 'Je', 'demain', 'que', 'venez', 'vous', 'veux'] };
assert.deepEqual(wordBankErrors(good), []);
assert.deepEqual(wordBankErrors(question), [], 'no bank yet');
assert.deepEqual(wordBankBuild(['demain.', 'Je', "l'heure"], 'Je demain'), [1, 0], 'punctuation does not count');
assert.equal(wordBankBuild(['Je', 'veux'], 'Je veux que'), null);
assert.deepEqual(wordBankErrors({ ...good, word_bank: ['Je', 'veux', 'que', 'vous', 'venez', 'demain'] }), ['word_bank cannot build the correct answer']);
assert.deepEqual(wordBankErrors({ ...good, word_bank: ['Je', 'veux', 'que', 'vous', 'veniez', 'demain'] }), ['word_bank needs at least one distractor']);
assert.deepEqual(wordBankErrors({ ...good, prompt: `${question.prompt} Word bank: Je / veux` }), ['The prompt still carries an in-prompt word bank']);
assert.deepEqual(wordBankErrors({ ...good, word_bank: ['Je', '?'] }), ['word_bank needs words (each with a letter or digit)']);
assert.deepEqual(wordBankErrors({ ...good, word_bank: 'Je veux' }), ['word_bank needs words (each with a letter or digit)']);

// Common mistakes: 2–4, each with wrong, right and why, in plain text.
const mistakes = [
  { wrong: 'Il faut que tu vas.', right: 'Il faut que tu ailles.', why: 'Il faut que takes the subjunctive.' },
  { wrong: 'Je lui connais.', right: 'Je le connais.', why: 'Connaître takes a direct object.' },
];
assert.deepEqual(commonMistakeErrors(mistakes), []);
assert.deepEqual(commonMistakeErrors(undefined), []);
assert.deepEqual(commonMistakeErrors([mistakes[0]]), ['common_mistakes needs 2–4 mistakes']);
assert.deepEqual(commonMistakeErrors([mistakes[0], { ...mistakes[1], why: '' }]), ['common_mistakes[1] is missing why']);
assert.deepEqual(commonMistakeErrors([mistakes[0], { wrong: 'Je lui connais.', right: 'Je le connais.' }]), ['common_mistakes[1] is missing why']);
assert.deepEqual(commonMistakeErrors([mistakes[0], { ...mistakes[1], why: '**Direct** object.' }]), ['common_mistakes[1].why must be plain text']);
assert.deepEqual(commonMistakeErrors([mistakes[0], { ...mistakes[1], right: 'je lui connais' }]), ['common_mistakes[1]: wrong and right are the same']);

// lessonErrors runs all three on packs and lessons.
const b1 = await read('B1.lessons.json');
const pack = structuredClone(b1.find(row => row.topic_id === 'B1-09'));
assert.deepEqual(lessonErrors(pack), []);
pack.common_mistakes[0].why = '';
pack.reading.glosses[0].text = 'vienne';
pack.subtopic_lessons['B1-09-2'].mastery[0].word_bank = ['Je', 'veux'];
assert.deepEqual(lessonErrors(pack), [
  'Gloss "vienne" is not in the passage',
  'common_mistakes[0] is missing why',
  'B1-09-2: B1-09-2-build: word_bank cannot build the correct answer',
]);

// FRA-321: a choice question needs two choices with text, and a word bank
// must build the answer on every question, not only in mastery.
const strict = structuredClone(b1.find(row => row.topic_id === 'B1-09'));
strict.recognition[0].choices = strict.recognition[0].choices.map((choice, index) => index ? { ...choice, text: ' ' } : choice);
strict.recognition[1].choices = [];
strict.guided_production[0].word_bank = ['Il', 'faut', 'que', 'tu'];
assert.deepEqual(lessonErrors(strict), [
  'B1-09-recognition-1: a choice question needs at least two choices with text',
  'B1-09-recognition-2: a choice question needs at least two choices with text',
  'B1-09-guided-1: word_bank cannot build the correct answer',
]);
strict.guided_production[0].word_bank = ['Il', 'faut', 'que', 'tu', 'viennes', 'à', "l'heure", 'vais'];
assert.equal(lessonErrors(strict).some(error => error.startsWith('B1-09-guided-1')), false, 'a bank that builds the answer passes');

// The migration of in-prompt banks.
assert.deepEqual(splitWordBank('Build it: I want. Word bank: veux / Je'), { prompt: 'Build it: I want.', tokens: ['veux', 'Je'] });
assert.deepEqual(splitWordBank('Build it.'), { prompt: 'Build it.', tokens: null });
const order = bankOrder(['Je', 'veux', 'que'], 'seed');
assert.deepEqual([...order].sort(), ['Je', 'que', 'veux']);
assert.notDeepEqual(order, ['Je', 'veux', 'que'], 'never the answer order');
assert.deepEqual(bankOrder(['Je', 'veux', 'que'], 'seed'), order, 'the same on every build');
const moved = withWordBank({ id: 'm', prompt: 'Build: I want. Word bank: veux / Je', correct_answers: ['Je veux'] }, ['Je', 'veux'], ['vais']);
assert.equal(moved.prompt, 'Build: I want.');
assert.deepEqual([...moved.word_bank].sort(), ['Je', 'vais', 'veux']);
assert.throws(() => withWordBank({ id: 'm', prompt: 'Word bank: Tu / veux', correct_answers: ['Je veux'] }, ['Je', 'veux'], ['vais']), /does not match the answer/);
assert.throws(() => withWordBank({ id: 'm', prompt: 'Build.', correct_answers: ['Je veux'] }, ['Je', 'veux'], []), /distractors are missing/);

// B1 rollout: every topic and lesson carries the new fields, at version 4,
// for editorial review. The other levels are untouched until their turn.
const enrichment = await read('B1.enrichment.json');
assert.equal(enrichment.version, 4);
assert.equal(b1.length, 15);
let lessons = 0;
for (const topic of b1) {
  assert.equal(topic.version, 4, topic.topic_id);
  assert.ok(topic.common_mistakes.length >= 2 && topic.common_mistakes.length <= 4, topic.topic_id);
  assert.ok(topic.reading.glosses.length > 0 && topic.reading.passage === topic.reading.french, topic.topic_id);
  for (const question of topic.mastery) assert.ok(question.word_bank?.length && !question.prompt.includes('Word bank:'), question.id);
  for (const lesson of Object.values(topic.subtopic_lessons)) {
    lessons += 1;
    assert.equal(lesson.version, 4, lesson.subtopic_id);
    const sentences = passageSentences(lesson.reading.passage).length;
    assert.ok(sentences >= 2 && sentences <= 4 && lesson.reading.glosses.length > 0, lesson.subtopic_id);
    assert.ok(lesson.reading.passage.includes(lesson.example_items[0].french.split(/(?<=[.!?])\s/)[0].replace(/[.!?]$/, '')), `${lesson.subtopic_id}: the passage uses the lesson's example`);
    for (const question of lesson.mastery) assert.ok(question.word_bank?.length && !question.prompt.includes('Word bank:'), question.id);
  }
}
assert.equal(lessons, 62);
const practiced = new Set((await readdir('content/curriculum/practice').catch(() => [])).filter(name => name.endsWith('.json')).map(name => name.replace(/\.json$/, '')));
for (const name of (await readdir(directory)).filter(file => file.endsWith('.lessons.json') && file !== 'B1.lessons.json')) {
  for (const topic of await read(name)) {
    // FRA-326: authored practice adds one version and its own common mistakes (scripts/test-curriculum-practice.mjs).
    if (practiced.has(topic.topic_id)) continue;
    // FRA-293: textbook blocks advance the seed version, +1 for the FRA-344 fixes (scripts/test-textbook-contract.mjs).
    const textbook = Object.values(topic.subtopic_lessons ?? {}).some(lesson => lesson.textbook !== undefined);
    assert.equal(topic.version, textbook ? 6 : 3, `${topic.topic_id}: textbook version follows B1 enrichment`);
    assert.equal(topic.common_mistakes, undefined);
  }
}
console.log('Lesson enrichment: glosses match passages, word banks build their answers with distractors, mistakes need why; B1 enriched (15 topics, 62 lessons) at v4, other levels untouched.');
