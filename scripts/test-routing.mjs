import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { viewPaths, viewFromPath, authPaths, authViewFromPath, navigateView } from '../src/routing.ts';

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
navigateView('learn', false, new URLSearchParams({ level:'B1', topic:'daily life' }));
assert.equal(url.pathname + url.search, '/app/learn?level=B1&topic=daily+life');
navigateView('practice');
window.history.back();
assert.equal(currentView, 'learn');
window.history.pushState({}, '', authPaths.signup);
window.history.pushState({}, '', authPaths.login);
window.history.back();
assert.equal(currentAuth, 'signup');
const length = entries.length;
navigateView('home', true);
assert.equal(entries.length, length);
assert.equal(url.pathname, '/app');
update('/app/content?level=A1&concept=french-basics&section=theory');
assert.equal(viewFromPath(url.pathname), 'learn');
assert.equal(url.pathname + url.search, '/app/learn?level=A1&topic=french-basics');
// Protect the React wiring, in addition to exercising the router above.
const shell = await readFile('src/main.tsx', 'utf8');
assert.match(shell, /addEventListener\('popstate', onPopState\)/);
assert.match(shell, /setView\(viewFromPath\(window.location.pathname\)\); setAuthMode\(authViewFromPath\(\)\)/);
console.log('PASS: all /app views/auth modes, race boundaries, navigate, replace, popstate/back, query strings, legacy content');
