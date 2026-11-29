// Unit checks for scripts/run-tests.mjs: chain parsing, filtering,
// summary, running commands past a failure, and the package.json
// wiring (npm test IS the runner; the step list lives in test:chain).
// No repo tests are run here — the live commands are tiny `node -e` stubs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseTestChain,
  matchesFilter,
  summarizeResults,
  formatSummary,
  runCommands,
} from './run-tests.mjs';

assert.deepEqual(parseTestChain('node a.mjs && tsx b.ts && node c.mjs'), [
  'node a.mjs',
  'tsx b.ts',
  'node c.mjs',
]);
assert.deepEqual(parseTestChain('node --experimental-sqlite scripts/test-dialects.mjs'), [
  'node --experimental-sqlite scripts/test-dialects.mjs',
]);
assert.deepEqual(parseTestChain(''), []);
assert.deepEqual(parseTestChain(undefined), []);

assert.equal(matchesFilter('node scripts/test-streak.mjs', undefined), true);
assert.equal(matchesFilter('node scripts/test-streak.mjs', 'streak'), true);
assert.equal(matchesFilter('node scripts/test-streak.mjs', 'STREAK'), true);
assert.equal(matchesFilter('node scripts/test-streak.mjs', 'words'), false);

const results = [
  { label: '[test]', command: 'a', code: 0, seconds: 1 },
  { label: '[test]', command: 'b', code: 1, seconds: 2 },
  { label: '[test]', command: 'c', code: 0, seconds: 0.5 },
];
assert.deepEqual(summarizeResults(results), { passed: 2, failed: 1, total: 3, seconds: 3.5 });
const summary = formatSummary(results);
assert.ok(summary.includes('2 passed, 1 failed, 3 total'));
assert.ok(summary.includes('FAILED: [test] b (exit 1)'));

// The runner keeps going past a failure instead of stopping like `&&`.
const ran = await runCommands(
  [
    { label: '[test]', command: 'node -e "process.exit(0)"' },
    { label: '[test]', command: 'node -e "process.exit(1)"' },
    { label: '[test]', command: 'node -e "process.exit(0)"' },
  ],
  { silent: true },
);
assert.equal(ran.length, 3, 'all three steps ran');
assert.deepEqual(
  ran.map((result) => result.code),
  [0, 1, 0],
);
assert.equal(summarizeResults(ran).failed, 1);

// Wiring: `npm test` is the runner, and the step list lives in
// `test:chain` — the runner must never read `test` itself, or it
// would run itself forever.
const pkg = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'package.json'), 'utf8'),
);
assert.equal(pkg.scripts.test, 'node scripts/run-tests.mjs');
const chain = parseTestChain(pkg.scripts['test:chain']);
assert.ok(chain.length > 40, 'test:chain holds the full suite');
assert.ok(chain.includes('node scripts/test-speaking-lessons.mjs'));
assert.ok(chain.includes('node scripts/test-run-tests.mjs'));
assert.ok(chain.some((command) => command.includes('learn-route.presenter.test.ts')));

console.log('ok - test runner');
