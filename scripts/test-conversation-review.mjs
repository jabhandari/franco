// FRA-288: the conversation review, mounted with a mocked API inside the
// real NotebookProvider. End and review waits for an answer; the review shows
// the real numbers, asks for feedback once over all the learner's turns (a
// failure leaves the rest usable and Try again asks again), lists the
// partner's phrases with their English (translated one at a time) and saves
// them all to the notebook, and holds the whole transcript. Talk again keeps
// the scenario; New scenario moves on.
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Bundle the real view, notebook and API client; React stays shared with the renderer.
const shared = /^(react|react-dom)(\/.*)?$/;
const built = await build({
  stdin: { contents: "export { Conversation } from './src/views/Conversation.tsx'; export { NotebookProvider } from './src/hooks/useNotebook.ts';", resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, write: false, format: 'esm', platform: 'node',
  jsx: 'automatic', define: { 'import.meta.env': '{}' }, mainFields: ['module', 'main'],
  banner: { js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);" },
  plugins: [{ name: 'shared-react', setup(builder) {
    builder.onResolve({ filter: shared }, args => ({ path: import.meta.resolve(args.path), external: true }));
  } }],
});
const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/app/conversation?pick=2' });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.Node = dom.window.Node;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { createRoot } = await import('react-dom/client');

// A microphone and the browser's voice.
Object.defineProperty(dom.window, 'isSecureContext', { value: true, configurable: true });
Object.defineProperty(dom.window.navigator, 'mediaDevices', { value: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) }, configurable: true });
class FakeRecorder {
  static isTypeSupported(type) { return type === 'audio/webm'; }
  constructor(stream, options = {}) { this.mimeType = options.mimeType ?? ''; this.state = 'inactive'; }
  start() { this.state = 'recording'; }
  stop() { this.state = 'inactive'; this.ondataavailable?.({ data: new Blob(['voice'], { type: 'audio/webm' }) }); this.onstop?.(); }
}
globalThis.MediaRecorder = FakeRecorder;
dom.window.speechSynthesis = { speak() {}, cancel() {} };
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; this.lang = ''; } };

const bundle = join(mkdtempSync(join(tmpdir(), 'conversation-review-')), 'review.mjs');
writeFileSync(bundle, built.outputFiles[0].text);
const { Conversation, NotebookProvider } = await import(pathToFileURL(bundle).href);

const targets = [
  { id: 'futur', section: 'B1', title: 'Le futur proche', text: 'aller + infinitive', hint: { sentence: 'On va aller au marché.', pointer: '' } },
  { id: 'reason', section: 'B1', title: 'Give a reason', text: 'parce que', hint: { sentence: 'parce que j’adore ça', pointer: '' } },
  { id: 'invite', section: 'B1', title: 'Make an invitation', text: 'Tu veux… ?' },
];
const calls = [];
const replies = [
  { reply: 'Super idée ! J’adore le marché. On y va à quelle heure ?', note: null, goals_used: ['futur'] },
  { reply: 'Ça marche ! On se retrouve devant la gare.', note: { better: 'On se voit samedi matin ?', why: 'Say when, to make the plan clear.' }, goals_used: [] },
];
let replyIndex = 0;
// The review's feedback: 'ok', 'down' (503) or 'cap' (429).
let reviewMode = 'ok';
let failNotebook = false;
let inFlightTranslations = 0;
let mostTranslations = 0;
const notebook = [];
globalThis.fetch = async (url, init = {}) => {
  const path = String(url);
  const body = typeof init.body === 'string' ? JSON.parse(init.body) : null;
  const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
  calls.push({ method: init.method ?? 'GET', path, body });
  if (path.startsWith('/api/me/conversation-targets?pick=')) {
    const pick = Number(path.split('=').at(-1));
    return json({ scenario: pick === 2 ? 'Plan a weekend together' : `Scenario ${pick}`, targets: pick === 2 ? targets : targets.slice(0, 2), message: 'Picked from your B1 topics.' });
  }
  if (path === '/api/speech/conversation/transcribe') return json({ transcript: 'On va aller au marché samedi.' });
  if (path === '/api/me/conversation/turn') return json({ ...replies[replyIndex++ % replies.length], turns_left: 30, model: 'test' });
  if (path === '/api/me/content-feedback') {
    // The review's request names the partner's lines as its context.
    const review = String(body.context).startsWith('Léa:');
    if (review && reviewMode === 'cap') return json({ code: 'feedback_daily_limit', error: 'Your feedback limit is reached for today. Try again tomorrow.' }, 429);
    if (review && reviewMode === 'down') return json({ code: 'feedback_provider_unavailable', error: 'Feedback is temporarily unavailable. Please try again.' }, 503);
    return json({ feedback: {
      what_went_well: [{ point: review ? 'You made the plan with le futur proche.' : 'Good turn.', quote: 'On va aller au marché samedi.' }],
      needs_work: [{ point: review ? 'Add a time to the plan.' : 'Say more.', quote: 'samedi' }],
    }, model: 'test' });
  }
  if (path === '/api/me/translate') {
    inFlightTranslations += 1;
    mostTranslations = Math.max(mostTranslations, inFlightTranslations);
    await new Promise(resolve => setTimeout(resolve, 5));
    inFlightTranslations -= 1;
    return json({ text: body.text, translation: `EN: ${body.text}`, source: 'fr', target: 'en' });
  }
  if (path === '/api/me/notebook' && (init.method ?? 'GET') === 'GET') return json({ entries: notebook });
  if (path === '/api/me/notebook' && init.method === 'POST') {
    if (failNotebook) return json({ error: 'Down' }, 500);
    const saved = body.entries.map((entry, index) => ({ ...entry, id: `n${notebook.length + index}`, saved_at: '2026-12-10T12:00:00Z' }));
    notebook.push(...saved);
    return json({ entries: saved });
  }
  throw new Error(`Unexpected request: ${init.method ?? 'GET'} ${path}`);
};

const root = createRoot(document.getElementById('root'));
const text = () => document.body.textContent ?? '';
const button = label => [...document.querySelectorAll('button, a')].find(node => node.getAttribute('aria-label') === label || node.textContent?.trim() === label);
const click = async node => { assert.ok(node, 'button exists'); await act(async () => { node.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); }); };
const settle = async () => { for (let round = 0; round < 12; round += 1) await act(async () => { await new Promise(resolve => setTimeout(resolve, 8)); }); };
const stat = label => [...document.querySelectorAll('.v2-stat')].find(tile => tile.querySelector('.v2-stat__label')?.textContent === label);
const typeInto = async (node, value) => {
  const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, 'value').set;
  await act(async () => { setter.call(node, value); node.dispatchEvent(new dom.window.Event('input', { bubbles: true })); });
};
const feedbackCalls = () => calls.filter(call => call.path === '/api/me/content-feedback');
const navigations = [];

await act(async () => {
  root.render(React.createElement(NotebookProvider, { userId: 'u1', token: 'learner-token' },
    React.createElement(Conversation, { token: 'learner-token', onNavigate: href => navigations.push(href) })));
});
await settle();

// Nothing to review before the first answer.
assert.equal(button('End and review')?.disabled, true);

// One spoken turn, one typed turn, each answered by Léa.
await click(button('Tap to talk'));
await settle();
await click(button('Tap to send'));
await settle();
await click(button('Type instead'));
await typeInto(document.querySelector('textarea'), 'On se retrouve où ?');
await click(button('Send'));
await settle();
assert.equal(button('End and review')?.disabled, false);
const turnFeedback = feedbackCalls().length;

await click(button('End and review'));
await settle();

// The header and the real numbers.
assert.equal(document.querySelector('h1')?.textContent, 'Bien joué. Here’s what to keep.');
assert.match(text(), /Conversation with Léa · Plan a weekend together/);
assert.equal(stat('Turns with Léa')?.querySelector('.v2-stat__value')?.textContent, '2');
assert.equal(stat('You spoke')?.querySelector('.v2-stat__note')?.textContent, '1 typed answer');
assert.equal(stat('Ideas used')?.querySelector('.v2-stat__value')?.textContent, '1 of 3', 'the goal Léa’s reply says was used');
assert.ok(button('Talk again') && button('New scenario'));
assert.equal(Boolean(document.querySelector('.v2-voice-composer')), false, 'the review replaces the thread');

// One feedback request over all the learner's turns.
assert.equal(feedbackCalls().length, turnFeedback + 1);
const review = feedbackCalls().at(-1).body;
assert.equal(review.response, 'On va aller au marché samedi.\n\nOn se retrouve où ?');
assert.equal(review.prompt, 'Plan a weekend together');
assert.match(review.context, /^Léa: Salut ! Je suis libre ce week-end/);
assert.match(review.context, /Léa: Ça marche ! On se retrouve devant la gare\./);
assert.equal(review.targets.length, 3);
assert.equal(review.level, 'B1');
const well = document.querySelector('.v2-speaking-feedback__card--well');
const fix = document.querySelector('.v2-speaking-feedback__card--fix');
assert.match(well?.textContent ?? '', /What went well.*On va aller au marché samedi\..*You made the plan with le futur proche\./);
assert.match(fix?.textContent ?? '', /Fix next time.*samedi.*Add a time to the plan\./);
// Léa's rewrite of the typed turn: what was said, struck through, then better.
assert.equal(fix?.querySelector('s')?.textContent, 'On se retrouve où ?');
assert.equal(fix?.querySelector('.v2-speaking-feedback__better')?.textContent, 'On se voit samedi matin ?');
assert.match(fix?.textContent ?? '', /Say when, to make the plan clear\./);

// Phrases worth keeping, with their English, translated one at a time.
assert.match(text(), /Léa’s phrases worth keeping/);
const cards = [...document.querySelectorAll('.v2-phrase-card')];
assert.ok(cards.length >= 1 && cards.length <= 3, 'up to three phrases');
assert.ok(cards.every(card => card.querySelector('.v2-phrase-card__english')?.textContent === `EN: ${card.querySelector('.v2-phrase-card__french')?.textContent}`), 'each phrase shows its English');
assert.equal(mostTranslations, 1, 'never two translations at once');
const phrases = cards.map(card => card.querySelector('.v2-phrase-card__french')?.textContent);
assert.ok(phrases.includes('J’adore le marché.'), 'a short line that shares the concept’s words');

// Save all: a failure says so; then every phrase is saved with its English.
failNotebook = true;
await click(button('Save all to notebook'));
await settle();
assert.match(text(), /Your notebook could not be saved/);
failNotebook = false;
await click(button('Save all to notebook'));
await settle();
assert.deepEqual(notebook.map(entry => entry.text).sort(), [...phrases].sort());
assert.ok(notebook.every(entry => entry.translation === `EN: ${entry.text}` && entry.source === 'fr' && entry.target === 'en'));
assert.equal(button('Saved to your notebook')?.disabled, true);
assert.doesNotMatch(text(), /could not be saved/);
assert.equal(button('Open your notebook')?.getAttribute('href'), '/app/library?tab=notebook');

// The whole transcript, each of Léa's lines playable.
const transcript = document.querySelector('.v2-chat-transcript');
assert.match(document.querySelector('.v2-disclosure__title')?.textContent ?? '', /Read the whole conversation \(2 turns\)/);
assert.equal(transcript?.querySelectorAll('.v2-chat-bubble--partner').length, 3, 'the opener and both replies');
assert.equal(transcript?.querySelectorAll('.v2-chat-bubble--you').length, 2);
assert.ok([...transcript.querySelectorAll('.v2-chat-bubble--partner')].every(bubble => [...bubble.querySelectorAll('button')].some(node => node.textContent?.includes('Replay'))));
assert.ok(transcript.querySelector('.v2-chat-bubble--you audio'), 'the spoken turn can be heard again');

// Talk again: the same scenario, a fresh thread.
await click(button('Talk again'));
await settle();
assert.equal(document.querySelector('h1')?.textContent, 'Léa');
assert.equal(document.querySelectorAll('.v2-chat-bubble--you').length, 0);
assert.equal(button('End and review')?.disabled, true);

// A failed feedback request leaves the rest of the review usable; Try again asks again.
reviewMode = 'down';
// Typing stays on after Talk again.
await typeInto(document.querySelector('textarea'), 'On va aller au marché.');
await click(button('Send'));
await settle();
await click(button('End and review'));
await settle();
assert.match(document.querySelector('.error-message')?.textContent ?? '', /temporarily unavailable/);
assert.equal(Boolean(document.querySelector('.v2-speaking-feedback__card--well')), false);
assert.equal(stat('Turns with Léa')?.querySelector('.v2-stat__value')?.textContent, '1');
assert.ok(document.querySelector('.v2-chat-transcript'), 'the transcript is still there');
assert.ok(document.querySelector('.v2-phrase-card'), 'the phrases are still there');
reviewMode = 'ok';
await click(button('Try again'));
await settle();
assert.equal(Boolean(document.querySelector('.error-message')), false);
assert.ok(document.querySelector('.v2-speaking-feedback__card--well'));

// At the daily feedback limit there's nothing to retry today: the message, no Try again.
reviewMode = 'cap';
await click(button('Talk again'));
await settle();
await typeInto(document.querySelector('textarea'), 'On va aller au marché demain.');
await click(button('Send'));
await settle();
await click(button('End and review'));
await settle();
assert.match(document.querySelector('.error-message')?.textContent ?? '', /feedback limit is reached for today/);
assert.equal(Boolean(button('Try again')), false);
assert.ok(document.querySelector('.v2-chat-transcript'));
reviewMode = 'ok';

// New scenario from the review: the next partner opens.
await click(button('New scenario'));
await settle();
assert.equal(document.querySelector('h1')?.textContent, 'Thomas');
assert.ok(calls.some(call => call.path === '/api/me/conversation-targets?pick=3'));

await act(async () => root.unmount());
console.log('conversation review mounted tests: ok');
