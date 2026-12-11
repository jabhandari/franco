// FRA-277 presenter: how GET /api/me/exam/overview (FRA-274) reads on the
// Exam prep hub. Pure functions, no JSX. Estimates and mock scores are always
// practice-grade; NCLC copy reuses the FRA-269 estimate presenter.
//
// Ticket-local types: the overview response is read only here and in the
// hub view, so its types live in this module (AGENTS.md: src/types.ts is
// read-only during parallel waves; FRA-282's closeout may consolidate).
import type { CefrLevel, ExamGoalDetail, NclcBand, NclcConfidence, SkillId } from '../types';
import { bandLabel, estimateLabel, estimateNote } from './estimate.presenter';

export type ExamSectionKey = 'CO' | 'CE' | 'PE' | 'PO';
export type ExamOverviewAttempt = {
  session_id: string;
  date: string;
  level: CefrLevel | null;
  section: ExamSectionKey;
  skill: SkillId;
  label: string;
  // pending: the mock is finished but its report hasn't been generated; review_link generates it.
  status: 'graded' | 'partial' | 'ungraded' | 'pending';
  score: number | null;
  max: number | null;
  estimated_nclc: NclcBand | null;
  review_link: string;
};
export type ExamOverviewEstimate = { low: NclcBand | null; high: NclcBand | null; point: NclcBand; confidence: NclcConfidence; attempts: number };
export type ExamOverviewSection = {
  skill: SkillId;
  key: ExamSectionKey;
  label: string;
  format: string;
  minutes: number;
  estimate: ExamOverviewEstimate | null;
  last_attempt: ExamOverviewAttempt | null;
  drill_link: string;
};
export type ExamNextMock = {
  status: 'in_progress' | 'ready' | 'unavailable';
  reason?: 'no_paper_for_level' | 'no_papers_for_exam';
  session_id: string | null;
  level: CefrLevel;
  section: string | null;
  section_label: string | null;
  started_at: string | null;
  minutes?: number;
  link: string | null;
};
export type ExamOverview = {
  exam: ExamGoalDetail;
  exam_label: string;
  exam_source: 'query' | 'profile' | 'default';
  exams: { kind: ExamGoalDetail; label: string; selected: boolean; goal: boolean }[];
  level: CefrLevel;
  target: { score: number; scale: 'nclc' | 'cefr' } | null;
  next_mock: ExamNextMock;
  sections: ExamOverviewSection[];
  estimates: { basis: 'tcf_canada'; window_days: number } | null;
  history: ExamOverviewAttempt[];
  history_total: number;
  guides: { title: string; href: string }[];
  scoring_guide: string;
  disclaimer: string;
  unavailable: string[];
};

export const EXAM_KINDS: readonly ExamGoalDetail[] = ['tcf_canada', 'tef_canada', 'delf_dalf'];
export const EXAM_LABELS: Record<ExamGoalDetail, string> = { tcf_canada: 'TCF Canada', tef_canada: 'TEF Canada', delf_dalf: 'DELF / DALF' };

// The section names each exam prints on its papers.
const FRENCH_NAMES: Record<ExamGoalDetail, Record<ExamSectionKey, string>> = {
  tcf_canada: { CO: 'Compréhension orale', CE: 'Compréhension écrite', PE: 'Expression écrite', PO: 'Expression orale' },
  tef_canada: { CO: 'Compréhension de l’oral', CE: 'Compréhension écrite', PE: 'Expression écrite', PO: 'Expression orale' },
  delf_dalf: { CO: 'Compréhension de l’oral', CE: 'Compréhension des écrits', PE: 'Production écrite', PO: 'Production orale' },
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function isExamKind(value: string | null): value is ExamGoalDetail {
  return value === 'tcf_canada' || value === 'tef_canada' || value === 'delf_dalf';
}

/** The exam named in the hub's URL (?exam=), or null to use the learner's goal. */
export function readExam(search: string): ExamGoalDetail | null {
  const value = new URLSearchParams(search).get('exam');
  return isExamKind(value) ? value : null;
}

/** The API path for one exam, or for the learner's own. */
export function overviewPath(exam: ExamGoalDetail | null): string {
  return exam ? `/api/me/exam/overview?exam=${exam}` : '/api/me/exam/overview';
}

/** "3 Dec" from an ISO timestamp, in UTC so every reader sees the same day. */
export function shortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

/** "DELF B1" or "DALF C1": the diploma a DELF/DALF level sits in. */
export function diplomaName(level: CefrLevel): string {
  return `${level.startsWith('C') ? 'DALF' : 'DELF'} ${level}`;
}

/** "2 h 20 min", "45 min". */
export function durationLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

/** "6 / 9", or a word when the section has no score yet. */
export function attemptScore(attempt: Pick<ExamOverviewAttempt, 'score' | 'max' | 'status'>): string {
  if (attempt.score !== null && attempt.max !== null) return `${attempt.score} / ${attempt.max}`;
  if (attempt.status === 'pending') return 'Report not opened yet';
  return attempt.status === 'partial' ? 'Partly marked' : 'Awaiting feedback';
}

export type NextMockCopy = { eyebrow: string; title: string; description: string; action: { label: string; href: string } | null };

/** The hero: resume, start, or say plainly that no full mock exists yet. */
const MOCK_LEVELS: CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

/** The mock setup link for a level: the hub's "Start full mock" hands the advertised level over. */
export function mockStartHref(link: string, level: CefrLevel): string {
  return `${link}${link.includes('?') ? '&' : '?'}level=${encodeURIComponent(level)}`;
}

/** The level a mock setup opens on: ?level= when it is a CEFR level, else A1. */
export function readMockLevel(search: string): CefrLevel {
  const asked = new URLSearchParams(search).get('level');
  return MOCK_LEVELS.find(level => level === asked) ?? 'A1';
}

// failed: the server couldn't load the next mock (`unavailable` lists
// next_mock); its fallback "unavailable" must not read as "no paper exists".
export function nextMockCopy(overview: Pick<ExamOverview, 'exam' | 'exam_label' | 'level' | 'next_mock'>, failed = false): NextMockCopy {
  const { exam, next_mock: mock } = overview;
  const name = exam === 'delf_dalf' ? diplomaName(mock.level) : overview.exam_label;
  const eyebrow = `${exam === 'delf_dalf' ? 'DELF / DALF' : overview.exam_label} · full mock`;
  if (failed) return { eyebrow, title: `Full ${name} mock`, description: 'We couldn\'t check for your next mock just now. Retry in a moment.', action: null };
  if (mock.status === 'in_progress' && mock.link) {
    const next = mock.section_label ? `Next: ${mock.section_label}` : 'Pick up where you left off';
    const started = mock.started_at ? ` · started ${shortDate(mock.started_at)}` : '';
    return { eyebrow, title: `Resume your ${name} mock`, description: `${next}${started}. The clock only runs inside a section.`, action: { label: 'Resume mock', href: mock.link } };
  }
  if (mock.status === 'ready' && mock.link) {
    const length = mock.minutes ? `about ${durationLabel(mock.minutes)}` : 'timed like the real exam';
    return { eyebrow, title: `Full ${name} mock`, description: `All four sections in French, ${length}. You get a practice report at the end.`, action: { label: 'Start full mock', href: mockStartHref(mock.link, mock.level) } };
  }
  const description = mock.reason === 'no_paper_for_level'
    ? `No full ${name} paper is published yet. Practise each section below in the meantime.`
    : `Full ${overview.exam_label} mocks aren't available yet. Practise each section below and watch your estimate.`;
  return { eyebrow, title: `Full ${name} mock`, description, action: null };
}

// Blocks GET /api/me/exam/overview lists in `unavailable`, as the page names them.
const BLOCK_NAMES: { block: string; name: string }[] = [
  { block: 'next_mock', name: 'your next mock' },
  { block: 'history', name: 'your mock history' },
  { block: 'estimates', name: 'your estimates' },
  { block: 'profile', name: 'your exam goal' },
];

/** "Couldn't load your mock history and your estimates." or null when every block loaded. */
export function unavailableNote(unavailable: string[]): string | null {
  const names = BLOCK_NAMES.filter(entry => unavailable.includes(entry.block)).map(entry => entry.name);
  if (!names.length) return null;
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `Couldn't load ${list}. The rest of the page is up to date.`;
}

export const HISTORY_UNAVAILABLE = 'Your mock history didn\'t load. Retry to see your attempts.';

export type SectionCardCopy = {
  id: SkillId;
  title: string;
  frenchTitle: string;
  badge: string;
  badgeTone: 'primary' | 'coral' | 'neutral';
  format: string;
  // The estimate's sample ("40 first tries in 90 days · low confidence, small sample").
  detail: string | null;
  last: string;
  drillHref: string;
};

/**
 * One section card. TCF and TEF show the NCLC estimate (coral when it sits
 * below the learner's NCLC target); DELF/DALF shows the last mock score.
 */
export function sectionCard(exam: ExamGoalDetail, section: ExamOverviewSection, target: ExamOverview['target'], windowDays = 90): SectionCardCopy {
  let badge: string;
  let badgeTone: SectionCardCopy['badgeTone'] = 'neutral';
  if (exam === 'delf_dalf') {
    badge = section.last_attempt ? attemptScore(section.last_attempt) : 'No attempt';
    if (section.last_attempt?.score !== null && section.last_attempt?.score !== undefined) badgeTone = 'primary';
  } else if (section.estimate) {
    badge = estimateLabel(section.estimate);
    const point = section.estimate.point === 'below_4' ? 3 : section.estimate.point;
    badgeTone = target?.scale === 'nclc' && point < target.score ? 'coral' : 'primary';
  } else {
    badge = 'No estimate yet';
  }
  return {
    id: section.skill,
    title: section.label,
    frenchTitle: FRENCH_NAMES[exam][section.key],
    badge,
    badgeTone,
    format: `${section.format} · ${section.minutes} min`,
    detail: exam !== 'delf_dalf' && section.estimate ? estimateNote(section.estimate, windowDays) : null,
    last: section.last_attempt ? `Last mock: ${shortDate(section.last_attempt.date)}` : 'No mock yet',
    drillHref: section.drill_link,
  };
}

export type HistoryRowCopy = { id: string; date: string; section: string; score: string; estimate: string; href: string };

/** Mock history rows, as the table prints them. */
export function historyRows(history: ExamOverviewAttempt[]): HistoryRowCopy[] {
  return history.map(row => ({
    id: `${row.session_id}:${row.section}`,
    date: shortDate(row.date),
    section: row.label,
    score: attemptScore(row),
    estimate: row.estimated_nclc === null ? '—' : bandLabel(row.estimated_nclc),
    href: row.review_link,
  }));
}

/** NCLC estimates are for TCF and TEF Canada; DELF/DALF report CEFR. */
export function showsNclc(exam: ExamGoalDetail): boolean {
  return exam !== 'delf_dalf';
}
