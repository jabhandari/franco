// Review studio (FRA-273): behaviour of the content review screen on library
// v2. The content:review key gate, stage tabs, selection and publication,
// per-item actions, paging and errors, against a mocked API in jsdom.
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';

const dom = new JSDOM('<!doctype html><html lang="en"><head><title>review</title></head><body><div id="root"></div></body></html>', { url: 'http://localhost/app/review' });
const globals: Record<string, object> = {
  window: dom.window, document: dom.window.document, navigator: dom.window.navigator, localStorage: dom.window.localStorage,
  HTMLElement: dom.window.HTMLElement, HTMLInputElement: dom.window.HTMLInputElement, MouseEvent: dom.window.MouseEvent, Event: dom.window.Event, Node: dom.window.Node,
};
for (const [name, value] of Object.entries(globals)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true, writable: true });
// jsdom has no layout; the error scroll is a no-op here.
dom.window.HTMLElement.prototype.scrollIntoView = () => {};

type Call = { url: string; method: string; key: string | null; body: string | null };
const calls: Call[] = [];
let total = 1;
let failPosts = false;
const fixture = {
  kind: 'content', id: 'salutation', version: '1:0:9be24892092730b309fec', level: 'A1', status: 'pending_review', report_count: 2,
  questions: [{ id: 'salutation', prompt: 'Choisissez la bonne salutation.', context: 'Vous rencontrez une amie.', choices: [{ id: 'a', text: 'Bonjour !' }, { id: 'b', text: 'Merci !' }], answer: 'Bonjour !' }],
  reviews: [{ stage: 1, verdict: 'approve', model: 'one', findings: [] }, { stage: 2, verdict: 'reject', model: 'two', findings: [{ question_id: 'salutation', issue: 'Contexte ambigu', reason: 'Précisez le moment.' }] }],
  duplicates: [{ question_id: 'salutation', other_kind: 'exam', other_id: 'exam-1', other_prompt: 'Comment saluer ?', other_answer: 'Bonjour', kind: 'near', similarity: 0.86 }],
  audit: [{ version: '1:0:9be2', reviewer: 'Samyak', note: 'Checked the answer.', action: 'return', override_note: null, overridden_reviews: [], created_at: '2026-12-01T10:00:00Z' }],
  lesson: null,
};
// The item the mocked queue returns (a lesson with a textbook later on).
let current: object = fixture;
const json = (value: object, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
Object.defineProperty(globalThis, 'fetch', {
  configurable: true, writable: true,
  value: async (url: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    const body = typeof init.body === 'string' ? init.body : null;
    calls.push({ url, method: init.method ?? 'GET', key: headers.get('x-api-key'), body });
    if (init.method === 'POST') return failPosts ? json({ error: 'Version changed. Reload the review queue.' }, 409) : json({});
    return json({ total, items: total ? [current] : [], counts: { lesson: 3, content: total, drill: 0 } });
  },
});

const { ReviewQueue, REVIEW_KEY_STORAGE } = await import('./ReviewQueue');
const { createRoot } = await import('react-dom/client');
const container = document.getElementById('root');
assert.ok(container);
const root = createRoot(container);
const settle = async () => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); }); };
const button = (text: string) => {
  const found = Array.from(document.querySelectorAll('button')).find(element => element.textContent?.trim() === text);
  assert.ok(found, `button "${text}"`);
  return found;
};
const click = async (element: Element) => { await act(async () => { element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); }); await settle(); };
const type = async (label: string, value: string) => {
  const input = document.querySelector(`[aria-label="${label}"], input[type="password"]`);
  assert.ok(input instanceof HTMLInputElement, `input ${label}`);
  const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')?.set;
  assert.ok(setter);
  await act(async () => { setter.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); });
};
const gets = () => calls.filter(call => call.method === 'GET');
const lastPost = () => calls.filter(call => call.method === 'POST').at(-1);

// No key: the gate shows the key form and requests nothing.
const keyChanges: boolean[] = [];
await act(async () => { root.render(<ReviewQueue reviewerName="Samyak" onKeyChange={hasKey => keyChanges.push(hasKey)} />); });
await settle();
assert.equal(calls.length, 0, 'no request without a review key');
assert.ok(document.querySelector('input[type="password"]'), 'the key field is a password input');
assert.equal(button('Open review studio').disabled, true);

// Saving the key stores it, reports it and loads the final stage with x-api-key.
await type('Review API key', ' review-key ');
await act(async () => { document.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
await settle();
assert.equal(localStorage.getItem(REVIEW_KEY_STORAGE), 'review-key');
assert.deepEqual(keyChanges, [true]);
assert.match(gets().at(-1)?.url ?? '', /\/api\/content\/v1\/review\/queue\?stage=final&kind=all&limit=40&offset=0$/);
assert.equal(gets().at(-1)?.key, 'review-key');

// The item: an article named by its French prompt, both AI reports, duplicates and history.
const article = document.querySelector('article');
assert.ok(article);
const heading = document.getElementById(article.getAttribute('aria-labelledby') ?? '');
assert.equal(heading?.textContent, 'Choisissez la bonne salutation.');
assert.equal(heading?.getAttribute('lang'), 'fr');
const text = article.textContent ?? '';
for (const part of ['Practice question · A1 · 2 learner reports', 'a. Bonjour !', 'Answer: Bonjour !', 'AI reviewer 1 · approve', 'No issues reported.', 'AI reviewer 2 · reject', 'Contexte ambigu: Précisez le moment.', '1 possible duplicate', 'near (86%) · exam · status unavailable', 'Returned for revision · Samyak', 'Version 1:0:9be24892092730 · pending review']) {
  assert.ok(text.includes(part), `item shows "${part}"`);
}
assert.deepEqual(Array.from(document.querySelectorAll('[role="tab"]')).map(tab => [tab.textContent, tab.getAttribute('aria-selected')]),
  [['AI review 1', 'false'], ['AI review 2', 'false'], ['Final review', 'true'], ['Needs fixes', 'false'], ['Published', 'false']]);

// Selection: pressed state, then publication sends the version with the reviewer and evidence.
assert.equal(button('Publish 0 selected').disabled, true);
await click(button('Select for publication'));
assert.equal(button('Selected').getAttribute('aria-pressed'), 'true');
await type('Review evidence', 'Checked both choices.');
await click(button('Publish 1 selected'));
const publish = lastPost();
assert.match(publish?.url ?? '', /\/api\/content\/v1\/review\/finalize$/);
assert.equal(publish?.key, 'review-key');
assert.deepEqual(JSON.parse(publish?.body ?? '{}'), { items: [{ kind: 'content', id: 'salutation', version: fixture.version }], reviewer: 'Samyak', note: 'Checked both choices.' });
assert.equal(button('Publish 0 selected').disabled, true, 'published items leave the selection');

// A failed action shows the server's message in an alert.
failPosts = true;
await click(button('Return for revision'));
assert.match(lastPost()?.url ?? '', /\/api\/content\/v1\/review\/return$/);
assert.equal(document.querySelector('[role="alert"]')?.textContent, 'Version changed. Reload the review queue.');
failPosts = false;

// Force publish sits in a disclosure and sends an override for this version.
const disclosure = Array.from(document.querySelectorAll('details')).find(element => element.querySelector('summary')?.textContent === 'Force publish with a human override');
assert.ok(disclosure, 'force publish is behind a disclosure');
await click(button('Force publish this version'));
assert.match(lastPost()?.url ?? '', /\/api\/content\/v1\/review\/force-publish$/);
assert.equal(JSON.parse(lastPost()?.body ?? '{}').items[0].version, fixture.version);

// Stage tabs: the URL and the request follow; selection controls belong to the final stage only.
await click(document.querySelectorAll('[role="tab"]')[3]);
assert.equal(new URL(window.location.href).searchParams.get('stage'), 'needs_fixes');
assert.match(gets().at(-1)?.url ?? '', /stage=needs_fixes&kind=all&limit=40&offset=0$/);
assert.equal(Array.from(document.querySelectorAll('button')).some(element => element.textContent === 'Select for publication'), false);

// Published: take offline for practice questions; the evidence was cleared by the publish, so the note is the reviewer.
await click(document.querySelectorAll('[role="tab"]')[4]);
await click(button('Take offline'));
assert.match(lastPost()?.url ?? '', /\/api\/content\/v1\/items\/salutation\/reject$/);
assert.deepEqual(JSON.parse(lastPost()?.body ?? '{}'), { note: 'Samyak' });

// FRA-293: a lesson's textbook blocks are shown for review as learners will
// read them, transcript open, one disclosure per lesson that carries one.
current = { ...fixture, kind: 'lesson', id: 'A2-10', lesson: { outcome: 'I can use prepositions.', textbooks: { 'A2-10-1': {
  objectives: ['use *entrer dans*', 'use **passer par**'], big_picture: 'Movement verbs prefer a preposition.',
  core_concepts: [{ kind: 'table', columns: ['Verb', 'Example'], rows: [['entrer dans', 'Elle entre dans le bureau.']] }],
  worked_example: { task: 'Write: I get on the bus.', steps: ['*get on* → monter dans'] }, pitfalls: { headline: '*J’entre la maison.*', points: [] },
  tef_link: 'Commute stories.', canadian_note: 'In Québec, *embarquer*.', listening_script: { lines: [{ speaker: 'A', text: 'Je monte dans le bus.' }] },
} } } };
await click(button('Refresh'));
const textbookSummary = Array.from(document.querySelectorAll('summary')).find(summary => summary.textContent?.includes('Textbook teaching · A2-10-1'));
assert.ok(textbookSummary, 'the textbook is offered for review');
const textbookPanel = textbookSummary.parentElement;
assert.ok(textbookPanel);
assert.equal(textbookPanel.querySelectorAll('.v2-objectives__list li').length, 2);
assert.ok(textbookPanel.querySelector('.v2-concepts__table'), 'the rules table is shown');
assert.ok(textbookPanel.querySelector('.v2-listening-script__transcript:not([hidden])'), 'the transcript is open for review');
current = fixture;

total = 85;
await click(button('Refresh'));
assert.ok(document.querySelector('nav[aria-label="Review queue pages"]'));
await click(document.querySelector('[aria-label="Page 2"]') ?? document.body);
assert.match(gets().at(-1)?.url ?? '', /stage=published&kind=all&limit=40&offset=40$/);
assert.equal(document.querySelector('[aria-current="page"]')?.textContent, '2');

// FRA-342: the kind filter shows each kind's count and narrows the stage from page 1.
assert.ok(document.body.textContent?.includes('Learn lessons (3)'));
const lessonsOption = [...document.querySelectorAll('input[type="radio"]')].find(input => input.closest('label')?.textContent?.startsWith('Learn lessons')) as HTMLInputElement;
await click(lessonsOption);
assert.match(gets().at(-1)?.url ?? '', /stage=published&kind=lesson&limit=40&offset=0$/);
assert.match(window.location.search, /kind=lesson/);
const allOption = [...document.querySelectorAll('input[type="radio"]')].find(input => input.closest('label')?.textContent?.startsWith('All')) as HTMLInputElement;
await click(allOption);
assert.doesNotMatch(window.location.search, /kind=/);

// An empty stage says so.
total = 0;
await click(button('Refresh'));
assert.ok(document.body.textContent?.includes('Nothing in this stage'));

// Removing the key forgets it and returns to the gate.
await click(button('Remove key'));
assert.equal(localStorage.getItem(REVIEW_KEY_STORAGE), null);
assert.deepEqual(keyChanges, [true, false]);
assert.ok(document.querySelector('input[type="password"]'));

await act(async () => { root.unmount(); });
console.log('review studio tests passed');
