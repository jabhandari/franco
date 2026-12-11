// FRA-286: the speaking partner mounted with a mocked API and microphone.
// The partner opens; tap to talk and tap again to send; the transcript and
// its feedback note land in the thread; goals tick from the feedback and the
// learner's ticks override them; Type instead sends too; New scenario starts
// over and drops answers still on their way, waits for the new scenario
// (and shows a failed fetch) before taking answers; the mode can't switch
// while the microphone is being asked for. FRA-287: the partner replies to
// each turn (spoken aloud, with the thread as history), its rewrite and goals
// show, a failed reply can be retried, and the daily cap stops replies only.
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Bundle the real view, hooks and API client; React stays shared with the renderer.
const shared = /^(react|react-dom)(\/.*)?$/;
const built = await build({ entryPoints: ['src/views/Conversation.tsx'], bundle: true, write: false, format: 'esm', platform: 'node',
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
// After the DOM exists: react-dom checks for it when it loads, and typing needs its input events.
const { createRoot } = await import('react-dom/client');

// A microphone: getUserMedia resolves a stream; the recorder hands back one chunk on stop.
Object.defineProperty(dom.window, 'isSecureContext', { value: true, configurable: true });
let holdMic = null;
Object.defineProperty(dom.window.navigator, 'mediaDevices', { value: { getUserMedia: async () => {
  if (holdMic) await holdMic;
  return { getTracks: () => [{ stop() {} }] };
} }, configurable: true });
class FakeRecorder {
  static isTypeSupported(type) { return type === 'audio/webm'; }
  constructor(stream, options = {}) { this.mimeType = options.mimeType ?? ''; this.state = 'inactive'; }
  start() { this.state = 'recording'; }
  stop() { this.state = 'inactive'; this.ondataavailable?.({ data: new Blob(['voice'], { type: 'audio/webm' }) }); this.onstop?.(); }
}
globalThis.MediaRecorder = FakeRecorder;
// The browser's voice: what was spoken, in order.
const spokenLines = [];
dom.window.speechSynthesis = { speak: utterance => spokenLines.push({ text: utterance.text, lang: utterance.lang }), cancel() {} };
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; this.lang = ''; } };
const revoked = [];
const revoke = URL.revokeObjectURL.bind(URL);
URL.revokeObjectURL = url => { revoked.push(url); revoke(url); };

const bundle = join(mkdtempSync(join(tmpdir(), 'conversation-view-')), 'conversation.mjs');
writeFileSync(bundle, built.outputFiles[0].text);
const { Conversation } = await import(pathToFileURL(bundle).href);

const targets = [
  { id: 'futur', section: 'B1', title: 'Le futur proche', text: 'aller + infinitive', hint: { sentence: 'On va aller au cinéma.', pointer: '' } },
  { id: 'reason', section: 'B1', title: 'Give a reason', text: 'parce que', hint: { sentence: 'parce que j’adore ça', pointer: '' } },
  { id: 'invite', section: 'B1', title: 'Make an invitation', text: 'Tu veux… ?' },
];
const calls = [];
let transcript = 'On va aller au parc samedi.';
let holdFeedback = null;
let holdTargets = null;
let failTargets = false;
// The partner's replies: 'ok', 'fail' (503) or 'cap' (429).
let turnMode = 'ok';
let turnReply = { reply: 'Super idée ! On y va à quelle heure ?', note: null, goals_used: [] };
let turnsLeft = 39;
let holdTurn = null;
globalThis.fetch = async (url, init = {}) => {
  const path = String(url);
  const json = body => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  calls.push({ method: init.method ?? 'GET', path, headers: init.headers ?? {}, body: init.body });
  if (path.startsWith('/api/me/conversation-targets?pick=')) {
    if (failTargets) { failTargets = false; return new Response(JSON.stringify({ error: 'Scenarios are unavailable right now.' }), { status: 500, headers: { 'Content-Type': 'application/json' } }); }
    if (holdTargets) await holdTargets;
    const pick = Number(path.split('=').at(-1));
    return json({ scenario: pick === 2 ? 'Plan a weekend together' : `Scenario ${pick}`, targets: pick === 2 ? targets : targets.slice(0, 2), message: 'Picked from your B1 topics.' });
  }
  if (path === '/api/speech/conversation/transcribe') return json({ transcript: ` ${transcript} ` });
  if (path === '/api/me/conversation/turn') {
    if (holdTurn) await holdTurn;
    if (turnMode === 'fail') return new Response(JSON.stringify({ code: 'conversation_provider_unavailable', error: 'Léa can’t answer right now. Try again in a moment.' }), { status: 503, headers: { 'Content-Type': 'application/json' } });
    if (turnMode === 'cap') return new Response(JSON.stringify({ code: 'conversation_daily_limit', error: 'You’ve used today’s 40 partner replies. They come back tomorrow, and you can still answer for feedback.' }), { status: 429, headers: { 'Content-Type': 'application/json' } });
    return json({ ...turnReply, turns_left: turnsLeft--, model: 'test' });
  }
  if (path === '/api/me/content-feedback') {
    const body = JSON.parse(String(init.body));
    const reply = { feedback: { what_went_well: [{ point: 'Good use of le futur proche.', quote: body.response }], needs_work: [{ point: 'Say samedi without le.', quote: 'le samedi' }] }, model: 'test' };
    if (holdFeedback) return holdFeedback.then(() => json(reply));
    return json(reply);
  }
  throw new Error(`Unexpected request: ${path}`);
};

const root = createRoot(document.getElementById('root'));
const text = () => document.body.textContent ?? '';
const button = label => [...document.querySelectorAll('button')].find(node => node.getAttribute('aria-label') === label || node.textContent?.trim() === label);
const click = async node => { assert.ok(node, 'button exists'); await act(async () => { node.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); }); };
const settle = async () => { for (let round = 0; round < 6; round += 1) await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); }); };
const goal = title => [...document.querySelectorAll('[role="checkbox"]')].find(node => node.textContent?.includes(title));
const stat = label => [...document.querySelectorAll('.v2-stat')].find(tile => tile.querySelector('.v2-stat__label')?.textContent === label)?.querySelector('.v2-stat__value')?.textContent;
const goalsMeta = () => [...document.querySelectorAll('.v2-section-header, .section-header')].map(node => node.textContent).find(value => value?.startsWith('Try to use'));
const bubbles = from => [...document.querySelectorAll(`.v2-chat-bubble--${from}`)];
const typeInto = async (node, value) => {
  const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, 'value').set;
  await act(async () => { setter.call(node, value); node.dispatchEvent(new dom.window.Event('input', { bubbles: true })); });
};
const navigations = [];

await act(async () => { root.render(React.createElement(Conversation, { token: 'learner-token', onNavigate: href => navigations.push(href) })); });
await settle();

// The partner for ?pick=2 opens; the header names her; Practice is the way back.
assert.equal(document.querySelector('h1')?.textContent, 'Léa');
assert.equal(document.querySelector('.v2-thread__meta')?.textContent, 'Your friend in Lyon · Plan a weekend together · B1');
assert.match(text(), /Salut ! Je suis libre ce week-end/);
assert.equal(document.querySelector('a[href="/app/practice"]')?.textContent?.trim(), 'Practice');
assert.equal(goalsMeta(), 'Try to use0 of 3');
assert.match(text(), /Your turn: answer Léa\./);

// Hide Léa's words: the opener goes, Replay stays; Show brings it back.
await click(button('Hide Léa’s words'));
assert.doesNotMatch(text(), /Je suis libre/);
assert.match(text(), /Léa’s words are hidden\. Replay to listen\./);
assert.equal(button('Show Léa’s words')?.getAttribute('aria-pressed'), 'true');
await click(button('Show Léa’s words'));
assert.match(text(), /Je suis libre/);

// Tap to talk, tap again to send: transcript, then feedback under the bubble.
// While the microphone is being asked for, the mode can't switch to typing.
let grant;
holdMic = new Promise(resolve => { grant = resolve; });
await click(button('Tap to talk'));
assert.equal(button('Type instead')?.disabled, true, 'no Type instead while microphone access is pending');
assert.equal(button('Tap to talk')?.disabled, true);
grant();
holdMic = null;
await settle();
assert.equal(button('Tap to send')?.getAttribute('aria-pressed'), 'true');
assert.match(text(), /Recording · 0 s\. Tap again to send\./);
await click(button('Tap to send'));
await settle();
const upload = calls.find(call => call.path === '/api/speech/conversation/transcribe');
assert.equal(upload.headers.authorization, 'Bearer learner-token');
const feedbackCall = calls.find(call => call.path === '/api/me/content-feedback');
const sent = JSON.parse(String(feedbackCall.body));
assert.equal(sent.response, 'On va aller au parc samedi.', 'the trimmed transcript is what gets feedback');
assert.equal(sent.prompt, 'Plan a weekend together');
assert.deepEqual(sent.targets, ['Le futur proche: aller + infinitive', 'Give a reason: parce que', 'Make an invitation: Tu veux… ?']);
assert.equal(bubbles('you').length, 1);
assert.equal(bubbles('you')[0].querySelector('.v2-chat-bubble__text')?.textContent, 'On va aller au parc samedi.');
assert.ok(bubbles('you')[0].querySelector('audio'), 'listen back to yourself');
assert.equal(bubbles('you')[0].querySelector('.audio-player--compact button')?.textContent?.trim(), 'Listen to yourself');
assert.equal(bubbles('you')[0].querySelector('.v2-turn-note__used')?.textContent, 'Used: Le futur proche');
assert.match(bubbles('you')[0].textContent, /Went well.*Good use of le futur proche\..*Try next time.*le samedi.*Say samedi without le\./);
assert.equal(stat('Your turns'), '1');

// Léa replies: the thread so far goes along, the reply is spoken, and the
// turns left show. Her rewrite of the turn shows under it.
const turnCalls = () => calls.filter(call => call.path === '/api/me/conversation/turn');
assert.equal(turnCalls().length, 1);
assert.equal(turnCalls()[0].headers.authorization, 'Bearer learner-token');
assert.deepEqual(JSON.parse(String(turnCalls()[0].body)), { pick: 2, text: 'On va aller au parc samedi.', history: [{ role: 'partner', text: 'Salut ! Je suis libre ce week-end. On fait quelque chose ensemble ?' }] });
assert.equal(bubbles('partner').length, 2, 'the opener and the reply');
assert.equal(bubbles('partner')[1].querySelector('.v2-chat-bubble__text')?.textContent, 'Super idée ! On y va à quelle heure ?');
assert.ok([...bubbles('partner')[1].querySelectorAll('button')].some(node => node.textContent?.includes('Replay')), 'the reply can be replayed');
assert.deepEqual(spokenLines.at(-1), { text: 'Super idée ! On y va à quelle heure ?', lang: 'fr-FR' });
assert.equal(stat('Replies left today'), '39');
assert.match(text(), /Léa answers in French at your level\. The replies are written by an AI model/);

// Goals tick from the feedback; the learner's own tick wins either way.
assert.equal(goal('Le futur proche')?.getAttribute('aria-checked'), 'true');
assert.equal(goalsMeta(), 'Try to use1 of 3');
await click(goal('Le futur proche'));
assert.equal(goal('Le futur proche')?.getAttribute('aria-checked'), 'false', 'an auto tick can be taken back');
await click(goal('Make an invitation'));
assert.equal(goal('Make an invitation')?.getAttribute('aria-checked'), 'true');
assert.equal(goalsMeta(), 'Try to use1 of 3');

// Nothing heard: the turn says so and offers typing.
transcript = '   ';
await click(button('Tap to talk'));
await settle();
await click(button('Tap to send'));
await settle();
assert.match(bubbles('you')[1].textContent, /No speech was detected\. Try again, or type your answer\./);
assert.equal(calls.filter(call => call.path === '/api/me/content-feedback').length, 1, 'no feedback for silence');

assert.equal(turnCalls().length, 1, 'no reply to silence');

// Type instead: a blank answer can't be sent; a real one gets feedback and a reply
// whose rewrite and goals show under the turn.
turnReply = { reply: 'Avec plaisir ! Tu veux venir à quelle heure ?', note: { better: 'Tu veux venir avec moi samedi ?', why: 'Say when to make the invitation clear.' }, goals_used: ['reason'] };
await click(button('Type instead'));
const box = document.querySelector('textarea[aria-label="Your answer in French"]');
assert.ok(box);
assert.equal(button('Send')?.disabled, true);
await typeInto(box, ' Tu veux venir avec moi ? ');
await click(button('Send'));
await settle();
assert.equal(bubbles('you')[2].querySelector('.v2-chat-bubble__text')?.textContent, 'Tu veux venir avec moi ?');
assert.equal(JSON.parse(String(calls.filter(call => call.path === '/api/me/content-feedback').at(-1).body)).response, 'Tu veux venir avec moi ?');
assert.equal(document.querySelector('textarea')?.value, '', 'the box clears after sending');
assert.equal(stat('Your turns'), '3');
const second = JSON.parse(String(turnCalls().at(-1).body));
assert.equal(second.text, 'Tu veux venir avec moi ?');
assert.deepEqual(second.history.map(line => `${line.role}: ${line.text}`), [
  'partner: Salut ! Je suis libre ce week-end. On fait quelque chose ensemble ?',
  'you: On va aller au parc samedi.',
  'partner: Super idée ! On y va à quelle heure ?',
], 'the thread so far, without the silent turn');
const typedTurn = bubbles('you')[2];
assert.match(typedTurn.querySelector('.v2-turn-note__group--better')?.textContent ?? '', /Say it like this.*Tu veux venir avec moi samedi \?.*Say when to make the invitation clear\./);
assert.equal(typedTurn.querySelector('.v2-turn-note__used')?.textContent, 'Used: Le futur proche, Give a reason', 'the feedback’s and the reply’s goals both count');
assert.equal(goal('Give a reason')?.getAttribute('aria-checked'), 'true');
assert.equal(stat('Replies left today'), '38');

// A failed reply says so in Léa's bubble with Try again; the thread stays usable.
turnMode = 'fail';
turnReply = { reply: 'D’accord, à samedi alors ?', note: null, goals_used: [] };
await typeInto(document.querySelector('textarea'), 'On se voit samedi.');
await click(button('Send'));
await settle();
const failedBubble = bubbles('partner').at(-1);
assert.equal(failedBubble.querySelector('.v2-chat-bubble__text')?.textContent, 'Léa can’t answer right now. Try again in a moment.');
assert.equal(failedBubble.querySelector('.v2-chat-bubble__text')?.getAttribute('lang'), 'en');
await typeInto(document.querySelector('textarea'), 'Encore là ?');
assert.equal(button('Send')?.disabled, false, 'the composer still works');
await typeInto(document.querySelector('textarea'), '');
turnMode = 'ok';
const retryButton = [...failedBubble.querySelectorAll('button')].find(node => node.textContent?.includes('Try again'));
await click(retryButton);
await settle();
assert.equal(bubbles('partner').at(-1).querySelector('.v2-chat-bubble__text')?.textContent, 'D’accord, à samedi alors ?');
assert.equal(JSON.parse(String(turnCalls().at(-1).body)).text, 'On se voit samedi.', 'the retry asks again for the same turn');

// The daily cap: no reply bubble, the composer says why, and no more replies are asked for.
turnMode = 'cap';
const partnerCount = bubbles('partner').length;
await typeInto(document.querySelector('textarea'), 'À samedi !');
await click(button('Send'));
await settle();
assert.equal(bubbles('partner').length, partnerCount);
assert.match(document.querySelector('.v2-voice-composer__note')?.textContent ?? '', /today’s 40 partner replies/);
assert.equal(stat('Replies left today'), '0');
const capCalls = turnCalls().length;
await typeInto(document.querySelector('textarea'), 'Bonne soirée.');
await click(button('Send'));
await settle();
assert.equal(turnCalls().length, capCalls, 'no reply is asked for at the cap');
turnMode = 'ok';
// The cap is today's (UTC): past midnight the next turn asks again, and a reply clears it.
const realNow = Date.now;
Date.now = () => realNow() + 24 * 60 * 60 * 1000;
await typeInto(document.querySelector('textarea'), 'Bonjour, c’est un nouveau jour.');
await click(button('Send'));
await settle();
assert.equal(turnCalls().length, capCalls + 1, 'a new day, a new allowance');
assert.doesNotMatch(document.querySelector('.v2-voice-composer__note')?.textContent ?? '', /partner replies/);
Date.now = realNow;

// Need a phrase? opens the target sentences above the composer.
await click(button('Need a phrase?'));
assert.equal(document.querySelectorAll('.v2-voice-composer .v2-phrase-card, .v2-voice-composer [class*="phrase"]').length > 0, true);
assert.match(document.querySelector('.v2-voice-composer')?.textContent ?? '', /On va aller au cinéma\./);

// New scenario: feedback still on its way for the old one is dropped, the
// thread and ticks reset, recordings are released, and the next partner opens.
let release;
holdFeedback = new Promise(resolve => { release = resolve; });
await typeInto(document.querySelector('textarea'), 'Je vais apporter un pique-nique.');
await click(button('Send'));
await settle();
assert.match(text(), /Getting feedback…/);
const urlsBefore = bubbles('you').map(node => node.querySelector('audio')?.getAttribute('src')).filter(Boolean);
let deliver;
holdTargets = new Promise(resolve => { deliver = resolve; });
await click(button('New scenario'));
release();
holdFeedback = null;
await settle();
assert.ok(calls.some(call => call.path === '/api/me/conversation-targets?pick=3'));
// Until the new scenario arrives, nothing can be answered against the old one.
assert.equal(Boolean(document.querySelector('.v2-voice-composer')), false, 'no composer while the new scenario loads');
assert.match(text(), /Preparing your conversation…/);
deliver();
holdTargets = null;
await settle();
assert.equal(document.querySelector('h1')?.textContent, 'Thomas');
assert.equal(bubbles('you').length, 0);
assert.doesNotMatch(text(), /pique-nique|Getting feedback/);
assert.equal(goalsMeta(), 'Try to use0 of 2', 'the goals are the new scenario’s');
assert.equal(stat('Your turns'), '0');
assert.ok(urlsBefore.length >= 1 && urlsBefore.every(url => revoked.includes(url)), 'listen-back copies are released');

// Thomas's answers are graded against his scenario, not Léa's (typing stays on).
await typeInto(document.querySelector('textarea'), 'Je voudrais un café.');
await click(button('Send'));
await settle();
const thomas = JSON.parse(String(calls.filter(call => call.path === '/api/me/content-feedback').at(-1).body));
assert.equal(thomas.prompt, 'Scenario 3');
assert.deepEqual(thomas.targets, ['Le futur proche: aller + infinitive', 'Give a reason: parce que']);

// A failed fetch for the next scenario shows its error, not the old thread,
// and Try again loads it.
failTargets = true;
await click(button('New scenario'));
await settle();
assert.equal(Boolean(document.querySelector('.v2-voice-composer')), false, 'no old thread after a failed fetch');
assert.match(document.querySelector('.error-message')?.textContent ?? '', /Scenarios are unavailable right now\./);
await click(button('Try again'));
await settle();
assert.equal(Boolean(document.querySelector('.error-message')), false);
assert.ok(document.querySelector('.v2-voice-composer'));
assert.equal(calls.filter(call => call.path === '/api/me/conversation-targets?pick=4').length, 2);

await act(async () => root.unmount());

// Leaving while a reply is on its way: the late reply is never spoken.
const again = createRoot(document.getElementById('root'));
await act(async () => { again.render(React.createElement(Conversation, { token: 'learner-token', onNavigate: href => navigations.push(href) })); });
await settle();
let answerLate;
holdTurn = new Promise(resolve => { answerLate = resolve; });
turnReply = { reply: 'Trop tard pour répondre ?', note: null, goals_used: [] };
await click(button('Type instead'));
await typeInto(document.querySelector('textarea'), 'Je dois partir.');
await click(button('Send'));
await settle();
assert.match(text(), /is replying…/);
const spokenBefore = spokenLines.length;
await act(async () => again.unmount());
answerLate();
holdTurn = null;
await settle();
assert.equal(spokenLines.length, spokenBefore, 'no speech after leaving the page');
console.log('conversation mounted tests: ok');
