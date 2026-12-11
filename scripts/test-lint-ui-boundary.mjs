// Tests for scripts/lint-ui-boundary.mjs (FRA-21, FRA-239).
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lintSource, lintTree, parserPlugins } from './lint-ui-boundary.mjs';

// A <div> in a .tsx view fails, with file, line and column.
const tsxView = `import React from 'react';\ntype P = { title: string };\nexport function View({ title }: P) {\n  return <div>{title}</div>;\n}\n`;
assert.deepEqual(lintSource(tsxView, 'src/views/View.tsx'), ['src/views/View.tsx:4:10: intrinsic <div>']);

// style={} fails in .tsx too.
const styled = `import { Box } from './ui';\nexport const A = () => <Box style={{ color: 'red' }} />;\n`;
assert.deepEqual(lintSource(styled, 'src/views/A.tsx'), ['src/views/A.tsx:2:29: style={} prop']);

// Library components, fragments and member expressions pass.
const clean = `import React from 'react';\nimport { Box, Text } from './ui';\nexport const B = () => <><Box><Text>ok</Text></Box><React.Fragment /></>;\n`;
assert.deepEqual(lintSource(clean, 'src/views/B.tsx'), []);

// A .ts file with an angle-bracket assertion parses (no jsx plugin for .ts).
assert.deepEqual(parserPlugins('src/x.ts'), ['typescript']);
assert.deepEqual(parserPlugins('src/x.tsx'), ['jsx', 'typescript']);
assert.deepEqual(parserPlugins('src/x.jsx'), ['jsx']);
assert.deepEqual(lintSource('const n = <number>JSON.parse("1");\nexport default n;\n', 'src/x.ts'), []);

// Unparsable files are reported, not skipped.
assert.match(lintSource('export const = ;', 'src/broken.tsx')[0], /^src\/broken\.tsx: unparsable/);

// Tree scan: files under src/components/ui are exempt; every extension is counted.
const root = mkdtempSync(join(tmpdir(), 'lint-ui-'));
try {
  mkdirSync(join(root, 'src', 'components', 'ui'), { recursive: true });
  mkdirSync(join(root, 'src', 'views'), { recursive: true });
  writeFileSync(join(root, 'src', 'components', 'ui', 'Box.tsx'), 'export const Box = () => <div />;\n');
  writeFileSync(join(root, 'src', 'views', 'Home.tsx'), 'export const Home = () => <section />;\n');
  writeFileSync(join(root, 'src', 'views', 'Old.jsx'), 'export const Old = () => null;\n');
  writeFileSync(join(root, 'src', 'util.ts'), 'export const x = 1;\n');
  writeFileSync(join(root, 'src', 'notes.md'), '<div>not code</div>\n');
  const result = lintTree(root);
  assert.equal(result.files.length, 3);
  assert.deepEqual(result.counts, { '.jsx': 1, '.ts': 1, '.tsx': 1 });
  assert.deepEqual(result.violations, ['src/views/Home.tsx:1:27: intrinsic <section>']);
} finally {
  rmSync(root, { recursive: true, force: true });
}

// The real repo scans its .tsx files and is clean.
const repo = lintTree();
assert.ok((repo.counts['.tsx'] || 0) > 0, 'expected .tsx files to be scanned');
assert.deepEqual(repo.violations, []);

console.log('lint-ui-boundary tests: ok');
