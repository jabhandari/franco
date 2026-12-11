// Tests for scripts/check-classname-baseline.mjs (FRA-240).
import assert from 'node:assert/strict';
import { countClassNames, compareCounts, lowerBaseline, countTree } from './check-classname-baseline.mjs';
import { readFileSync } from 'node:fs';

// Counts className attributes on any element via the AST; strings, comments
// and other props don't count.
const code = `import { Box, Text } from './ui';
// className="in a comment"
const label = 'className="in a string"';
export const V = () => <Box className="a"><Text className={label}>x</Text><Box tone="plain" /></Box>;
`;
assert.equal(countClassNames(code, 'src/views/V.tsx'), 2);
assert.equal(countClassNames('const n = <number>JSON.parse("1"); export default n;', 'src/x.ts'), 0);

const baseline = { 'src/views/A.tsx': 3, 'src/views/B.tsx': 2, 'src/views/Gone.tsx': 1 };

// Up: a file above its baseline fails and is named.
assert.deepEqual(compareCounts({ 'src/views/A.tsx': 4, 'src/views/B.tsx': 2, 'src/views/Gone.tsx': 1 }, baseline).increased,
  [{ file: 'src/views/A.tsx', count: 4, allowed: 3 }]);

// New file: starts at 0, so any className fails.
assert.deepEqual(compareCounts({ ...baseline, 'src/views/New.tsx': 1 }, baseline).increased,
  [{ file: 'src/views/New.tsx', count: 1, allowed: 0 }]);

// Down: passes, reported as decreased (including a deleted file).
const down = compareCounts({ 'src/views/A.tsx': 1, 'src/views/B.tsx': 2 }, baseline);
assert.deepEqual(down.increased, []);
assert.deepEqual(down.decreased, [
  { file: 'src/views/A.tsx', count: 1, allowed: 3 },
  { file: 'src/views/Gone.tsx', count: 0, allowed: 1 },
]);

// Update only lowers: decreases are written, increases and new files never are.
assert.deepEqual(lowerBaseline({ 'src/views/A.tsx': 1, 'src/views/B.tsx': 5, 'src/views/New.tsx': 2 }, baseline),
  { 'src/views/A.tsx': 1, 'src/views/B.tsx': 2 });

// The committed baseline matches the tree: nothing above it.
const committed = JSON.parse(readFileSync('scripts/ui-classname-baseline.json', 'utf8'));
assert.deepEqual(compareCounts(countTree(), committed).increased, []);

console.log('classname-baseline tests: ok');
