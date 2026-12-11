// FRA-282: the dead-CSS finder's rules (scripts/find-dead-css.mjs).
import assert from 'node:assert/strict';
import { classUsed, findDead, unreadTokens, usage } from './find-dead-css.mjs';

const source = [
  '<div className="card used-a">',
  'className={`heat-cell l${level}`}',
  'className={`v2-tag--${tone}`}',
  "const c = 'tone-' + tone;",
].join('\n');
const use = usage(source);
assert.ok(classUsed('used-a', use));
assert.ok(classUsed('l3', use), 'l${n} builds l0, l1, …');
assert.ok(!classUsed('label', use), 'a bare prefix only builds digits');
assert.ok(classUsed('v2-tag--coral', use), 'dashed template prefixes build anything');
assert.ok(classUsed('tone-warm', use), "'tone-' + x builds anything");
assert.ok(!classUsed('gone', use));

const css = `:root { --used: 1px; --unused: 2px; }
.card { padding: var(--used); }
.gone { color: red; }
.card .gone, .card .used-a { margin: 0; }
.card:not(.gone) { gap: 1px; }
.card:not(:is(.gone)) { gap: 4px; }
.card:not(:where(.gone)) { gap: 5px; }
.card:not(:is(.gone, .gone-too)) { gap: 6px; }
:is(.gone, .card) .used-a { gap: 2px; }
:is(.gone, .gone-too) .used-a { gap: 3px; }
@media (max-width: 600px) { .gone { color: blue; } .card { color: green; } }
.heat-cell.l2 { background: teal; }
@keyframes spin { from { opacity: 0; } }`;
const { dead, trimmed } = findDead(css, use);
assert.deepEqual(dead.map(b => b.selector), ['.gone', ':is(.gone, .gone-too) .used-a', '.gone']);
assert.deepEqual(trimmed.map(b => [b.gone, b.keep]), [[['.card .gone'], ['.card .used-a']]]);
// :is()/:where() inside :not() is a negation, not a requirement: these match
// every `.card` even though `.gone` / `.gone-too` are unused, so none is dead.
assert.deepEqual(findDead('.card:not(:is(.gone)) { color: red; }', use).dead, []);
assert.deepEqual(findDead('.card:not(:where(.gone)) { color: red; }', use).dead, []);
assert.deepEqual(findDead('.card:not(:is(.gone, .gone-too)) { color: red; }', use).dead, []);
assert.deepEqual(findDead('.card:is(.gone, .gone-too) { color: red; }', use).dead.length, 1);
assert.deepEqual(unreadTokens(css, source), ['--unused']);
console.log('find-dead-css: ok (tokens, template prefixes, :not, :is, :not(:is/:where), @media, trimmed lists, unread tokens)');
