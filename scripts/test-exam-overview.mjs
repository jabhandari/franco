// FRA-274: GET /api/me/exam/overview composition (server/exam-overview.js)
// without a database: each exam kind, empty history, the ?exam= override,
// an in-progress mock, NCLC only on an exam's own scale, guide links that
// exist, and blocks degrading when a table is missing. The API round trip on
// real Postgres runs in scripts/test-exam-overview-api.mjs (CI Integration B).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EXAM_PRODUCTION_TASKS } from '../server/exam-rules.js';
import {
  EXAM_GUIDES, EXAM_KINDS, OVERVIEW_DISCLAIMER, buildSections, getExamOverview, historyRows, nextMock, resolveExam, sectionFormats,
} from '../server/exam-overview.js';

const user = { id: 'u1' };
const params = query => new URLSearchParams(query);

// A fake query: answers by the table the SQL reads. `fail` names tables that
// throw 42P01 (an unmerged migration), as Postgres would.
// paper: null (none published), 'partial' (only reading published) or 'complete'.
function fakeDeps({ profile = null, reports = [], open = null, paper = null, levels = [], fail = [] } = {}) {
  const calls = [];
  const missing = table => Object.assign(new Error(`relation "${table}" does not exist`), { code: '42P01' });
  return {
    calls,
    query: async (sql, args) => {
      calls.push(sql);
      if (sql.includes('FROM learner_profiles')) return profile ? [profile] : [];
      if (sql.includes('LEFT JOIN exam_reports')) {
        for (const table of ['exam_sessions', 'exam_reports']) if (fail.includes(table)) throw missing(table);
        assert.match(sql, /state->>'status'='completed'/, 'history lists completed attempts');
        return reports;
      }
      if (sql.includes('FROM exam_sessions')) {
        if (fail.includes('exam_sessions')) throw missing('exam_sessions');
        assert.ok(Array.isArray(args[1]) && args[1].length > 0, 'identities are passed as an array');
        return open && args[1].includes(open.state.identity) ? [open] : [];
      }
      // findExamPaper: the paper list, then each section's tasks.
      if (sql.includes('SELECT DISTINCT') && sql.includes("'exam_paper'")) return paper ? [{ paper: 'p1' }] : [];
      if (sql.startsWith('SELECT i.id')) {
        const [region, , level, section] = args;
        if (paper === 'partial' && section !== 'CE') return [];
        const names = EXAM_PRODUCTION_TASKS[level][section] || ['question', 'question'];
        return names.map((task, index) => ({ id: `${section}-${region}-${index}`, prompt: 'Répondez.', context: null, instructions: null,
          audio_url: section === 'CO' ? `/audio/${index}.webm` : null, response_json: {},
          metadata_json: { exam_order: index + 1, exam_count: names.length, exam_task: task, context_region: region } }));
      }
      if (sql.includes('FROM learning_attempts')) return levels;
      throw new Error(`unexpected SQL: ${sql}`);
    },
  };
}
const examProfile = (goal, extra = {}) => ({ user_id: 'u1', learning_goal: 'exam', goal_detail: goal, current_level: 'B1', target_score: 7, ...extra });

// Exam resolution: ?exam= wins, then the goal, then TCF Canada.
assert.deepEqual(resolveExam('tef_canada', examProfile('delf_dalf')), { kind: 'tef_canada', source: 'query' });
assert.deepEqual(resolveExam(null, examProfile('delf_dalf')), { kind: 'delf_dalf', source: 'profile' });
assert.deepEqual(resolveExam('', { goal_detail: 'travel' }), { kind: 'tcf_canada', source: 'default' });
assert.deepEqual(resolveExam(null, null), { kind: 'tcf_canada', source: 'default' });
assert.throws(() => resolveExam('ielts', null), /Unknown exam "ielts"/);

// Formats: TCF and TEF are fixed; DELF/DALF follows the FRA-188 timings and task counts for the level.
assert.deepEqual(sectionFormats('tcf_canada', 'B1').ecouter, { format: '39 multiple-choice questions', minutes: 35 });
assert.deepEqual(sectionFormats('tef_canada', 'C2').parler, { format: '2 sections with an examiner', minutes: 15 });
assert.deepEqual(sectionFormats('delf_dalf', 'B2').ecrire, { format: '1 task', minutes: 60 });
assert.deepEqual(sectionFormats('delf_dalf', 'A1').parler, { format: '3 tasks + 10 min preparation', minutes: 7 });

// Guide links: every href is a public guide page.
const guidePaths = new Set([...readFileSync(new URL('../src/content/public-guides.ts', import.meta.url), 'utf8').matchAll(/path: '(\/guides\/[^']+)'/g)].map(m => m[1]));
for (const kind of EXAM_KINDS) {
  assert.ok(EXAM_GUIDES[kind].length >= 2, `${kind} has guides`);
  for (const guide of EXAM_GUIDES[kind]) assert.ok(guidePaths.has(guide.href), `${guide.href} is a public guide`);
}

// Mock history: only this exam's identities; one row per section; NCLC only
// when the score sits on the exam's own scale (never from a raw count).
const delfReport = {
  report: {
    sessionId: 's-delf', identity: 'DELF', targetLevel: 'B1', sections: [
      { key: 'CO', label: 'Compréhension orale', skill: 'ecouter', status: 'graded', score: 7, max: 10 },
      { key: 'CE', label: 'Compréhension écrite', skill: 'lire', status: 'graded', score: 8, max: 10 },
      { key: 'PE', label: 'Production écrite', skill: 'ecrire', status: 'ungraded', score: null, max: null },
      { key: 'PO', label: 'Production orale', skill: 'parler', status: 'partial', score: null, max: null },
    ],
  },
  completed_at: '2026-12-05T10:00:00Z',
};
const tcfReport = {
  report: {
    sessionId: 's-tcf', identity: 'TCF Canada', targetLevel: 'B2', sections: [
      { key: 'CO', skill: 'ecouter', label: 'CO', status: 'graded', score: 460, max: 699 },
      { key: 'CE', skill: 'lire', label: 'CE', status: 'graded', score: 30, max: 39 },
      { key: 'PE', skill: 'ecrire', label: 'PE', status: 'graded', score: 12, max: 20 },
      { key: 'PO', skill: 'parler', label: 'PO', status: 'missing', score: null, max: null },
    ],
  },
  completed_at: '2026-12-07T10:00:00Z',
};
const delfRows = historyRows('delf_dalf', [tcfReport, delfReport]);
assert.equal(delfRows.length, 4, 'TCF report filtered out of DELF history');
assert.deepEqual(delfRows.map(row => [row.section, row.score, row.max, row.estimated_nclc]), [['CO', 7, 10, null], ['CE', 8, 10, null], ['PE', null, null, null], ['PO', null, null, null]]);
assert.equal(delfRows[0].review_link, '/app/exam-reports?session=s-delf');
assert.equal(delfRows[0].date, '2026-12-05T10:00:00.000Z');
const tcfRows = historyRows('tcf_canada', [tcfReport, delfReport]);
assert.deepEqual(tcfRows.map(row => row.estimated_nclc), [7, null, 8, null], '460/699 → NCLC 7; 30/39 is a raw count → null; 12/20 → NCLC 8');
assert.deepEqual(historyRows('tef_canada', [tcfReport, delfReport]), []);

// Sections: estimate from FRA-269, last attempt from history.
const sections = buildSections('tcf_canada', 'B1', { skills: [{ skill: 'ecouter', low: 5, high: 7, point: 6, confidence: 'low', attempts: 12 }, { skill: 'lire', low: null, high: null, point: null, confidence: 'low', attempts: 0 }] }, tcfRows);
assert.deepEqual(sections.map(s => s.key), ['CO', 'CE', 'PE', 'PO']);
assert.deepEqual(sections[0].estimate, { low: 5, high: 7, point: 6, confidence: 'low', attempts: 12 });
assert.equal(sections[1].estimate, null, 'no point estimate → null');
assert.equal(sections[0].last_attempt.session_id, 's-tcf');
assert.equal(sections[3].drill_link, '/app/practice?skill=parler');

// Next mock: resume, start, unavailable.
const open = { id: 's-open', created_at: '2026-12-08T09:00:00Z', state: { identity: 'DELF', level: 'B1', status: 'between_sections', sectionIndex: 2, sections: [{ key: 'CO', label: 'CO' }, { key: 'CE', label: 'CE' }, { key: 'PE', label: 'Production écrite' }] } };
assert.deepEqual(nextMock('delf_dalf', 'B1', open, 0), { status: 'in_progress', session_id: 's-open', level: 'B1', section: 'PE', section_label: 'Production écrite', started_at: '2026-12-08T09:00:00.000Z', link: '/app/mock-exam' });
assert.equal(nextMock('delf_dalf', 'B1', null, 2).status, 'ready');
assert.equal(nextMock('delf_dalf', 'B1', null, 2).minutes, 25 + 45 + 45 + 10 + 15);
assert.deepEqual([nextMock('delf_dalf', 'C2', null, 0).status, nextMock('delf_dalf', 'C2', null, 0).reason], ['unavailable', 'no_paper_for_level']);
assert.deepEqual([nextMock('tcf_canada', 'B1', null, 5).status, nextMock('tcf_canada', 'B1', null, 5).reason], ['unavailable', 'no_papers_for_exam']);

// Full responses, one per exam kind, with an empty history.
for (const kind of EXAM_KINDS) {
  const deps = fakeDeps({ profile: examProfile(kind) });
  const res = await getExamOverview(deps, user, params(''));
  assert.equal(res.status, 200, kind);
  const body = res.body;
  assert.equal(body.exam, kind);
  assert.equal(body.exam_source, 'profile');
  assert.deepEqual(body.exams.map(e => [e.kind, e.selected, e.goal]), EXAM_KINDS.map(k => [k, k === kind, k === kind]));
  assert.equal(body.sections.length, 4);
  assert.ok(body.sections.every(s => s.last_attempt === null && s.estimate === null && typeof s.format === 'string' && s.minutes > 0));
  assert.deepEqual(body.history, []);
  assert.equal(body.history_total, 0);
  assert.deepEqual(body.guides, EXAM_GUIDES[kind]);
  assert.equal(body.disclaimer, OVERVIEW_DISCLAIMER);
  assert.deepEqual(body.unavailable, []);
  if (kind === 'delf_dalf') {
    assert.equal(body.estimates, null, 'DELF/DALF report CEFR, not NCLC');
    assert.deepEqual(body.target, { score: 7, scale: 'cefr' });
    assert.equal(body.next_mock.status, 'unavailable');
    assert.ok(!deps.calls.some(sql => sql.includes('FROM learning_attempts')), 'no estimate query for DELF/DALF');
  } else {
    assert.equal(body.estimates.basis, 'tcf_canada');
    assert.equal(body.estimates.window_days, 90);
    assert.deepEqual(body.target, { score: 7, scale: 'nclc' });
    assert.equal(body.next_mock.reason, 'no_papers_for_exam');
    assert.ok(!deps.calls.some(sql => sql.includes('COUNT(DISTINCT')), 'no paper lookup for TCF/TEF');
  }
}

// No profile at all (new learner): defaults, no target, nothing fails.
{
  const res = await getExamOverview(fakeDeps(), user, params(''));
  assert.equal(res.status, 200);
  assert.deepEqual([res.body.exam, res.body.exam_source, res.body.level, res.body.target], ['tcf_canada', 'default', 'A1', null]);
  assert.ok(res.body.exams.every(e => e.goal === false));
}

// ?exam= override: a TEF learner looks at DELF, with history and a paper ready.
{
  const deps = fakeDeps({ profile: examProfile('tef_canada'), reports: [tcfReport, delfReport], paper: 'complete' });
  const res = await getExamOverview(deps, user, params('exam=delf_dalf'));
  assert.equal(res.status, 200);
  assert.deepEqual([res.body.exam, res.body.exam_source, res.body.target], ['delf_dalf', 'query', null], 'target belongs to the goal exam only');
  assert.equal(res.body.history.length, 4);
  assert.equal(res.body.next_mock.status, 'ready');
  assert.equal(res.body.sections[0].last_attempt.score, 7);
}

// A completed attempt whose report was never opened is still in the history:
// its exam sections, pending, with the link that generates the report.
{
  const unreported = { session_id: 's-new', identity: 'DELF', level: 'B1', report: null, completed_at: '2026-12-08T09:00:00Z',
    sections: [{ key: 'CO', label: 'Compréhension orale' }, { key: 'CE', label: 'Compréhension écrite' }, { key: 'PE', label: 'Production écrite' }, { key: 'PREP', label: 'Préparation' }, { key: 'PO', label: 'Production orale' }] };
  const rows = historyRows('delf_dalf', [unreported, delfReport]);
  assert.deepEqual(rows.slice(0, 4).map(row => [row.section, row.skill, row.status, row.score]), [['CO', 'ecouter', 'pending', null], ['CE', 'lire', 'pending', null], ['PE', 'ecrire', 'pending', null], ['PO', 'parler', 'pending', null]], 'PREP is not a section of the history');
  assert.deepEqual([rows[0].session_id, rows[0].level, rows[0].date, rows[0].review_link], ['s-new', 'B1', '2026-12-08T09:00:00.000Z', '/app/exam-reports?session=s-new']);
  assert.equal(rows.length, 8, 'the reported attempt follows');
  assert.deepEqual(historyRows('tcf_canada', [unreported]), [], 'only this exam\'s identities');
  const res = await getExamOverview(fakeDeps({ profile: examProfile('delf_dalf'), reports: [unreported] }), user, params(''));
  assert.equal(res.body.history_total, 4);
  assert.deepEqual(res.body.sections.map(section => section.last_attempt?.status), ['pending', 'pending', 'pending', 'pending']);
}

// "ready" only when a whole paper passes the engine's own checks.
{
  const ready = paper => getExamOverview(fakeDeps({ profile: examProfile('delf_dalf'), paper }), user, params('')).then(res => res.body.next_mock);
  assert.equal((await ready('complete')).status, 'ready');
  assert.deepEqual([(await ready('partial')).status, (await ready('partial')).reason], ['unavailable', 'no_paper_for_level'], 'reading alone is not a mock');
  assert.equal((await ready(null)).status, 'unavailable');
}

// TCF with practice: estimates flow through FRA-269's model, history converts on-scale scores.
{
  const levels = ['A1', 'A2', 'B1'].map(level => ({ item_type: 'listening', skill_id: null, cefr_level: level, first_tries: 20, first_correct: 18 }));
  const res = await getExamOverview(fakeDeps({ profile: examProfile('tcf_canada'), reports: [tcfReport], levels }), user, params(''));
  const listening = res.body.sections.find(s => s.skill === 'ecouter');
  assert.ok(listening.estimate && listening.estimate.point !== null, 'listening estimate present');
  assert.equal(listening.last_attempt.estimated_nclc, 7);
  assert.equal(res.body.sections.find(s => s.skill === 'ecrire').estimate, null, 'no writing practice → no estimate');
}

// Invalid exam → 400 with the accepted values.
{
  const res = await getExamOverview(fakeDeps(), user, params('exam=ielts'));
  assert.equal(res.status, 400);
  assert.match(res.body.error, /tcf_canada, tef_canada, delf_dalf/);
}

// FRA-188/FRA-192 tables absent (unmerged migrations): the hub still answers.
{
  const res = await getExamOverview(fakeDeps({ profile: examProfile('delf_dalf'), fail: ['exam_reports', 'exam_sessions'] }), user, params(''));
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.history, []);
  assert.deepEqual(res.body.unavailable.sort(), ['history', 'next_mock']);
}

console.log('exam overview: ok (each exam kind, empty history, ?exam= override, in-progress mock, on-scale NCLC only, guides, degraded tables)');
