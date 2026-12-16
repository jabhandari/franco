// Textbook block contract (Content Redesign, FRA-294).
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { textbookErrors } from '../shared/textbook-contract.js';
import { lessonErrors } from '../server/curriculum-editorial.js';

const valid = {
  objectives: ['use movement verbs with the right preposition', 'use passer par for routes'],
  big_picture: 'French movement verbs each prefer a preposition.',
  core_concepts: [
    { kind: 'paragraph', text: '**Learn verb + preposition** as one chunk.' },
    { kind: 'table', columns: ['Verb', 'Example'], rows: [['entrer dans', 'Elle entre dans le bureau.']] },
    { kind: 'list', ordered: false, items: ['traverser + direct object'] },
  ],
  worked_example: { task: 'Write: I get on the bus.', steps: ['*get on* → monter dans', '**Je monte dans le bus.**'], result: 'Je monte dans le bus.' },
  pitfalls: { headline: '*J\'entre la maison.* Use **dans**.', points: ['*Je quitte de Montréal.* Use **quitter** + object.'] },
  tef_link: 'Travel narratives in listening rely on these pairs.',
  canadian_note: 'In Québec, people often say *embarquer dans l\'autobus*.',
  listening_script: { lines: [{ speaker: 'A', text: 'Je monte dans le bus.' }, { text: 'Je descends à Berri.' }] },
};
assert.deepEqual(textbookErrors(valid), [], 'A complete block is valid');
assert.deepEqual(textbookErrors({ ...valid, worked_example: { task: 'x', steps: ['a', 'b'] } }), [], 'result is optional');
assert.deepEqual(textbookErrors({ ...valid, pitfalls: { headline: 'x', points: [] } }), [], 'extra pitfall points are optional');

const errorFor = (patch, needle) => {
  const errors = textbookErrors({ ...valid, ...patch });
  assert.ok(errors.some(error => error.includes(needle)), `Expected "${needle}" in ${JSON.stringify(errors)}`);
};
// Optional self-check (FRA-324).
const selfCheck = { instructions: 'Make these negative.', items: [{ prompt: 'Je parle.', answer: 'Je ne parle pas.' }, { prompt: 'Il mange.', answer: 'Il ne mange pas.' }, { prompt: '*Tu viens.*', answer: '**Tu ne viens pas.**' }] };
assert.deepEqual(textbookErrors({ ...valid, self_check: selfCheck }), [], 'A self-check is valid');
assert.deepEqual(textbookErrors({ ...valid, self_check: { items: selfCheck.items } }), [], 'Instructions are optional');
errorFor({ self_check: [] }, 'self_check: must be an object');
errorFor({ self_check: { items: selfCheck.items.slice(0, 2) } }, 'needs 3–10 questions');
errorFor({ self_check: { items: Array.from({ length: 11 }, () => selfCheck.items[0]) } }, 'needs 3–10 questions');
errorFor({ self_check: { items: [...selfCheck.items.slice(0, 2), { prompt: 'x', answer: '' }] } }, 'missing answer');
errorFor({ self_check: { items: [...selfCheck.items.slice(0, 2), { prompt: '', answer: 'x' }] } }, 'missing prompt');
errorFor({ self_check: { items: selfCheck.items, hint: 'x' } }, 'unknown field "hint"');
errorFor({ self_check: { items: selfCheck.items, instructions: ' ' } }, 'instructions');
assert.deepEqual(textbookErrors(null), ['textbook: must be an object']);
assert.deepEqual(textbookErrors([]), ['textbook: must be an object']);
errorFor({ objectives: ['only one'] }, 'objectives');
errorFor({ objectives: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }, 'objectives');
errorFor({ big_picture: '  ' }, 'big_picture');
errorFor({ core_concepts: [] }, 'core_concepts');
errorFor({ core_concepts: [{ kind: 'image', src: 'x' }] }, 'kind must be');
for (const kind of ['constructor', 'toString', '__proto__', 'hasOwnProperty', 7]) errorFor({ core_concepts: [{ kind }] }, 'kind must be');
errorFor({ core_concepts: [{ kind: 'paragraph', text: '' }] }, 'paragraph needs text');
errorFor({ core_concepts: [{ kind: 'table', columns: ['Only'], rows: [['x']] }] }, 'at least 2 column');
errorFor({ core_concepts: [{ kind: 'table', columns: ['A', 'B'], rows: [] }] }, 'at least 1 row');
errorFor({ core_concepts: [{ kind: 'table', columns: ['', ''], rows: [['x', 'y']] }] }, 'at least 2 column');
assert.deepEqual(textbookErrors({ ...valid, core_concepts: [{ kind: 'table', columns: ['', 'Tu', 'Vous'], rows: [['to be', 'tu es', 'vous êtes']] }] }), [], 'A blank corner heading is allowed');
errorFor({ core_concepts: [{ kind: 'table', columns: ['A', 'B'], rows: [['x']] }] }, 'row 1 must have 2');
errorFor({ core_concepts: [{ kind: 'list', items: [] }] }, 'list needs');
errorFor({ core_concepts: [{ kind: 'list', ordered: 'yes', items: ['a'] }] }, 'ordered must be');
errorFor({ core_concepts: [{ kind: 'paragraph', text: 'x', colour: 'red' }] }, 'unknown field "colour"');
errorFor({ worked_example: { task: 'x', steps: ['one'] } }, 'at least 2 steps');
errorFor({ worked_example: { task: '', steps: ['a', 'b'] } }, 'worked_example.task');
errorFor({ worked_example: { task: 'x', steps: ['a', 'b'], result: '' } }, 'worked_example.result');
errorFor({ worked_example: { task: 'x', steps: ['a', 'b'], note: ' ' } }, 'worked_example.note');
assert.deepEqual(textbookErrors({ ...valid, worked_example: { ...valid.worked_example, note: 'Spell in chunks: it is faster.' } }), [], 'A takeaway note is valid');
errorFor({ pitfalls: { headline: '', points: [] } }, 'pitfalls.headline');
errorFor({ pitfalls: { headline: 'x', points: [''] } }, 'pitfalls.points');
errorFor({ tef_link: '' }, 'tef_link');
errorFor({ canadian_note: undefined }, 'canadian_note');
errorFor({ listening_script: { lines: [] } }, 'lines');
errorFor({ listening_script: { lines: [{ speaker: '', text: 'x' }] } }, 'speaker must be');
errorFor({ listening_script: { lines: [{ speaker: 'A' }] } }, 'missing text');
errorFor({ listening_script: { lines: [{ text: 'x' }], title: 'Station' } }, 'unknown field "title"');
errorFor({ summary: 'extra' }, 'unknown field "summary"');

// The editorial gate validates a textbook block only when a lesson carries one.
const pack = JSON.parse(await readFile(new URL('../content/curriculum/A2.lessons.json', import.meta.url), 'utf8'))[0];
const lesson = Object.values(pack.subtopic_lessons)[0];
const baseline = lessonErrors(lesson, true);
assert.deepEqual(lessonErrors({ ...lesson, textbook: valid }, true), baseline, 'A valid block adds no editorial errors');
assert.ok(lessonErrors({ ...lesson, textbook: { ...valid, tef_link: '' } }, true).includes('textbook.tef_link: missing'), 'An invalid block fails the editorial gate');

// Every authored textbook block in the built lesson packs is valid.
const directory = new URL('../content/curriculum/', import.meta.url);
let checked = 0;
const practiceTopics = new Set((await readdir(new URL('../content/curriculum/practice/', import.meta.url)).catch(() => [])).filter(name => name.endsWith('.json')).map(name => name.slice(0, -'.json'.length)));
// FRA-249: an enriched level's packs start at its enrichment version.
const baseVersions = new Map();
for (const name of (await readdir(directory)).filter(file => file.endsWith('.enrichment.json'))) {
  const enrichment = JSON.parse(await readFile(new URL(name, directory), 'utf8'));
  baseVersions.set(enrichment.level, enrichment.version);
}
for (const name of (await readdir(directory)).filter(file => file.endsWith('.lessons.json'))) {
  for (const topic of JSON.parse(await readFile(new URL(name, directory), 'utf8'))) {
    for (const [id, subtopic] of Object.entries(topic.subtopic_lessons ?? {})) {
      if (subtopic.textbook === undefined) continue;
      assert.deepEqual(textbookErrors(subtopic.textbook), [], `${id} textbook block`);
      checked += 1;
    }
    // Textbook packs receive a new content version above the base or
    // enrichment version, so seed-concepts can replace a previously seeded
    // textbook pilot after its lesson content changes.
    const hasTextbook = Object.values(topic.subtopic_lessons ?? {}).some(subtopic => subtopic.textbook !== undefined);
    // FRA-326: authored practice adds one more version.
    const hasPractice = practiceTopics.has(topic.topic_id);
    assert.equal(topic.version, (baseVersions.get(topic.level) ?? 3) + (hasTextbook ? 3 : 0) + (hasPractice ? 1 : 0), `${topic.topic_id} version`);
    for (const subtopic of Object.values(topic.subtopic_lessons ?? {})) assert.equal(subtopic.version, topic.version, `${topic.topic_id} subtopic version`);
  }
}
console.log(`Textbook contract passed (${checked} authored textbook lessons checked).`);
