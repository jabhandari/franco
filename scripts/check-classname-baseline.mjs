// FRA-240 className ratchet.
// Callers outside src/components/ui/ still pass className to the primitives
// (Box, Text, TextInput) to carry legacy styles.css hooks. This check freezes
// each file's count of JSX `className` attributes at a committed baseline:
// a file may go down, never up, and new files start at 0. Migration tickets
// lower the baseline as screens move to semantic components.
//
// Usage:
//   node scripts/check-classname-baseline.mjs                    check (exit 1 on any increase)
//   node scripts/check-classname-baseline.mjs --update-baseline  lower the baseline to today's counts
//   (npm run lint:ui -- --update-baseline passes the flag through)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { collectFiles, parserPlugins } from './lint-ui-boundary.mjs';

const require = createRequire(import.meta.url);
const { parse } = require('@babel/parser');

export const BASELINE_FILE = join('scripts', 'ui-classname-baseline.json');

// Counts JSX attributes named className on any element, via the AST.
export function countClassNames(code, file) {
  const ast = parse(code, { sourceType: 'module', plugins: parserPlugins(file) });
  let count = 0;
  const stack = [ast];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (node.type === 'JSXAttribute' && node.name?.type === 'JSXIdentifier' && node.name.name === 'className') count += 1;
    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'range' || key === 'leadingComments' || key === 'trailingComments') continue;
      const child = node[key];
      if (Array.isArray(child)) {
        for (const item of child) if (item?.type) stack.push(item);
      } else if (child?.type) {
        stack.push(child);
      }
    }
  }
  return count;
}

// counts and baseline map repo-relative paths to counts. Files absent from
// the baseline are new and allowed 0.
export function compareCounts(counts, baseline) {
  const increased = [];
  const decreased = [];
  for (const [file, count] of Object.entries(counts)) {
    const allowed = baseline[file] ?? 0;
    if (count > allowed) increased.push({ file, count, allowed });
    else if (count < allowed) decreased.push({ file, count, allowed });
  }
  for (const [file, allowed] of Object.entries(baseline)) {
    if (!(file in counts) && allowed > 0) decreased.push({ file, count: 0, allowed });
  }
  const byFile = (a, b) => a.file.localeCompare(b.file);
  return { increased: increased.sort(byFile), decreased: decreased.sort(byFile) };
}

// The baseline only ever moves down: each file keeps min(baseline, count);
// files at 0 and deleted files drop out. Increases are never written.
export function lowerBaseline(counts, baseline) {
  const next = {};
  for (const [file, allowed] of Object.entries(baseline)) {
    const count = counts[file] ?? 0;
    const value = Math.min(allowed, count);
    if (value > 0) next[file] = value;
  }
  return Object.fromEntries(Object.entries(next).sort(([a], [b]) => a.localeCompare(b)));
}

export function countTree(root = process.cwd()) {
  const src = join(root, 'src');
  const counts = {};
  for (const file of collectFiles(src, join(src, 'components', 'ui'))) {
    const count = countClassNames(readFileSync(file, 'utf8'), file);
    if (count > 0) counts[relative(root, file)] = count;
  }
  return counts;
}

function readBaseline(path) {
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
}

function writeBaseline(path, baseline) {
  writeFileSync(path, JSON.stringify(baseline, null, 2) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = join(process.cwd(), BASELINE_FILE);
  const counts = countTree();
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  const args = process.argv.slice(2);

  if (args.includes('--init-baseline')) {
    // One-time seeding only: refuses to overwrite an existing baseline.
    if (existsSync(path)) {
      console.error(`${BASELINE_FILE} already exists; use --update-baseline (it only lowers counts).`);
      process.exit(1);
    }
    writeBaseline(path, counts);
    console.log(`Wrote ${BASELINE_FILE}: ${total} className uses in ${Object.keys(counts).length} files.`);
    process.exit(0);
  }

  const baseline = readBaseline(path);
  const { increased, decreased } = compareCounts(counts, baseline);

  if (increased.length) {
    console.error(`className ratchet: ${increased.length} file(s) went up. Use a semantic prop on a library component instead (FRA-16).`);
    for (const { file, count, allowed } of increased) console.error(`  ${file}: ${count} className (baseline ${allowed})`);
    process.exit(1);
  }

  if (args.includes('--update-baseline')) {
    const next = lowerBaseline(counts, baseline);
    writeBaseline(path, next);
    const nextTotal = Object.values(next).reduce((sum, n) => sum + n, 0);
    console.log(`className baseline lowered: ${Object.values(baseline).reduce((s, n) => s + n, 0)} → ${nextTotal}.`);
    process.exit(0);
  }

  if (decreased.length) {
    console.log(`className ratchet: ${decreased.length} file(s) went down. Run \`npm run lint:ui -- --update-baseline\` to lock it in:`);
    for (const { file, count, allowed } of decreased) console.log(`  ${file}: ${count} (baseline ${allowed})`);
  }
  console.log(`className ratchet OK: ${total} className uses outside src/components/ui/, none above baseline.`);
}
