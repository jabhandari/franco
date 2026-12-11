// FRA-284: the Practice skill page mounted with a mocked API. One question
// at a time: Skip and Next advance, the end of a loaded page fetches the
// next (and a failed fetch retries in place), the last question finishes
// the set, and Start over or a type change forget the set's answers.
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Bundle the real view, hooks and API client. React stays shared with the
// test renderer so hook dispatch uses one instance.
const shared = /^(react|react-dom)(\/.*)?$/;
const built = await build({ entryPoints: ['src/views/Practice.tsx'], bundle: true, write: false, format: 'esm', platform: 'node',
  jsx: 'automatic', define: { 'import.meta.env': '{}' }, mainFields: ['module', 'main'],
  // CommonJS dependencies that still require React get Node's require.
  banner: { js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);" },
  plugins: [{ name: 'shared-react', setup(builder) {
    builder.onResolve({ filter: shared }, args => ({ path: import.meta.resolve(args.path), external: true }));
  } }],
});
const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/app/practice?skill=lire&level=B1&type=multiple_choice' });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.Node = dom.window.Node;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
dom.window.HTMLElement.prototype.scrollIntoView = () => {};
// A file, not a data: URL, so a failure names a line in the bundle.
const bundle = join(mkdtempSync(join(tmpdir(), 'practice-questions-')), 'practice.mjs');
writeFileSync(bundle, built.outputFiles[0].text);
const { Practice } = await import(pathToFileURL(bundle).href);

// 41 multiple-choice questions: a full page of 40, then one more. Choice "a"
// is right on even questions, wrong on odd ones.
const TOTAL = 41;
const question = index => ({ id: `mc-${index}`, item_kind: 'content_item', type: 'multiple_choice', level: 'B1', prompt: `Question ${index}`, media: [],
  evaluation_mode: 'choice', choices: [{ key: 'a', text: `Answer a${index}` }, { key: 'b', text: `Answer b${index}` }] });
const calls = [];
let failNextPage = false;
globalThis.fetch = async (url, init = {}) => {
  const path = String(url);
  calls.push(`${init.method ?? 'GET'} ${path}`);
  const json = body => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  if (path.startsWith('/api/me?')) return json({ profile: { current_level: 'B1' }, skill_progress: [] });
  if (path.startsWith('/api/content/v1/item-counts')) return json({ level: 'B1', total: 85, byType: { multiple_choice: TOTAL, reading: 44 } });
  if (path.startsWith('/api/content/v1/items?')) {
    const params = new URL(path, 'http://localhost').searchParams;
    const offset = Number(params.get('offset'));
    if (offset > 0 && failNextPage) { failNextPage = false; return new Response(JSON.stringify({ error: 'Inventory unavailable' }), { status: 503 }); }
    const types = params.get('types');
    const count = types === 'multiple_choice' ? TOTAL : TOTAL + 44;
    const items = [];
    for (let index = offset; index < Math.min(count, offset + Number(params.get('limit'))); index += 1) items.push(question(index + 1));
    return json({ total: count, items });
  }
  if (path === '/api/me/attempts') {
    const body = JSON.parse(String(init.body));
    const number = Number(String(body.item_id).replace('mc-', ''));
    // The last question comes back ungraded, as free text and spoken repeats
    // do: correct=true records completion and score null says it wasn't marked.
    if (number === TOTAL) return json({ attempt: {}, correct: true, score: null, reveal: null, next_due_at: null });
    const correct = (body.response === 'a') === (number % 2 === 0);
    return json({ attempt: {}, correct, score: correct ? 1 : 0, reveal: null, next_due_at: null });
  }
  throw new Error(`Unexpected request: ${path}`);
};

const root = createRoot(document.getElementById('root'));
const text = () => document.body.textContent ?? '';
const position = () => document.querySelector('.v2-question-card__position')?.textContent ?? null;
const stat = label => [...document.querySelectorAll('.v2-stat')].find(tile => tile.querySelector('.v2-stat__label')?.textContent === label)?.querySelector('.v2-stat__value')?.textContent;
const buttons = () => [...document.querySelectorAll('button')];
const button = name => {
  const found = buttons().find(element => element.textContent?.trim() === name);
  assert.ok(found, `button "${name}" is on the page; have: ${buttons().map(element => element.textContent?.trim()).join(' | ')}`);
  return found;
};
// Let fetches, their JSON and the state updates after them settle.
const settle = async () => { for (let round = 0; round < 6; round += 1) await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); }); };
const click = async element => { await act(async () => { element.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); }); await settle(); };
const choose = async key => click(buttons().find(element => element.textContent?.includes(`Answer ${key}`)));

await act(async () => root.render(React.createElement(Practice, { token: 'test-token', onNavigate: () => {}, onLocation: () => {} })));
await settle();

// First question of the set; nothing answered yet.
assert.equal(position(), `Question 1 of ${TOTAL} · Multiple choice`);
assert.equal(stat('Answered'), '0');
assert.ok(button('Skip'));
assert.match(text(), new RegExp(`0 of ${TOTAL} answered`));

// Right first time: the tally moves and Next becomes the main action.
await choose('b1');
assert.equal(stat('Answered'), '1');
assert.equal(stat('Right first time'), '1');
await click(button('Next question'));
assert.equal(position(), `Question 2 of ${TOTAL} · Multiple choice`);

// A miss, then a right retry: answered once, not right first time; the review callout appears.
await choose('b2');
await click(button('Try again'));
await choose('a2');
assert.equal(stat('Answered'), '2');
assert.equal(stat('Right first time'), '1');
assert.match(text(), /1 to look at again/);

// Skip moves on without an attempt, through to the last question of the page.
await click(button('Next question'));
const attempts = () => calls.filter(call => call.startsWith('POST /api/me/attempts')).length;
const before = attempts();
for (let number = 3; number < 40; number += 1) await click(button('Skip'));
assert.equal(attempts(), before, 'Skip records no attempt');
assert.equal(position(), `Question 40 of ${TOTAL} · Multiple choice`);

// The end of the loaded page fetches the next one. A failed fetch keeps the
// learner on question 40 with a retry; the retry lands on question 41.
failNextPage = true;
await click(button('Skip'));
assert.equal(position(), `Question 40 of ${TOTAL} · Multiple choice`);
assert.match(text(), /Inventory unavailable/);
await click(button('Retry'));
assert.equal(position(), `Question 41 of ${TOTAL} · Multiple choice`);
assert.ok(calls.some(call => call.includes('offset=40') && call.includes('types=multiple_choice')), 'the next page keeps the type filter');

// The last question finishes the set. Its answer isn't marked, so it counts
// as answered but not right first time.
await choose('a41');
assert.equal(stat('Answered'), '3');
assert.equal(stat('Right first time'), '1', 'an ungraded completion is not right first time');
assert.ok(button('Finish the set'));
await click(button('Finish the set'));
assert.equal(position(), null, 'no question card once the set is done');
assert.match(text(), /Set done/);
assert.match(text(), /3 answered, 1 right first time, 1 not marked\. The one you missed comes back in Review your mistakes\./);

// Start over forgets the set and reloads from the top.
await click(buttons().filter(element => element.textContent?.trim() === 'Start over').at(-1));
assert.equal(position(), `Question 1 of ${TOTAL} · Multiple choice`);
assert.equal(stat('Answered'), '0');
assert.doesNotMatch(text(), /to look at again/);

// A type change is a new set too: answers so far are dropped.
await choose('a1');
assert.equal(stat('Answered'), '1');
await click(buttons().find(element => element.textContent?.startsWith('Reading passages')));
assert.equal(position(), `Question 1 of ${TOTAL + 44} · Multiple choice`);
assert.equal(stat('Answered'), '0');

await act(async () => root.unmount());
console.log('practice questions: ok');
