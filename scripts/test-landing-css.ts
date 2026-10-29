import assert from 'node:assert/strict';
import postcss from 'postcss';
import { landingCss } from './landing-css';
const css = landingCss(`
:root { --font-body: system-ui; }
* { box-sizing: border-box; }
body { margin: 0; }
.app-shell { display: grid; }
.landing h1, .app-title { color: green; }
html:not([data-theme="light"]) h1 { color: cream; }
.landing a:is(:hover, :focus-visible) { color: red; }
@media (max-width: 760px) {
 .app-shell { display: block; }
 .landing-hero { display: block; }
}
@media (min-width: 2000px) { .sidebar { width: 250px; } }
@keyframes rise-in { from { opacity: 0; } to { opacity: 1; } }
`);
const sheet = postcss.parse(css);
const selectors: string[] = [];
sheet.walkRules(rule => { selectors.push(rule.selector); });
assert.deepEqual(selectors, [':root', '*', 'body', '.landing h1', 'html:not([data-theme="light"]) h1', '.landing a:is(:hover, :focus-visible)', '.landing-hero']);
assert.match(css, /@media \(max-width: 760px\)/);
assert.doesNotMatch(css, /app-shell|app-title|sidebar|keyframes|min-width/);
console.log('PASS: landing CSS retains resets, tokens, cascade, pseudo selectors and responsive rules; drops app rules');
