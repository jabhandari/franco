// Simple test runner for Franco (SnJTwoTales). This IS `npm test`.
//
// Why this exists: the old `npm test` was one long `&&` chain — it
// stopped at the first failure and printed no summary. The runner
// reads the step list from the `test:chain` script in package.json
// (single source of truth — add a test file to `test:chain` and it
// shows up here too), runs every step, keeps going past failures,
// and prints a PASS/FAIL line per step plus a summary.
//
// `pretest` / `posttest` still run automatically around `npm test`
// (npm's own lifecycle), so the runner only ever runs the chain.
// Run it directly for chain-only, skipping those content checks:
//
// Usage:
//   npm test                 everything: pretest + chain + posttest
//   npm test -- streak       only steps whose command contains "streak"
//   node scripts/run-tests.mjs [filter]   chain only, no pre/post
//   node scripts/run-tests.mjs --help
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export function parseTestChain(script) {
  return String(script || '')
    .split('&&')
    .map((part) => part.trim())
    .filter(Boolean);
}

export function matchesFilter(command, filter) {
  if (!filter) return true;
  return command.toLowerCase().includes(filter.toLowerCase());
}

export function summarizeResults(results) {
  const passed = results.filter((result) => result.code === 0).length;
  const seconds = results.reduce((total, result) => total + result.seconds, 0);
  return { passed, failed: results.length - passed, total: results.length, seconds };
}

export function formatSummary(results) {
  const summary = summarizeResults(results);
  const lines = [
    '---- summary ----',
    `${summary.passed} passed, ${summary.failed} failed, ${summary.total} total, ${summary.seconds.toFixed(1)}s`,
  ];
  for (const result of results.filter((item) => item.code !== 0)) {
    lines.push(`FAILED: ${result.label} ${result.command} (exit ${result.code})`);
  }
  return lines.join('\n');
}

export function runCommand(command, { cwd, silent = false } = {}) {
  const started = Date.now();
  // `tsx` lives in node_modules/.bin, which npm adds to PATH for `npm test`
  // but a direct `node scripts/run-tests.mjs` does not have. Prepend it so
  // the runner works both ways.
  const binDir = join(dirname(dirname(fileURLToPath(import.meta.url))), 'node_modules', '.bin');
  const path = process.env.PATH ? `${binDir}:${process.env.PATH}` : binDir;
  return new Promise((resolve) => {
    const child = spawn(command, {
      cwd,
      shell: true,
      stdio: silent ? 'pipe' : 'inherit',
      env: { ...process.env, PATH: path },
    });
    child.on('error', () => {
      resolve({ command, code: 1, seconds: (Date.now() - started) / 1000 });
    });
    child.on('close', (code) => {
      resolve({ command, code: code ?? 1, seconds: (Date.now() - started) / 1000 });
    });
  });
}

export async function runCommands(steps, { cwd, silent = false } = {}) {
  const results = [];
  for (const step of steps) {
    const result = await runCommand(step.command, { cwd, silent });
    results.push({ ...step, ...result });
    console.log(`${result.code === 0 ? 'PASS' : 'FAIL'} ${step.label} ${step.command} (${result.seconds.toFixed(1)}s)`);
  }
  return results;
}

function loadPackage(root) {
  return JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
}

const isMain = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isMain) {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log(
      [
        'Usage: npm test [--] [filter]',
        '  npm test                 pretest + test chain + posttest',
        '  npm test -- streak       only steps matching "streak"',
        '  node scripts/run-tests.mjs [filter]  chain only, no pre/post',
      ].join('\n'),
    );
    process.exit(0);
  }
  const filter = args.find((arg) => !arg.startsWith('-'));
  const root = dirname(dirname(fileURLToPath(import.meta.url)));
  const pkg = loadPackage(root);
  const chain = parseTestChain(pkg.scripts['test:chain']);
  if (chain.length === 0) {
    console.log('No test steps found in the test:chain script in package.json.');
    process.exit(1);
  }
  const selected = chain
    .map((command) => ({ label: '[test]', command }))
    .filter((step) => matchesFilter(step.command, filter));
  if (selected.length === 0) {
    console.log(`No test steps match "${filter}".`);
    process.exit(1);
  }
  const results = await runCommands(selected, { cwd: root });
  console.log(formatSummary(results));
  process.exitCode = summarizeResults(results).failed > 0 ? 1 : 0;
}
