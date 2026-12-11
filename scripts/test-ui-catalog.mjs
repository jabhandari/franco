import assert from 'node:assert/strict';
import { barrelExports, catalogProblems, catalogRows } from './check-ui-catalog.mjs';

const barrel = `export { Box } from './Box';
export type { BoxProps } from './Box';
export { Text, PageHeader } from './Text';
export { SpeakButton } from './SpeakButton';export { ReadAloud } from './ReadAloud';`;
assert.deepEqual([...barrelExports(barrel)].sort(), ['Box', 'PageHeader', 'ReadAloud', 'SpeakButton', 'Text']);

const catalog = `| Component | Status | Use for | Plan |
| --- | --- | --- | --- |
| \`Box\` | live | a | b |
| \`Text\` | live | a | b |
| \`Gone\` | deprecated | a | b |
| \`Future\` | planned | a | b |
| \`LandingPage\` | build-only | a | b |`;
const rows = catalogRows(catalog);
assert.equal(rows.get('Box'), 'live');
assert.equal(rows.get('Future'), 'planned');
assert.equal(rows.has('Component'), false);

const problems = catalogProblems(barrelExports(barrel), rows, name => name !== 'LandingPage');
assert.ok(problems.some(p => p.startsWith('PageHeader is exported')), 'missing row is reported');
assert.ok(problems.some(p => p.startsWith('Gone is deprecated')), 'stale row is reported');
assert.ok(problems.some(p => p.startsWith('LandingPage is build-only')), 'missing build-only file is reported');
assert.ok(!problems.some(p => p.startsWith('Future')), 'planned rows are allowed');

assert.deepEqual(catalogProblems(new Set(['Box']), new Map([['Box', 'planned']])), ['Box is exported but its catalog status is "planned"; use live or deprecated']);
console.log('ui catalog check: ok');
