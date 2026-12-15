// Rendering tests for textbook lessons in the lesson player (Content
// Redesign, FRA-293): the Learn step teaches from the textbook block, the
// Read step adds the listening script, and lessons without the block keep
// the plain Learn step. Server-rendered markup, parsed with jsdom, run under
// tsx like the other colocated tests.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { CurriculumLesson } from './CurriculumLesson';
import { playerSteps } from '../presenters/lesson-player.presenter';
import type { CurriculumLesson as Lesson, CurriculumTextbook } from '../types';

type Pack = Lesson & { subtopic_lessons: Record<string, Lesson> };
const packs: Pack[] = JSON.parse(readFileSync(new URL('../../content/curriculum/A2.lessons.json', import.meta.url), 'utf8'));
const pack = packs.find(row => row.topic_id === 'A2-10');
assert.ok(pack, 'A2-10 pack exists');
// Start from the real lesson without its authored block, so each path is set explicitly.
const base: Lesson = { ...pack.subtopic_lessons['A2-10-1'], review_status: 'published', textbook: undefined };

const textbook: CurriculumTextbook = {
  objectives: ['use *entrer dans*', 'use **passer par** for routes'],
  big_picture: 'Movement verbs each prefer a preposition.',
  core_concepts: [{ kind: 'table', columns: ['Verb', 'Example'], rows: [['entrer dans', 'Elle entre dans le bureau.']] }],
  worked_example: { task: 'Write: I get on the bus.', steps: ['*get on* → monter dans', '**Je monte dans le bus.**'] },
  pitfalls: { headline: '*J’entre la maison.* Use **dans**.', points: ['*Je quitte de Montréal.*'] },
  tef_link: 'Commute stories in listening use these pairs.',
  canadian_note: 'In Québec, *embarquer dans l’autobus* is common.',
  listening_script: { lines: [{ speaker: 'A', text: 'Je monte dans le bus.' }] },
};

const noop = () => {};
function render(lesson: Lesson, step: 'learn' | 'read') {
  const initialStep = playerSteps(lesson).findIndex(row => row.id === step);
  return new JSDOM(renderToStaticMarkup(<CurriculumLesson lesson={lesson} meta="A2 · Prepositions" title="Lesson" initialStep={initialStep} savedScores={{}} onExit={noop} onStepDone={noop} onComplete={noop} result={null} />)).window.document;
}
const headings = (doc: Document) => [...doc.querySelectorAll('.v2-section-header__title')].map(node => node.textContent);

// Without a textbook: the plain Learn step, and no listening script.
const plain = render(base, 'learn');
assert.ok(headings(plain).includes('The idea'), 'Plain lessons keep The idea');
assert.ok(plain.body.textContent?.includes(base.explanation), 'Plain explanation is shown');
assert.equal(plain.querySelector('.v2-objectives'), null, 'No objectives without a textbook');
assert.equal(render(base, 'read').querySelector('.v2-listening-script'), null, 'No listening script without a textbook');

// With a textbook: Learn teaches in order, then the examples.
const learn = render({ ...base, textbook }, 'learn');
const order = headings(learn);
const teaching = ['The big picture', 'Core concepts', 'Worked example', 'See it in French'];
assert.deepEqual(order.filter(title => title && teaching.includes(title)), teaching, 'Teaching sections in order');
assert.ok(!order.includes('The idea'), 'The generated explanation is replaced');
assert.equal(learn.querySelectorAll('.v2-objectives__list li').length, 2);
assert.equal(learn.querySelector('.v2-objectives__list li em')?.textContent, 'entrer dans');
assert.equal(learn.querySelectorAll('.v2-concepts__table tbody tr').length, 1);
assert.equal(learn.querySelectorAll('.v2-worked-example__steps li').length, 2);
assert.equal(learn.querySelector('.v2-watch-out__title')?.textContent, 'Common pitfall');
assert.equal(learn.querySelectorAll('.v2-watch-out__points li').length, 1);
const callouts = [...learn.querySelectorAll('.v2-callout__title')].map(node => node.textContent);
assert.deepEqual(callouts, ['TEF Canada link', 'Canadian note']);
assert.equal(learn.querySelector('[class^="textbook-"], [class*=" textbook-"]'), null, 'No legacy textbook classes');

assert.equal(learn.querySelector('.v2-self-check'), null, 'No self-check unless authored');
assert.equal(learn.querySelector('.v2-worked-example__note'), null, 'No takeaway unless authored');
const noted = render({ ...base, textbook: { ...textbook, worked_example: { ...textbook.worked_example, note: 'Spell in *chunks*.' } } }, 'learn');
assert.equal(noted.querySelector('.v2-worked-example__note em')?.textContent, 'chunks', 'The takeaway renders after the steps');

// With a self-check (FRA-324): after the notes, answers folded away.
const checked = render({ ...base, textbook: { ...textbook, self_check: { instructions: 'Answer in French.', items: [{ prompt: 'Say *I am going in*.', answer: '**J’entre.**' }, { prompt: 'Two', answer: 'Deux' }, { prompt: 'Three', answer: 'Trois' }] } } }, 'learn');
assert.equal(headings(checked).at(-1), 'Check yourself', 'Check yourself comes last in Learn');
assert.equal(checked.querySelectorAll('.v2-self-check__item').length, 3);
assert.equal(checked.querySelectorAll('.v2-self-check__answer[open]').length, 0, 'Answers start folded');
assert.equal(checked.querySelector('.v2-self-check__item em')?.textContent, 'I am going in');
assert.equal(checked.querySelector('.v2-self-check__answer strong')?.textContent, 'J’entre.');

// With a textbook: Read adds the listening script, transcript hidden.
const read = render({ ...base, textbook }, 'read');
assert.ok(headings(read).includes('Listen'));
assert.ok(read.querySelector('.v2-listening-script__transcript[hidden]'), 'Transcript starts hidden');
console.log('Curriculum lesson player (textbook and plain lessons) passed.');
