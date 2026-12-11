import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { viewPaths, viewFromPath, authPaths, authViewFromPath, navigateView, legacyAppPaths, legacyAppTarget, queryCount, dropQueryParam } from '../src/routing.ts';

// A browser-shaped history exercises the real router without mounting React.
const target = new EventTarget();
let url = new URL('https://example.com/app');
const entries = [url.href];
let position = 0;
const update = value => { url = new URL(value, url); };
globalThis.PopStateEvent = Event;
globalThis.window = {
  get location() { return url; },
  dispatchEvent: event => target.dispatchEvent(event),
  history: {
    replaceState(_state, _title, value) { update(value); entries[position] = url.href; },
    pushState(_state, _title, value) { update(value); entries.splice(++position); entries[position] = url.href; },
    back() { if (position) { update(entries[--position]); target.dispatchEvent(new Event('popstate')); } },
  },
};
let currentView;
let currentAuth;
target.addEventListener('popstate', () => { currentView = viewFromPath(url.pathname); currentAuth = authViewFromPath(); });
for (const [view, path] of Object.entries(viewPaths)) {
  assert.ok(path === '/app' || path.startsWith('/app/'));
  assert.equal(viewFromPath(path), view);
  assert.equal(viewFromPath(path + '/'), view);
  if (view !== 'home') assert.equal(viewFromPath(path + '/detail'), view);
  navigateView(view);
  assert.equal(url.pathname, path);
  assert.equal(currentView, view);
}
assert.equal(viewFromPath('/app/racetrack'), 'home');
for (const mode of ['login', 'signup', 'forgot', 'reset', 'verify']) {
  update(authPaths[mode]);
  assert.equal(authViewFromPath(), mode);
  update(authPaths[mode] + '/');
  assert.equal(authViewFromPath(), mode);
}
navigateView('path', false, new URLSearchParams({ level:'B1', topic:'daily life' }));
assert.equal(url.pathname + url.search, '/app/path?level=B1&topic=daily+life');
navigateView('practice');
window.history.back();
assert.equal(currentView, 'path');
window.history.pushState({}, '', authPaths.signup);
window.history.pushState({}, '', authPaths.login);
window.history.back();
assert.equal(currentAuth, 'signup');
const length = entries.length;
navigateView('home', true);
assert.equal(entries.length, length);
assert.equal(url.pathname, '/app');
update('/app/content?level=A1&concept=french-basics&section=theory');
assert.equal(viewFromPath(url.pathname), 'path');
assert.equal(url.pathname + url.search, '/app/path?level=A1&topic=french-basics');

// FRA-245: moved app paths land on the new screens. The query string is kept,
// sub-paths collapse to the new root, and the old URL is replaced, not pushed.
const moved = [
  ['/app/learn?level=B1&topic=daily-life', 'path', '/app/path?level=B1&topic=daily-life'],
  ['/app/learn/', 'path', '/app/path'],
  ['/app/learn/anything?level=A2', 'path', '/app/path?level=A2'],
  ['/app/puzzles', 'play', '/app/play'],
  ['/app/puzzles/', 'play', '/app/play'],
  ['/app/stories', 'library', '/app/library?tab=stories'],
  ['/app/stories?tab=words', 'library', '/app/library?tab=stories'],
  ['/app/words', 'library', '/app/library?tab=words'],
  ['/app/words/?day=3', 'library', '/app/library?day=3&tab=words'],
];
for (const [from, view, to] of moved) {
  window.history.pushState({}, '', '/app/progress');
  window.history.pushState({}, '', from);
  const before = entries.length;
  assert.equal(viewFromPath(url.pathname), view, from);
  assert.equal(url.pathname + url.search, to, from);
  assert.equal(entries.length, before, `${from} replaces its history entry`);
  window.history.back();
  assert.equal(currentView, 'progress', `Back from ${from} returns to the previous screen`);
}
assert.equal(legacyAppTarget('/app/learning', ''), null, 'only exact paths or sub-paths move');
assert.equal(legacyAppTarget('/app/path', '?level=B1'), null);
// public/_redirects mirrors the table, before the SPA fallback.
const redirectRules = (await readFile('public/_redirects', 'utf8')).split('\n').filter(line => line && !line.startsWith('#')).map(line => line.trim().split(/\s+/));
const fallback = redirectRules.findIndex(([from]) => from === '/app/*');
for (const { from, to, tab } of legacyAppPaths) {
  const destination = `${viewPaths[to]}${tab ? `?tab=${tab}` : ''}`;
  for (const source of [from, `${from}/`, `${from}/*`]) {
    const index = redirectRules.findIndex(([path]) => path === source);
    assert.ok(index !== -1 && index < fallback, `${source} redirects before the fallback`);
    assert.deepEqual(redirectRules[index].slice(1), [destination, '301'], source);
  }
}
// FRA-254 deep-link params: invalid values read as null.
assert.equal(queryCount('?pick=20430', 'pick'), 20430);
assert.equal(queryCount('?pick=0', 'pick'), 0);
for (const bad of ['', '?pick=', '?pick=-1', '?pick=1.5', '?pick=abc', '?pick=1e3', '?pick=9999999999999999']) assert.equal(queryCount(bad, 'pick'), null, bad);
navigateView('library', false, new URLSearchParams({ tab: 'stories', story: 'a1-le-chat' }));
const depth = entries.length;
dropQueryParam('story');
assert.equal(url.pathname + url.search, '/app/library?tab=stories');
assert.equal(entries.length, depth, 'dropQueryParam replaces, it does not push');
dropQueryParam('story');
assert.equal(url.pathname + url.search, '/app/library?tab=stories');
navigateView('conversation', false, new URLSearchParams({ story: 'x' }));
dropQueryParam('story');
assert.equal(url.pathname + url.search, '/app/conversation');
// Protect the React wiring, in addition to exercising the router above.
const shell = await readFile('src/main.tsx', 'utf8');
assert.match(shell, /addEventListener\('popstate', onPopState\)/);
assert.match(shell, /setView\(viewFromPath\(window.location.pathname\)\); setAuthMode\(authViewFromPath\(\)\)/);
console.log('PASS: all /app views/auth modes, race boundaries, navigate, replace, popstate/back, query strings, legacy content, FRA-245 moved paths and _redirects mirror, FRA-254 deep-link params');
