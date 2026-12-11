// Behaviour tests for FRA-271's AuthScreen, in jsdom: the sign-up password
// policy (8 characters, nothing else), log in, the reset confirmation, and the
// "Mot du jour" fed by the public word bank with its fallback.
import assert from 'node:assert/strict';
import { JSDOM, VirtualConsole } from 'jsdom';
import React, { act } from 'react';
import type { AuthMode } from '../types';

const jsdomErrors: string[] = [];
const virtualConsole = new VirtualConsole();
virtualConsole.on('jsdomError', error => { jsdomErrors.push(error.message); });
const dom = new JSDOM('<!doctype html><html lang="en"><head><title>auth</title></head><body><div id="root"></div></body></html>', { url: 'http://localhost/app/signup', virtualConsole });
const globals: Record<string, object> = {
  window: dom.window, document: dom.window.document, navigator: dom.window.navigator,
  HTMLElement: dom.window.HTMLElement, HTMLInputElement: dom.window.HTMLInputElement, HTMLFormElement: dom.window.HTMLFormElement,
  HTMLButtonElement: dom.window.HTMLButtonElement, Event: dom.window.Event, KeyboardEvent: dom.window.KeyboardEvent,
  MouseEvent: dom.window.MouseEvent, Node: dom.window.Node, FormData: dom.window.FormData,
  sessionStorage: dom.window.sessionStorage, localStorage: dom.window.localStorage,
};
for (const [name, value] of Object.entries(globals)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true, writable: true });

// The API: the word bank answers with `bank` (or fails); every request is logged.
type BankRow = { id: string; word: string; level: string; gloss: string; part_of_speech: string; example_fr: string; example_en: string };
let bank: BankRow[] | null = null;
const requests: string[] = [];
async function fakeFetch(input: string | URL | Request): Promise<Response> {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  requests.push(url);
  if (url.includes('/api/content/v1/vocab-words') && bank) return new Response(JSON.stringify({ level: 'B2', words: bank }), { status: 200, headers: { 'content-type': 'application/json' } });
  return new Response(JSON.stringify({ error: 'offline' }), { status: 500, headers: { 'content-type': 'application/json' } });
}
Object.defineProperty(globalThis, 'fetch', { value: fakeFetch, configurable: true, writable: true });

// react-dom and the screen read DOM globals when they load.
const { createRoot } = await import('react-dom/client');
const { AuthScreen } = await import('./Auth');

const container = document.getElementById('root');
assert.ok(container, 'root');
const root = createRoot(container);
let submissions: FormData[] = [];
let mounts = 0;
async function mount(mode: AuthMode) {
  submissions = [];
  await act(async () => {
    root.render(<React.Fragment key={`${mode}-${++mounts}`}><AuthScreen mode={mode} onModeChange={() => {}} loading={false} error="" onPasswordReset={() => {}}
      onSubmit={event => { event.preventDefault(); submissions.push(new FormData(event.currentTarget)); }} /></React.Fragment>);
  });
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
}
function input(label: string): HTMLInputElement {
  const found = Array.from(document.querySelectorAll('label')).find(node => node.textContent?.trim() === label);
  assert.ok(found, `label ${label}`);
  const control = found.htmlFor ? document.getElementById(found.htmlFor) : found.querySelector('input');
  assert.ok(control instanceof HTMLInputElement, `input for ${label}`);
  return control;
}
async function type(label: string, value: string) {
  const field = input(label);
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  await act(async () => { setter?.call(field, value); field.dispatchEvent(new Event('input', { bubbles: true })); });
}
async function submit() {
  const form = document.querySelector('form');
  assert.ok(form, 'form');
  await act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
}
const errorText = () => document.querySelector('.error-message')?.textContent ?? '';

// Sign up: an 8-character lowercase password is enough; no confirm field.
await mount('signup');
assert.equal(document.querySelectorAll('input[type="password"]').length, 1, 'sign up has one password field');
await type('First name', 'Ana');
await type('Last name', 'Roy');
await type('Email', 'ana@example.com');
await type('Password', 'abcdefgh');
await submit();
assert.equal(submissions.length, 1, 'an 8-character lowercase password reaches onSubmit');
assert.equal(submissions[0].get('password'), 'abcdefgh');
assert.equal(submissions[0].get('first_name'), 'Ana');
assert.equal(submissions[0].get('dialect_variant'), 'both', 'the accent picker submits with the form');
assert.equal(errorText(), '');

// Sign up: 7 characters is stopped before onSubmit, with a message.
await type('Password', 'abcdefg');
await submit();
assert.equal(submissions.length, 1, 'a 7-character password never reaches onSubmit');
assert.match(errorText(), /at least 8 characters/);

// Log in: any password goes to the server, which owns the check.
await mount('login');
await type('Email', 'ana@example.com');
await type('Password', 'short');
await submit();
assert.equal(submissions.length, 1, 'log in submits whatever password was typed');
assert.ok(document.querySelector('[lang="fr"]')?.textContent?.includes('Bon retour'), 'the French heading is marked French');

// Reset: mismatched passwords are stopped before the API.
await mount('reset');
await type('New password', 'abcdefgh');
await type('Confirm new password', 'abcdefgx');
requests.length = 0;
await submit();
assert.match(errorText(), /do not match/, 'reset rejects a mismatched confirmation');
assert.ok(!requests.some(url => url.includes('/api/auth/reset-password')), 'no reset request is sent');

// Mot du jour: the bank's word for today, else the board's word.
const word = () => document.querySelector('.v2-word-of-day__word')?.textContent;
bank = null;
await mount('login');
assert.equal(word(), 'la flânerie', 'the board word shows when the bank fails');
bank = [{ id: 'w1', word: 'davantage', level: 'B2', gloss: 'more', part_of_speech: 'adverb', example_fr: 'Lis davantage.', example_en: 'Read more.' }];
await mount('signup');
assert.equal(word(), 'davantage', 'the bank word shows when the bank answers');
assert.ok(requests.some(url => url.includes('/api/content/v1/vocab-words?level=B2')), 'the B2 bank is requested');

await act(async () => { root.unmount(); });
assert.deepEqual(jsdomErrors, [], 'no jsdom errors');
console.log('auth-screen behaviour tests passed');
