// FRA-282: find rules in src/styles.css whose selectors can no longer match.
//
// A class is "used" when its name appears as a whole token anywhere in the
// app's source (src/, index.html, app.html, public/, scripts that build the
// static pages, server/ for server-rendered markup), or when a template
// literal builds it (`v2-tag--${tone}` keeps every `v2-tag--*` alive).
// A selector is dead when it names at least one unused class. A rule is dead
// when every selector in its list is dead. Rules inside @media/@supports are
// checked the same way; @font-face, @keyframes and :root rules are skipped.
//
//   node scripts/find-dead-css.mjs            report dead rules (exit 0)
//   node scripts/find-dead-css.mjs --check    exit 1 when any rule is dead
//   node scripts/find-dead-css.mjs --prune    rewrite src/styles.css without them
//   node scripts/find-dead-css.mjs --tokens   also report custom properties nothing reads
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const CSS_FILE = join(ROOT, 'src/styles.css');
const SOURCE_DIRS = ['src', 'public', 'server', 'shared', 'scripts', 'content', 'supabase', 'schemas'];
const SOURCE_FILES = ['index.html', 'app.html'];
const SOURCE_EXT = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.html', '.json', '.md']);
const SKIP = new Set(['node_modules', 'dist', 'previews', 'evidence', 'screenshots']);

function walk(dir, out = []) {
  let entries;
  try { entries = readdirSync(dir); } catch { return out; }
  for (const name of entries) {
    if (SKIP.has(name)) continue;
    const path = join(dir, name);
    const stat = statSync(path);
    if (stat.isDirectory()) walk(path, out);
    else if (SOURCE_EXT.has(extname(name)) && !path.endsWith('find-dead-css.mjs') && stat.size < 2_000_000) out.push(path);
  }
  return out;
}

export function sourceText() {
  const files = [...SOURCE_DIRS.flatMap(dir => walk(join(ROOT, dir))), ...SOURCE_FILES.map(file => join(ROOT, file))];
  return files.map(file => { try { return readFileSync(file, 'utf8'); } catch { return ''; } }).join('\n');
}

// Whole-token class names in the source, and prefixes built by templates or concatenation.
export function usage(text) {
  const tokens = new Set(text.match(/[A-Za-z_][\w-]*/g) ?? []);
  const prefixes = new Set();
  // `l${level}`, `tone-${tone}`, 'tone-' + tone: everything the prefix can build stays alive.
  for (const match of text.matchAll(/([A-Za-z_][\w-]*)(?:\$\{|['"`]\s*\+)/g)) prefixes.add(match[1]);
  return { tokens, prefixes };
}

export function classUsed(name, { tokens, prefixes }) {
  if (tokens.has(name)) return true;
  for (const prefix of prefixes) {
    if (!name.startsWith(prefix) || name === prefix) continue;
    // `tone-${x}` builds any `tone-*`; a bare `l${n}` only builds `l0`, `l1`, …
    if (/[-_]$/.test(prefix) || /^\d+$/.test(name.slice(prefix.length))) return true;
  }
  return false;
}

// Split top-level CSS into blocks: { start, end, selector, body, atrule }.
export function blocks(css) {
  const out = [];
  let i = 0;
  const skipComment = () => { if (css.startsWith('/*', i)) { const end = css.indexOf('*/', i + 2); i = end < 0 ? css.length : end + 2; return true; } return false; };
  function parse(depth, parentAt) {
    while (i < css.length) {
      if (skipComment()) continue;
      if (/\s/.test(css[i])) { i++; continue; }
      if (css[i] === '}') { i++; return; }
      const start = i;
      let header = '';
      while (i < css.length && css[i] !== '{' && css[i] !== ';' && css[i] !== '}') {
        if (css.startsWith('/*', i)) { skipComment(); continue; }
        header += css[i++];
      }
      if (css[i] === ';') { i++; continue; }
      if (css[i] === '}') continue;
      i++; // {
      header = header.trim();
      if (header.startsWith('@media') || header.startsWith('@supports') || header.startsWith('@layer') || header.startsWith('@container')) {
        parse(depth + 1, header);
        continue;
      }
      // Find the matching }.
      let level = 1;
      const bodyStart = i;
      while (i < css.length && level > 0) {
        if (css.startsWith('/*', i)) { skipComment(); continue; }
        if (css[i] === '{') level++;
        else if (css[i] === '}') level--;
        i++;
      }
      out.push({ start, end: i, selector: header, body: css.slice(bodyStart, i - 1), atrule: parentAt, skip: header.startsWith('@') });
    }
  }
  parse(0, null);
  return out;
}

function splitSelectors(selector) {
  const parts = [];
  let depth = 0, current = '';
  for (const ch of selector) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { parts.push(current.trim()); current = ''; } else current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

// Classes inside :not() are never required to exist — a negation is not a
// requirement — so strip negations before scanning for required classes or
// :is()/:where() alternatives. (:is()/:where() nested in :not() must not be
// read as a positive requirement: `.card:not(:is(.gone))` matches every
// `.card` even when `.gone` is unused.)
function stripNot(selector) {
  return selector.replace(/:not\((?:[^()]|\([^()]*\))*\)/g, '');
}

// Classes a selector requires. Classes inside :not() are not required to exist.
export function requiredClasses(selector) {
  const stripped = stripNot(selector);
  // :is()/:where() lists: the selector needs only one alternative; treat each as optional unless all are unused.
  return [...stripped.replace(/:(?:is|where)\((?:[^()]|\([^()]*\))*\)/g, '').matchAll(/\.(-?[A-Za-z_][\w-]*)/g)].map(m => m[1]);
}

function isListDead(list, use) {
  const alternatives = splitSelectors(list);
  return alternatives.every(alt => alternativeDead(alt, use));
}
function alternativeDead(alt, use) {
  if (requiredClasses(alt).some(name => !classUsed(name, use))) return true;
  // Scan the negation-stripped selector: :is()/:where() inside :not() is a
  // negation, not a list of alternatives the rule needs.
  for (const m of stripNot(alt).matchAll(/:(?:is|where)\(((?:[^()]|\([^()]*\))*)\)/g)) if (isListDead(m[1], use)) return true;
  return false;
}

export function deadSelectors(selector, use) {
  return splitSelectors(selector).filter(alt => alternativeDead(alt, use));
}

export function findDead(css, use) {
  const dead = [];
  const trimmed = [];
  for (const block of blocks(css)) {
    if (block.skip || block.selector === ':root' || !block.selector.includes('.')) continue;
    const all = splitSelectors(block.selector);
    const gone = deadSelectors(block.selector, use);
    if (gone.length === all.length) dead.push(block);
    else if (gone.length) trimmed.push({ ...block, keep: all.filter(s => !gone.includes(s)), gone });
  }
  return { dead, trimmed };
}

export function unreadTokens(css, text) {
  const defined = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]));
  const reads = new Set([...css.matchAll(/var\(\s*(--[\w-]+)/g), ...text.matchAll(/(--[\w-]+)/g)].map(m => m[1]));
  return [...defined].filter(token => !reads.has(token)).sort();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const css = readFileSync(CSS_FILE, 'utf8');
  const text = sourceText();
  const use = usage(text);
  const { dead, trimmed } = findDead(css, use);
  const args = process.argv.slice(2);
  if (args.includes('--prune')) {
    let next = css;
    const edits = [...dead.map(b => ({ ...b, replacement: '' })), ...trimmed.map(b => ({ ...b, replacement: `${b.keep.join(', ')} {${b.body}}` }))]
      .sort((a, b) => b.start - a.start);
    for (const edit of edits) next = next.slice(0, edit.start) + edit.replacement + next.slice(edit.end);
    next = next.replace(/@media[^{]+\{\s*\}/g, '').replace(/\n{3,}/g, '\n\n');
    writeFileSync(CSS_FILE, next);
    console.log(`Pruned ${dead.length} dead rules and ${trimmed.length} dead selectors from shared rules.`);
  } else {
    for (const block of dead) console.log(`dead  ${block.atrule ? `[${block.atrule}] ` : ''}${block.selector.slice(0, 160)}`);
    for (const block of trimmed) console.log(`trim  ${block.gone.join(', ').slice(0, 160)}`);
    console.log(`${dead.length} dead rules, ${trimmed.length} rules with dead selectors.`);
  }
  if (args.includes('--tokens')) {
    const tokens = unreadTokens(readFileSync(CSS_FILE, 'utf8'), text.replace(readFileSync(CSS_FILE, 'utf8'), ''));
    console.log(`${tokens.length} custom properties nothing reads:${tokens.length ? `\n  ${tokens.join('\n  ')}` : ''}`);
  }
  if (args.includes('--check') && (dead.length || trimmed.length)) process.exitCode = 1;
}
