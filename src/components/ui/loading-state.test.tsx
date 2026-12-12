// Loading states (FRA-299): PageSkeleton is the one content loader, the boot
// screen is the shell's shape, and lists that load after their panel keep a
// loaded flag so they never claim to be empty before the first answer.
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { LoadingScreen, PageSkeleton, RequestStatus, type SkeletonLayout } from './LoadingState';
import { NotebookPreview } from './NotebookPreview';

const html = (node: React.ReactElement): string => renderToStaticMarkup(node);
const count = (text: string, pattern: RegExp) => (text.match(pattern) ?? []).length;

// Every layout: one labelled busy region, decorative shapes hidden.
const layouts: SkeletonLayout[] = ['cards', 'list', 'topics', 'levels', 'skills', 'recommendations', 'rows', 'chips'];
for (const layout of layouts) {
  const markup = html(<PageSkeleton label="Loading things…" layout={layout} count={3} />);
  assert.match(markup, new RegExp(`^<section class="loading-page loading-page-${layout}" role="status" aria-label="Loading things…" aria-busy="true">`), layout);
  assert.match(markup, /<div aria-hidden="true" class="loading-grid">/, layout);
}
// Rows and chips draw bars, not cards; the rest draw cards.
const rows = html(<PageSkeleton label="Rows" layout="rows" count={4} />);
assert.equal(count(rows, /class="loading-row"/g), 4);
assert.doesNotMatch(rows, /loading-card/);
const chips = html(<PageSkeleton label="Chips" layout="chips" count={8} />);
assert.equal(count(chips, /class="loading-chip"/g), 8);
assert.doesNotMatch(chips, /loading-card/);
assert.equal(count(html(<PageSkeleton label="Cards" count={2} />), /class="loading-card"/g), 2);

// Boot: the shell's shape, one status region, the nav and bars hidden.
const boot = html(<LoadingScreen />);
assert.match(boot, /^<div class="app-shell"><aside class="v2-app-nav" aria-hidden="true">/);
assert.match(boot, /<span class="v2-app-nav__mark">fr<\/span><span class="v2-app-nav__name">Franco<\/span>/);
assert.match(boot, /<main class="main-content">/);
assert.match(boot, /<span class="v2-tab-bar" aria-hidden="true">/);
assert.equal(count(boot, /role="status"/g), 1);
assert.match(boot, /aria-label="Loading your account…"/);
assert.doesNotMatch(boot, /auth-card|loading-spinner/);

// NotebookPreview while the first sync runs: reserved rows, never "Nothing saved yet".
const pending = html(<NotebookPreview items={[]} loading action={{ label: 'Open notebook →', href: '/n' }} />);
assert.doesNotMatch(pending, /Nothing saved yet/);
assert.equal(count(pending, /class="loading-row"/g), 3);
assert.match(pending, /aria-label="Loading your notebook…"/);
// Saved rows already known (this device's old notebook) show at once.
const known = html(<NotebookPreview items={[{ id: 'n1', term: 'la clé', gloss: 'the key' }]} loading action={{ label: 'Open notebook (1) →', href: '/n' }} />);
assert.doesNotMatch(known, /loading-row/);
assert.match(known, /la clé/);

// useNotebook: `loaded` turns true once the first sync answers, success or not.
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost/app/library' });
const globals: Record<string, object> = { window: dom.window, document: dom.window.document, navigator: dom.window.navigator, localStorage: dom.window.localStorage };
for (const [name, value] of Object.entries(globals)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true, writable: true });
type Pending = { url: string; resolve: (response: Response) => void };
const requests: Pending[] = [];
Object.defineProperty(globalThis, 'fetch', {
  configurable: true, writable: true,
  value: (url: string) => new Promise<Response>(resolve => { requests.push({ url, resolve }); }),
});
const json = (value: object, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });

const { NotebookProvider, useSharedNotebook } = await import('../../hooks/useNotebook');
const { createRoot } = await import('react-dom/client');
type Seen = { loaded: boolean; entries: number; error: string };
const seen: Seen[] = [];
function Probe() {
  const notebook = useSharedNotebook();
  seen.push({ loaded: notebook.loaded, entries: notebook.entries.length, error: notebook.error });
  return null;
}
const settle = async () => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); }); };
const latest = (): Seen => { const last = seen.at(-1); assert.ok(last); return last; };
const container = document.getElementById('root');
assert.ok(container);

const ok = createRoot(container);
await act(async () => { ok.render(<NotebookProvider userId="u1" token="t1"><Probe /></NotebookProvider>); });
assert.equal(latest().loaded, false, 'Not loaded before the server answers');
assert.equal(latest().entries, 0);
const first = requests.shift();
assert.ok(first && first.url.endsWith('/api/me/notebook'));
await act(async () => { first.resolve(json({ entries: [] })); });
await settle();
assert.equal(latest().loaded, true, 'Loaded once the list answers, even when empty');
assert.equal(latest().error, '');
await act(async () => { ok.unmount(); });

const failing = createRoot(container);
seen.length = 0;
await act(async () => { failing.render(<NotebookProvider userId="u2" token="t2"><Probe /></NotebookProvider>); });
assert.equal(latest().loaded, false);
const second = requests.shift();
assert.ok(second);
await act(async () => { second.resolve(json({ error: 'Unavailable' }, 503)); });
await settle();
assert.equal(latest().loaded, true, 'A failed first sync still ends the loading state');
assert.match(latest().error, /could not be loaded/);
await act(async () => { failing.unmount(); });
dom.window.close();

// RequestStatus (FRA-320): a failed request offers Retry as a small secondary
// Button; quiet and in-flight states show no button.
assert.match(html(<RequestStatus label="Topics" error="Network error" onRetry={() => undefined} />), /<p role="alert">Topics: Network error<\/p><button type="button" class="v2-button v2-button--secondary v2-button--sm">Retry<\/button>/);
assert.doesNotMatch(html(<RequestStatus label="Topics" refreshing onRetry={() => undefined} />), /<button/);

console.log('Loading states: skeleton layouts, boot shell, notebook preview and notebook loaded flag passed.');
