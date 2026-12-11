// Keeps docs/design-system.md in step with the UI barrel.
// Fails when a barrel export has no catalog row, or when a live/deprecated
// row names a component the barrel no longer exports. Runs in `npm run lint:ui`.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export function barrelExports(source) {
  const names = new Set();
  for (const match of source.matchAll(/export\s*\{([^}]*)\}\s*from/g)) {
    for (const part of match[1].split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop();
      if (name) names.add(name);
    }
  }
  return names;
}

export function catalogRows(markdown) {
  const rows = new Map();
  for (const line of markdown.split('\n')) {
    const match = line.match(/^\|\s*`([A-Za-z0-9]+)`\s*\|\s*(live|deprecated|planned|build-only)\s*\|/);
    if (match) rows.set(match[1], match[2]);
  }
  return rows;
}

export function catalogProblems(exports, rows, fileExists = () => true) {
  const problems = [];
  for (const name of exports) {
    if (!rows.has(name)) problems.push(`${name} is exported from the UI barrel but has no row in docs/design-system.md`);
    else if (!['live', 'deprecated'].includes(rows.get(name))) problems.push(`${name} is exported but its catalog status is "${rows.get(name)}"; use live or deprecated`);
  }
  for (const [name, status] of rows) {
    if ((status === 'live' || status === 'deprecated') && !exports.has(name)) problems.push(`${name} is ${status} in docs/design-system.md but not exported from the UI barrel`);
    if (status === 'build-only' && !fileExists(name)) problems.push(`${name} is build-only in docs/design-system.md but src/components/ui/${name}.tsx does not exist`);
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const exports = barrelExports(readFileSync(join(root, 'src/components/ui/index.ts'), 'utf8'));
  const rows = catalogRows(readFileSync(join(root, 'docs/design-system.md'), 'utf8'));
  const problems = catalogProblems(exports, rows, name => existsSync(join(root, 'src/components/ui', `${name}.tsx`)));
  if (problems.length) {
    console.error(`UI catalog out of date: ${problems.length}`);
    for (const problem of problems) console.error(`  ${problem}`);
    process.exit(1);
  }
  console.log(`UI catalog OK: ${exports.size} exports catalogued, ${[...rows.values()].filter(s => s === 'planned').length} planned`);
}
