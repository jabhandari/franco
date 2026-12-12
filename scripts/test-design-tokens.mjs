// FRA-241: the v2 tokens in src/styles.css match the catalog
// (docs/design-system.md → Tokens), dark overrides are paint only, and every
// dark text colour keeps 4.5:1 on the dark surfaces.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const postcss = require('postcss');

const css = readFileSync('src/styles.css', 'utf8');
const catalog = readFileSync('docs/design-system.md', 'utf8');
const sheet = postcss.parse(css);

function declsOf(selector, insideMedia = null) {
  const out = {};
  sheet.walkRules(rule => {
    if (rule.selector !== selector) return;
    const media = rule.parent?.type === 'atrule' ? rule.parent.params : null;
    if (media !== insideMedia) return;
    rule.walkDecls(/^--/, decl => { out[decl.prop] = decl.value.toLowerCase(); });
  });
  return out;
}

const root = declsOf(':root');
const dark = declsOf('html:not([data-theme="light"])');
const noJsLight = declsOf('html:not([data-theme])', '(prefers-color-scheme: light)');

// Colour rows: | `--color-x` | `#LIGHT` | `#DARK…` or same | use |
const colours = [...catalog.matchAll(/^\| `(--color-[a-z-]+)` \| `(#[0-9A-F]{6})` \| ([^|]+) \|/gm)]
  .map(([, name, light, darkCell]) => ({ name, light: light.toLowerCase(), dark: darkCell.trim() === 'same' ? null : darkCell.match(/#[0-9A-F]{6}/)[0].toLowerCase() }));
assert.ok(colours.length >= 15, `expected the catalog colour rows, found ${colours.length}`);

for (const { name, light, dark: darkValue } of colours) {
  assert.equal(root[name], light, `${name} in :root`);
  if (darkValue) {
    // --color-navy's dark text value is the first hex in its cell.
    assert.equal(dark[name], darkValue, `${name} in the dark block`);
    assert.equal(noJsLight[name], light, `${name} reset in the no-JS light fallback`);
  } else {
    assert.equal(dark[name], undefined, `${name} must not change in dark`);
  }
}

// Geometry and type tokens.
const fixed = {
  '--radius-sm': '10px', '--radius-md': '12px', '--radius-lg': '14px', '--radius-pill': '999px',
  '--text-xs': '12px', '--text-sm': '13px', '--text-md': '14px', '--text-base': '15px',
  '--text-lg': '18px', '--text-xl': '22px', '--text-2xl': '28px', '--text-3xl': '34px',
  '--text-display': 'clamp(40px, 6vw, 76px)',
};
for (const [name, value] of Object.entries(fixed)) assert.equal(root[name], value, `${name} in :root`);
assert.match(root['--font-display'], /^"bricolage grotesque variable"/);
assert.match(root['--font-body'], /^"inter variable"/);

// Dark and no-JS blocks are paint only: colour tokens and nothing else.
for (const [label, block] of [['dark', dark], ['no-JS light', noJsLight]]) {
  for (const name of Object.keys(block)) {
    assert.match(name, /^--(color-|shadow-)/, `${label} block defines geometry or type token ${name}`);
  }
}

// FRA-320: the --legacy-color-* tokens are gone from every block and from every rule.
for (const block of [root, dark, noJsLight]) assert.ok(!Object.keys(block).some(name => name.startsWith('--legacy-')));
assert.doesNotMatch(css, /--legacy-color-/);

// Contrast: dark text colours on dark surfaces.
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
for (const text of ['--color-ink', '--color-navy', '--color-slate', '--color-muted', '--color-primary', '--color-primary-strong', '--color-ember']) {
  for (const surface of ['--color-surface', '--color-surface-subtle', '--color-tint', '--color-coral-soft']) {
    const ratio = contrast(dark[text], dark[surface]);
    assert.ok(ratio >= 4.5, `${text} on ${surface} in dark is ${ratio.toFixed(2)}:1`);
  }
}

// Every @font-face file exists and is woff2.
const fontFiles = [...css.matchAll(/url\("\.\/(assets\/fonts\/[^"]+)"\)/g)].map(m => `src/${m[1]}`);
assert.equal(fontFiles.length, 4);
for (const file of fontFiles) {
  assert.ok(existsSync(file), `missing ${file}`);
  assert.equal(readFileSync(file).subarray(0, 4).toString('latin1'), 'wOF2', `${file} is not woff2`);
}
assert.ok(existsSync('src/assets/fonts/LICENSE-Inter.txt') && existsSync('src/assets/fonts/LICENSE-BricolageGrotesque.txt'));

console.log(`design tokens: ok (${colours.length} colours, ${Object.keys(fixed).length} geometry/type, dark paint-only, contrast ≥ 4.5:1, ${fontFiles.length} font files)`);
