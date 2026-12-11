// FRA-274: GET /api/me/exam/overview — everything the Exam prep hub shows
// (FRA-277) in one call: the exam switcher, the next full mock, the four
// sections (format, practice-grade estimate, last attempt), the mock history
// and the "Know the exam" guide links.
//
// Sources, all read-only here:
//  - learner_profiles: the learner's exam (goal_detail), level and target.
//  - exam_sessions (FRA-188): mock attempts, in progress or completed. Every
//    completed attempt is in the history.
//  - exam_reports (FRA-192): per-section scores, for the attempts whose
//    report has been generated (on demand, when the learner opens it).
//  - learning_attempts (FRA-269): the practice-grade NCLC estimate, through
//    the same loader and model as Today (server/today.js).
//
// Like Today, each block loads on its own and degrades: a failed block is
// listed in `unavailable` and the rest of the response still returns. A
// learner with no history gets empty sections, an empty history and a next
// mock, never an error.
import { NCLC_EXAMS, nclcFromScore, nclcMaxScore } from '../shared/nclc.js';
import { EXAM_PRODUCTION_TASKS, EXAM_TIMINGS } from './exam-rules.js';
import { findExamPaper } from './exam-sessions.js';
import { SKILL_LABELS, SKILL_ORDER, estimatesBlock, loadLevelTotals } from './today.js';

export const EXAM_KINDS = ['tcf_canada', 'tef_canada', 'delf_dalf'];
export const EXAM_LABELS = { tcf_canada: 'TCF Canada', tef_canada: 'TEF Canada', delf_dalf: 'DELF/DALF' };
// exam_sessions.state.identity / exam_reports.report.identity per exam kind.
// FRA-188 only builds DELF/DALF papers today, so TCF and TEF Canada have no
// attempts yet; their identities are the ones FRA-192 maps to CLB.
export const EXAM_IDENTITIES = { tcf_canada: ['TCF Canada'], tef_canada: ['TEF Canada'], delf_dalf: ['DELF', 'DALF'] };
// Section keys as FRA-188/FRA-192 store them, in exam order.
export const SECTION_KEYS = { ecouter: 'CO', lire: 'CE', ecrire: 'PE', parler: 'PO' };
const SKILL_BY_KEY = Object.fromEntries(Object.entries(SECTION_KEYS).map(([skill, key]) => [key, skill]));
// Variants a mock can be started in (MockExam's choice); any one with a complete paper is enough.
const MOCK_VARIANTS = ['france', 'quebec', 'mixed'];
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
export const HISTORY_LIMIT = 20;

// TCF Canada and TEF Canada formats, as published by FEI and CCI and quoted in
// the public guides (src/content/public-guides.ts: /guides/tef-vs-tcf-canada,
// /guides/tcf-canada-listening, /guides/tef-canada-speaking).
const FIXED_FORMATS = {
  tcf_canada: {
    ecouter: { format: '39 multiple-choice questions', minutes: 35 },
    lire: { format: '39 multiple-choice questions', minutes: 60 },
    ecrire: { format: '3 tasks', minutes: 60 },
    parler: { format: '3 tasks with an examiner', minutes: 12 },
  },
  tef_canada: {
    ecouter: { format: '40 multiple-choice questions', minutes: 40 },
    lire: { format: '40 multiple-choice questions', minutes: 60 },
    ecrire: { format: '2 sections', minutes: 60 },
    parler: { format: '2 sections with an examiner', minutes: 15 },
  },
};

// "Know the exam": the public /guides/* pages for each exam. Every href must
// be a path in src/content/public-guides.ts (scripts/test-exam-overview.mjs).
export const EXAM_GUIDES = {
  tcf_canada: [
    { title: 'TCF Canada listening: 699 scale to CEFR and NCLC', href: '/guides/tcf-canada-listening' },
    { title: 'TEF Canada vs TCF Canada: formats and immigration', href: '/guides/tef-vs-tcf-canada' },
    { title: 'CLB 7 / NCLC 7: exact TEF and TCF Canada scores', href: '/guides/clb-7-nclc-7' },
  ],
  tef_canada: [
    { title: 'TEF Canada speaking: Sections A and B explained', href: '/guides/tef-canada-speaking' },
    { title: 'TEF Canada vs TCF Canada: formats and immigration', href: '/guides/tef-vs-tcf-canada' },
    { title: 'CLB 7 / NCLC 7: exact TEF and TCF Canada scores', href: '/guides/clb-7-nclc-7' },
  ],
  delf_dalf: [
    { title: 'DELF B2 writing: the 250-word argumentative essay', href: '/guides/delf-b2-writing' },
    { title: 'TEF vs TCF vs DELF vs DALF: which French exam?', href: '/guides/tef-vs-tcf-vs-delf-vs-dalf' },
  ],
};

export const OVERVIEW_DISCLAIMER = 'Practice-grade, not official. Estimates and mock scores come from Franco practice; they are not TCF, TEF, DELF or DALF results.';

export class OverviewError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

/** The exam to show: a valid ?exam= wins, then the learner's exam goal, then TCF Canada. */
export function resolveExam(requested, profile) {
  if (requested !== null && requested !== undefined && requested !== '') {
    if (!EXAM_KINDS.includes(requested)) throw new OverviewError(`Unknown exam "${requested}". Use one of: ${EXAM_KINDS.join(', ')}.`);
    return { kind: requested, source: 'query' };
  }
  if (EXAM_KINDS.includes(profile?.goal_detail)) return { kind: profile.goal_detail, source: 'profile' };
  return { kind: 'tcf_canada', source: 'default' };
}

/** Format and minutes of each section. DELF/DALF follows the FRA-188 timings for the level. */
export function sectionFormats(kind, level) {
  if (FIXED_FORMATS[kind]) return FIXED_FORMATS[kind];
  const [co, ce, pe, prep, po] = EXAM_TIMINGS[level];
  const tasks = EXAM_PRODUCTION_TASKS[level];
  const count = n => `${n} task${n === 1 ? '' : 's'}`;
  return {
    ecouter: { format: 'Recorded documents', minutes: co },
    lire: { format: 'Written documents', minutes: ce },
    ecrire: { format: count(tasks.PE.length), minutes: pe },
    parler: { format: `${count(tasks.PO.length)} + ${prep} min preparation`, minutes: po },
  };
}

// A report section's score as the hub shows it. NCLC only when the score is
// on the exam's own scale (a TCF/TEF Canada attempt scored /699 or /20); a
// raw count of right answers is never converted. DELF/DALF report CEFR.
export function sectionAttempt(kind, report, section, createdAt) {
  const scored = section.status === 'graded' && Number.isFinite(section.score) && Number.isFinite(section.max);
  const onExamScale = scored && NCLC_EXAMS.includes(kind) && section.max === nclcMaxScore(kind, section.skill);
  return {
    session_id: report.sessionId,
    date: createdAt,
    level: report.targetLevel ?? null,
    section: section.key,
    skill: section.skill,
    label: SKILL_LABELS[section.skill] ?? section.label,
    status: section.status,
    score: scored ? section.score : null,
    max: scored ? section.max : null,
    estimated_nclc: onExamScale ? nclcFromScore(kind, section.skill, section.score) : null,
    review_link: `/app/exam-reports?session=${encodeURIComponent(report.sessionId)}`,
  };
}

// A section of a completed attempt whose report hasn't been generated yet:
// no score, and the review link generates the report.
export function pendingAttempt(row, section, createdAt) {
  const skill = SKILL_BY_KEY[section.key];
  return {
    session_id: row.session_id,
    date: createdAt,
    level: row.level ?? null,
    section: section.key,
    skill,
    label: SKILL_LABELS[skill],
    status: 'pending',
    score: null,
    max: null,
    estimated_nclc: null,
    review_link: `/app/exam-reports?session=${encodeURIComponent(row.session_id)}`,
  };
}

/**
 * Mock history rows (newest first, one per attempted section): a completed
 * attempt's report sections when it has a report, else its exam sections as
 * pending. Rows: { session_id, identity, level, sections, report, completed_at }.
 */
export function historyRows(kind, rows) {
  const identities = EXAM_IDENTITIES[kind];
  const out = [];
  for (const row of rows) {
    const report = row.report;
    const createdAt = new Date(row.completed_at).toISOString();
    if (report) {
      if (!identities.includes(report.identity)) continue;
      for (const section of report.sections ?? []) {
        if (!SKILL_ORDER.includes(section.skill)) continue;
        out.push(sectionAttempt(kind, report, section, createdAt));
      }
    } else if (identities.includes(row.identity)) {
      for (const section of row.sections ?? []) if (SKILL_BY_KEY[section.key]) out.push(pendingAttempt(row, section, createdAt));
    }
  }
  return out;
}

/** The four sections with format, estimate and last attempt. */
export function buildSections(kind, level, estimates, history) {
  const formats = sectionFormats(kind, level);
  return SKILL_ORDER.map(skill => {
    const estimate = estimates?.skills.find(row => row.skill === skill) ?? null;
    const last = history.find(row => row.skill === skill) ?? null;
    return {
      skill,
      key: SECTION_KEYS[skill],
      label: SKILL_LABELS[skill],
      format: formats[skill].format,
      minutes: formats[skill].minutes,
      estimate: estimate && estimate.point !== null
        ? { low: estimate.low, high: estimate.high, point: estimate.point, confidence: estimate.confidence, attempts: estimate.attempts }
        : null,
      last_attempt: last,
      drill_link: `/app/practice?skill=${skill}`,
    };
  });
}

/**
 * The next full mock: resume one in progress, else start one when the mock
 * engine has a paper for this exam and level, else unavailable (TCF and TEF
 * Canada papers do not exist yet; FRA-188 builds DELF/DALF only).
 */
export function nextMock(kind, level, openSession, papers) {
  if (openSession) {
    const state = openSession.state;
    const section = state.sections?.[state.sectionIndex] ?? null;
    return {
      status: 'in_progress',
      session_id: openSession.id,
      level: state.level ?? level,
      section: section?.key ?? null,
      section_label: section?.label ?? null,
      started_at: new Date(openSession.created_at).toISOString(),
      link: '/app/mock-exam',
    };
  }
  if (kind === 'delf_dalf' && papers > 0) {
    const [co, ce, pe, prep, po] = EXAM_TIMINGS[level];
    return { status: 'ready', session_id: null, level, section: null, section_label: null, started_at: null, minutes: co + ce + pe + prep + po, link: '/app/mock-exam' };
  }
  return {
    status: 'unavailable',
    reason: kind === 'delf_dalf' ? 'no_paper_for_level' : 'no_papers_for_exam',
    session_id: null, level, section: null, section_label: null, started_at: null, link: null,
  };
}

const loaders = {
  // Completed attempts, with their report when it has been generated. Dated
  // and ordered by completion: a session's state never changes once it is
  // completed (late oral segments only add exam_recordings rows), so its
  // updated_at is when it finished. Never the report's created_at: reports
  // are generated on demand, so opening an old one must not make it latest.
  async history({ query }, { userId, kind }) {
    return query(`SELECT s.id AS session_id, s.state->>'identity' AS identity, s.state->>'level' AS level,
        s.state->'sections' AS sections, r.report, s.updated_at AS completed_at
      FROM exam_sessions s LEFT JOIN exam_reports r ON r.user_id=s.user_id AND r.session_id=s.id
      WHERE s.user_id=$1 AND s.state->>'status'='completed' AND s.state->>'identity' = ANY($2::text[])
      ORDER BY s.updated_at DESC, s.id DESC LIMIT 100`, [userId, EXAM_IDENTITIES[kind]]);
  },
  async open({ query }, { userId, kind }) {
    const [row] = await query(`SELECT id, state, created_at FROM exam_sessions
      WHERE user_id=$1 AND state->>'status'<>'completed' AND state->>'identity' = ANY($2::text[])
      ORDER BY created_at DESC LIMIT 1`, [userId, EXAM_IDENTITIES[kind]]);
    return row ?? null;
  },
  // Variants with a complete paper at the level: createExam's own gate
  // (findExamPaper), so "ready" means a mock really starts.
  async papers({ query }, { level }) {
    const client = { query: async (sql, params) => ({ rows: await query(sql, params) }) };
    let ready = 0;
    for (const variant of MOCK_VARIANTS) if (await findExamPaper(client, level, variant)) ready++;
    return ready;
  },
  async levels({ query }, { userId }) {
    return loadLevelTotals(query, userId);
  },
};

// deps: { query }. user: the signed-in users row. searchParams: ?exam=.
export async function getExamOverview(deps, user, searchParams) {
  const unavailable = [];
  const safe = async (name, load, fallback = null) => {
    try { return await load(); }
    catch (error) {
      // 42P01: a table from an unmerged migration (FRA-188/FRA-192) is absent.
      if (error?.code !== '42P01') console.error(`GET /api/me/exam/overview: ${name} unavailable`, error);
      unavailable.push(name);
      return fallback;
    }
  };
  const profile = await safe('profile', async () => (await deps.query('SELECT * FROM learner_profiles WHERE user_id=$1', [user.id]))[0] ?? null);
  let exam;
  try { exam = resolveExam(searchParams.get('exam'), profile); }
  catch (error) { if (error instanceof OverviewError) return { status: error.status, body: { error: error.message } }; throw error; }
  const level = LEVELS.includes(profile?.current_level) ? profile.current_level : 'A1';
  const context = { userId: user.id, kind: exam.kind, level };
  const needsPapers = exam.kind === 'delf_dalf';
  const needsLevels = NCLC_EXAMS.includes(exam.kind);
  const [reports, open, papers, byLevel] = await Promise.all([
    safe('history', () => loaders.history(deps, context), []),
    safe('next_mock', () => loaders.open(deps, context)),
    needsPapers ? safe('next_mock', () => loaders.papers(deps, context), 0) : 0,
    needsLevels ? safe('estimates', () => loaders.levels(deps, context)) : null,
  ]);
  const history = historyRows(exam.kind, reports);
  const estimates = estimatesBlock(exam.kind, byLevel);
  const target = profile?.goal_detail === exam.kind && profile?.target_score
    ? { score: profile.target_score, scale: NCLC_EXAMS.includes(exam.kind) ? 'nclc' : 'cefr' }
    : null;
  return {
    status: 200,
    body: {
      exam: exam.kind,
      exam_label: EXAM_LABELS[exam.kind],
      exam_source: exam.source,
      exams: EXAM_KINDS.map(kind => ({ kind, label: EXAM_LABELS[kind], selected: kind === exam.kind, goal: kind === profile?.goal_detail })),
      level,
      target,
      next_mock: nextMock(exam.kind, level, open, papers),
      sections: buildSections(exam.kind, level, estimates, history),
      estimates: estimates && { basis: estimates.basis, source: estimates.source, window_days: estimates.window_days },
      history: history.slice(0, HISTORY_LIMIT),
      history_total: history.length,
      guides: EXAM_GUIDES[exam.kind],
      scoring_guide: '/guides/clb-7-nclc-7',
      disclaimer: OVERVIEW_DISCLAIMER,
      unavailable: [...new Set(unavailable)],
    },
  };
}
