// AppNav (FRA-245): real links with aria-current, in-app navigation on plain
// clicks only, the phone tab bar's subset, profile/theme/log-out controls,
// and axe on the whole shell navigation.
import assert from 'node:assert/strict';
import { JSDOM, VirtualConsole } from 'jsdom';
import React, { act } from 'react';
import { BookOpen, Gamepad2, GraduationCap, Sunrise } from 'lucide-react';
// Direct import: the barrel also exports components that load the API client.
import { AppNav } from './AppNav';
import type { AppNavItem } from './AppNav';

// jsdom reports a link's own navigation as "not implemented": counted, since
// modified clicks must reach it. axe's canvas probe is expected too.
const jsdomErrors: string[] = [];
let documentNavigations = 0;
const virtualConsole = new VirtualConsole();
virtualConsole.on('jsdomError', error => {
  if (/Not implemented: navigation to another Document/.test(error.message)) documentNavigations++;
  else if (!/Not implemented: HTMLCanvasElement/.test(error.message)) jsdomErrors.push(error.message);
});
const dom = new JSDOM('<!doctype html><html lang="en"><head><title>nav</title></head><body><div id="shell"></div></body></html>', { url: 'http://localhost/app', virtualConsole });
const globals: Record<string, object> = {
  window: dom.window, document: dom.window.document, navigator: dom.window.navigator,
  HTMLElement: dom.window.HTMLElement, MouseEvent: dom.window.MouseEvent, Node: dom.window.Node,
};
for (const [name, value] of Object.entries(globals)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true, writable: true });
const { createRoot } = await import('react-dom/client');

const items: AppNavItem[] = [
  { id: 'home', label: 'Today', icon: Sunrise, href: '/app', phone: true },
  { id: 'practice', label: 'Practice', icon: BookOpen, href: '/app/practice', phone: true },
  { id: 'play', label: 'Play', icon: Gamepad2, href: '/app/play', phone: true },
  { id: 'exam', label: 'Exam prep', icon: GraduationCap, href: '/app/exam', phone: false },
];
const calls: string[] = [];
const shell = document.getElementById('shell');
assert.ok(shell);
const root = createRoot(shell);
const render = async (theme: 'light' | 'dark', activeId: string | null, profileActive = false) => {
  await act(async () => {
    root.render(
      <AppNav items={items} activeId={activeId} onNavigate={id => calls.push(`nav:${id}`)} homeHref="/app"
        user={{ name: 'Élodie', level: 'B1' }} profileHref="/app/profile" profileActive={profileActive}
        theme={theme} onToggleTheme={() => calls.push('theme')} onLogout={() => calls.push('logout')} />,
    );
  });
};
const click = async (target: Element, init: MouseEventInit = {}) => {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init });
  await act(async () => { target.dispatchEvent(event); });
  return event;
};
const linksIn = (label: string) => Array.from(document.querySelectorAll(`nav[aria-label="${label}"] a`));

await render('light', 'practice');

// Sidebar: every item, as links with hrefs; the active one is aria-current.
const main = linksIn('Main navigation');
assert.deepEqual(main.map(link => link.textContent), ['Today', 'Practice', 'Play', 'Exam prep']);
assert.deepEqual(main.map(link => link.getAttribute('href')), ['/app', '/app/practice', '/app/play', '/app/exam']);
assert.deepEqual(main.map(link => link.getAttribute('aria-current')), [null, 'page', null, null]);

// Tab bar: only phone items.
assert.deepEqual(linksIn('Phone navigation').map(link => link.textContent), ['Today', 'Practice', 'Play']);

// A plain click navigates in-app; a modified or middle click keeps the browser's behaviour.
const plain = await click(main[2]);
assert.equal(plain.defaultPrevented, true);
assert.deepEqual(calls.splice(0), ['nav:play']);
for (const init of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { button: 1 }]) {
  const modified = await click(main[2], init);
  assert.equal(modified.defaultPrevented, false, JSON.stringify(init));
}
assert.deepEqual(calls.splice(0), []);

// Brand goes to Today; the profile row opens the profile and names the learner.
await click(document.querySelector('a[href="/app"][aria-label]') ?? main[0]);
const profile = document.querySelector('a[href="/app/profile"]');
assert.ok(profile);
assert.equal(profile.getAttribute('aria-label'), 'Profile: Élodie, level B1');
await click(profile);
assert.deepEqual(calls.splice(0), ['nav:home', 'nav:profile']);

// Theme toggle names the theme it switches to; log out calls back.
const themeButton = document.querySelector('button[aria-label="Switch to dark mode"]');
assert.ok(themeButton);
await click(themeButton);
await click(Array.from(document.querySelectorAll('button')).find(button => button.textContent === 'Log out') ?? themeButton);
assert.deepEqual(calls.splice(0), ['theme', 'logout']);
await render('dark', null, true);
assert.ok(document.querySelector('button[aria-label="Switch to light mode"]'));
assert.equal(linksIn('Main navigation').filter(link => link.getAttribute('aria-current')).length, 0, 'no nav item active outside the primary views');
assert.equal(document.querySelector('a[href="/app/profile"]')?.getAttribute('aria-current'), 'page');

// axe: landmarks, names and link semantics.
const { default: axe } = await import('axe-core');
const results = await axe.run(shell, { rules: { 'color-contrast': { enabled: false } } });
assert.deepEqual(results.violations.map(violation => `${violation.id}: ${violation.nodes.map(node => node.target.join(' ')).join(', ')}`), []);

await act(async () => { root.unmount(); });
assert.deepEqual(jsdomErrors, []);
// jsdom reports these asynchronously, so they're counted at the end: the four
// modified clicks followed their link; no in-app click did.
assert.equal(documentNavigations, 4);
console.log(`app nav tests: ok (axe: ${results.passes.length} rules passed)`);
