import assert from 'node:assert/strict';
import postcss from 'postcss';
import { grammarCss, guideCss, landingCss } from './landing-css';
const css = landingCss(`
@font-face { font-family: "Inter Variable"; src: url("./assets/fonts/inter.woff2") format("woff2-variations"); }
:root { --font-body: system-ui; }
* { box-sizing: border-box; }
body { margin: 0; }
.app-shell { display: grid; }
.landing h1, .app-title { color: green; }
html:not([data-theme="light"]) h1 { color: cream; }
.landing a:is(:hover, :focus-visible) { color: red; }
.public-header { display: flex; }
.public-footer-inner { display: flex; }
.public-short-answer { display: flex; }
.guide-page { color: blue; }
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
assert.deepEqual(selectors, [':root', '*', 'body', '.landing h1', 'html:not([data-theme="light"]) h1', '.landing a:is(:hover, :focus-visible)', '.public-header', '.public-footer-inner', '.landing-hero']);
assert.match(css, /@media \(max-width: 760px\)/);
assert.doesNotMatch(css, /app-shell|app-title|guide-page|public-short-answer|sidebar|keyframes|min-width|font-face|woff2/);
const guide = guideCss('@font-face { font-family: X; src: url("./a.woff2"); }\n.guide-page { color: red; }\n.app-shell { color: green; }\n@media (min-width: 1px) { .guide-page { color: blue; } .landing-hero { color: pink; } }');
assert.doesNotMatch(guide, /font-face|woff2|app-shell|landing-hero/);
assert.match(guide, /\.guide-page \{ color: red; \}/);
assert.match(guide, /@media \(min-width: 1px\)/);
const shared = '.public-header { color: red; }\n.public-short-answer { color: red; }\n.public-try { color: red; }\n.public-sr { color: red; }\n.grammar-pager { color: red; }\n.guide-page { color: red; }\n.landing-hero { color: red; }';
assert.doesNotMatch(guideCss(shared), /public-try|public-sr|grammar-pager|landing-hero/);
assert.match(guideCss(shared), /\.public-short-answer/);
assert.doesNotMatch(landingCss(shared), /public-short-answer|grammar-pager|guide-page/);
assert.match(landingCss(shared), /\.public-try[\s\S]*\.public-sr/);
assert.doesNotMatch(grammarCss(shared), /landing-hero/);
for (const selector of ['.public-header', '.public-short-answer', '.public-try', '.public-sr', '.grammar-pager', '.guide-page']) assert.ok(grammarCss(shared).includes(`${selector} {`), selector);
console.log('PASS: landing CSS retains resets, tokens, cascade, pseudo selectors, responsive rules and the shared public chrome; drops app and guide rules and @font-face; guide CSS keeps only guide rules, without @font-face; grammar CSS adds grammar and question rules; guides skip the question card');
