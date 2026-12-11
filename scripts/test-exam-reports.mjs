import assert from 'node:assert/strict';
import { buildExamReport, createExamReportService, ReportError } from '../server/exam-reports.js';

const task = { id: 'co', prompt: 'Où va Léa ?', context: null, instructions: null, choices: [{ key: 'a', label: 'Paris' }] };
const state = { identity: 'DELF', variant: 'quebec', level: 'B1', status: 'completed', tasks: { CO: [task], CE: [{ ...task, id: 'ce' }], PE: [{ id: 'pe', prompt: 'Votre avis' }], PO: [{ id: 'po', prompt: 'Parlez' }] }, answers: { co: 'a', ce: 'b' } };
const expected = { prompt: task.prompt, context: null, instructions: null, response_json: { choices: [{ id: 'a', text: 'Paris' }], answer: 'a' }, evaluation_json: { mode: 'choice' } };
const grades = { pe: { practiceOnly: true, rubricVersion: 'ciep-half-point-v1', calibration: 'pending_human_scoring', criteria: [{ id: 'cohesion', label: 'Cohérence et cohésion', score: 0.5, max: 3, weak: true, justification: 'Ajoutez des liens entre vos idées.', quote: 'Je préfère le bus.' }] } };
const report = buildExamReport('attempt', state, { expectations: { co: expected, ce: expected }, grades });
assert.equal(report.identity, 'DELF'); assert.equal(report.mapping, 'CEFR'); assert.equal(report.assessedLevel, null);
assert.deepEqual(report.sections.map(row => row.score), [1, 0, 0.5, null]);
assert.equal(report.sections[2].criteria[0].weak, true);
assert.equal(report.sections[2].criteria[0].taskLabel, 'Votre avis');
assert.equal(buildExamReport('a', state, { expectations: { co: { ...expected, response_json: { answer: '' } } } }).sections[0].score, null);
assert.match(report.disclaimer, /ne déterminent ni réussite ni échec/);
for (const status of ['missing', 'pending', 'low_confidence']) {
  const result = buildExamReport('attempt', state, { grades: { pe: { ...grades.pe, status } } });
  assert.equal(result.sections[2].score, null); assert.equal(result.sections[2].criteria[0].status, status);
}
const invalid = buildExamReport('attempt', state, { grades: { pe: { ...grades.pe, criteria: [{ score: 99, max: 3 }] } } });
assert.equal(invalid.sections[2].score, null);
const partial = buildExamReport('attempt', { ...state, tasks: { ...state.tasks, PE: [...state.tasks.PE, { id: 'pe2', prompt: 'Deuxième tâche' }] } }, { grades });
assert.equal(partial.sections[2].status, 'partial'); assert.equal(partial.sections[2].score, null);
assert.throws(() => buildExamReport('a', { ...state, status: 'active' }), { status: 409 });
for (const identity of ['TCF Canada', 'TEF Canada']) assert.equal(buildExamReport('a', { ...state, identity }).mapping, 'CLB');
assert.equal(buildExamReport('a', { ...state, variant: 'france' }).identity, report.identity);

// DB double verifies SQL owner predicates, persistence, reload and refresh without
// another history entry. It does not substitute for an actual migration test.
const saved = new Map(); let revised = false; let ambiguous = false;
const read = async (sql, params) => {
  if (sql.startsWith('SELECT state')) { assert.ok(sql.includes('user_id=?')); return params[1] === 'owner' ? [{ state }] : []; }
  if (sql.includes('FROM content_revisions')) return ambiguous ? [expected, { ...expected, response_json: { ...expected.response_json, answer: 'b' } }] : [{ ...expected, prompt: revised ? 'Nouveau sujet' : expected.prompt }];
  if (sql.startsWith('INSERT')) { const value = JSON.parse(params[2]); saved.set(`${params[1]}:${params[0]}`, value); return [{ report: value, created_at: '2026-10-28T00:00:00Z' }]; }
  if (sql.startsWith('SELECT report')) { assert.ok(sql.includes('user_id=?')); return [...saved].filter(([key]) => key.startsWith(`${params[0]}:`)).map(([,report]) => ({ report, created_at: '2026-10-28T00:00:00Z' })); }
  throw new Error(`Unexpected query: ${sql}`);
};
const service = createExamReportService(read, { loadGrades: async () => grades });
await assert.rejects(service.generate('other', 'attempt'), { status: 404 });
assert.equal((await service.generate('owner', 'attempt')).sections[0].score, 1);
assert.equal((await service.history('other')).reports.length, 0);
ambiguous = true;
assert.equal((await service.generate('owner', 'attempt')).sections[0].score, null, 'answer-key-only revisions must never silently change a score');
ambiguous = false; revised = true;
assert.equal((await service.generate('owner', 'attempt')).sections[0].score, null);
assert.equal((await service.history('owner')).reports.length, 1);
await assert.rejects(createExamReportService(async () => { throw Object.assign(new Error('missing'), { code: '42P01' }); }).generate('owner', 'attempt'), { status: 503 });
await assert.rejects(createExamReportService(async () => [{ state: { ...state, status: 'active' } }]).generate('owner', 'attempt'), ReportError);
console.log('Exam report tests passed: scores, missing/pending/confidence, partial totals, identity, ownership, refresh, revision guard and dependency errors.');
