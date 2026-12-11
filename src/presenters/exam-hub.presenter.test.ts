// FRA-277: Exam prep hub copy. Run with tsx (see test:chain).
import assert from 'node:assert/strict';
import {
  HISTORY_UNAVAILABLE, attemptScore, diplomaName, durationLabel, historyRows, isExamKind, nextMockCopy, overviewPath, readExam, sectionCard, shortDate, showsNclc, unavailableNote, mockStartHref, readMockLevel,
} from './exam-hub.presenter';
import type { ExamNextMock, ExamOverview, ExamOverviewAttempt, ExamOverviewSection } from './exam-hub.presenter';

// URL and API path.
assert.equal(readExam('?exam=tef_canada'), 'tef_canada');
assert.equal(readExam('?exam=ielts'), null);
assert.equal(readExam(''), null);
assert.equal(overviewPath(null), '/api/me/exam/overview');
assert.equal(overviewPath('delf_dalf'), '/api/me/exam/overview?exam=delf_dalf');
assert.ok(isExamKind('tcf_canada') && !isExamKind(null));

// Small formatters.
assert.equal(shortDate('2026-12-03T23:30:00Z'), '3 Dec');
assert.equal(shortDate('nonsense'), '');
assert.equal(diplomaName('B2'), 'DELF B2');
assert.equal(diplomaName('C1'), 'DALF C1');
assert.equal(durationLabel(45), '45 min');
assert.equal(durationLabel(120), '2 h');
assert.equal(durationLabel(140), '2 h 20 min');
assert.equal(attemptScore({ score: 6, max: 9, status: 'graded' }), '6 / 9');
assert.equal(attemptScore({ score: null, max: null, status: 'partial' }), 'Partly marked');
assert.equal(attemptScore({ score: null, max: null, status: 'ungraded' }), 'Awaiting feedback');
assert.equal(attemptScore({ score: null, max: null, status: 'pending' }), 'Report not opened yet', 'a finished mock without a report (FRA-274)');
assert.equal(showsNclc('tcf_canada'), true);
assert.equal(showsNclc('delf_dalf'), false);

// Hero: resume, start, unavailable for an exam with no papers, unavailable for a level.
const mock = (patch: Partial<ExamNextMock>): ExamNextMock => ({ status: 'unavailable', session_id: null, level: 'B1', section: null, section_label: null, started_at: null, link: null, ...patch });
const base: Pick<ExamOverview, 'exam' | 'exam_label' | 'level'> = { exam: 'delf_dalf', exam_label: 'DELF/DALF', level: 'B1' };
let hero = nextMockCopy({ ...base, next_mock: mock({ status: 'in_progress', session_id: 's1', section: 'PE', section_label: 'Production écrite', started_at: '2026-12-08T09:00:00Z', link: '/app/mock-exam' }) });
assert.deepEqual(hero, { eyebrow: 'DELF / DALF · full mock', title: 'Resume your DELF B1 mock', description: 'Next: Production écrite · started 8 Dec. The clock only runs inside a section.', action: { label: 'Resume mock', href: '/app/mock-exam' } });
hero = nextMockCopy({ ...base, next_mock: mock({ status: 'ready', minutes: 140, link: '/app/mock-exam' }) });
assert.equal(hero.title, 'Full DELF B1 mock');
assert.equal(hero.description, 'All four sections in French, about 2 h 20 min. You get a practice report at the end.');
assert.deepEqual(hero.action, { label: 'Start full mock', href: '/app/mock-exam?level=B1' }, 'the advertised level travels to the setup');
assert.equal(mockStartHref('/app/mock-exam?variant=quebec', 'C1'), '/app/mock-exam?variant=quebec&level=C1');
assert.equal(readMockLevel('?level=B1'), 'B1');
assert.equal(readMockLevel('?level=b1'), 'A1', 'only exact CEFR levels');
assert.equal(readMockLevel(''), 'A1');
hero = nextMockCopy({ ...base, next_mock: mock({ reason: 'no_paper_for_level' }) });
assert.equal(hero.action, null);
assert.match(hero.description, /No full DELF B1 paper is published yet/);
hero = nextMockCopy({ exam: 'tcf_canada', exam_label: 'TCF Canada', level: 'B1', next_mock: mock({ reason: 'no_papers_for_exam' }) });
assert.deepEqual([hero.eyebrow, hero.title, hero.action], ['TCF Canada · full mock', 'Full TCF Canada mock', null]);
assert.match(hero.description, /Full TCF Canada mocks aren't available yet/);

// A block the server couldn't load is not "nothing there".
assert.equal(unavailableNote([]), null);
assert.equal(unavailableNote(['history']), "Couldn't load your mock history. The rest of the page is up to date.");
assert.equal(unavailableNote(['estimates', 'history', 'next_mock']), "Couldn't load your next mock, your mock history and your estimates. The rest of the page is up to date.");
assert.equal(unavailableNote(['something_new']), null, 'unknown blocks are not named');
hero = nextMockCopy({ ...base, next_mock: mock({ reason: 'no_paper_for_level' }) }, true);
assert.deepEqual([hero.action, hero.description], [null, "We couldn't check for your next mock just now. Retry in a moment."], 'a failed check never says no paper exists');
assert.match(HISTORY_UNAVAILABLE, /didn't load/);

// Section cards.
const attempt = (patch: Partial<ExamOverviewAttempt>): ExamOverviewAttempt => ({ session_id: 's1', date: '2026-12-05T10:00:00Z', level: 'B1', section: 'CO', skill: 'ecouter', label: 'Listening', status: 'graded', score: 6, max: 9, estimated_nclc: null, review_link: '/app/exam-reports?session=s1', ...patch });
const section = (patch: Partial<ExamOverviewSection>): ExamOverviewSection => ({ skill: 'ecouter', key: 'CO', label: 'Listening', format: '39 multiple-choice questions', minutes: 35, estimate: null, last_attempt: null, drill_link: '/app/practice?skill=ecouter', ...patch });
let card = sectionCard('tcf_canada', section({ estimate: { low: 5, high: 7, point: 6, confidence: 'low', attempts: 12 } }), { score: 7, scale: 'nclc' });
assert.deepEqual(card, { id: 'ecouter', title: 'Listening', frenchTitle: 'Compréhension orale', badge: 'NCLC 5–7', badgeTone: 'coral', format: '39 multiple-choice questions · 35 min', detail: '12 first tries in 90 days · low confidence, small sample', last: 'No mock yet', drillHref: '/app/practice?skill=ecouter' });
card = sectionCard('tcf_canada', section({ estimate: { low: 7, high: 8, point: 8, confidence: 'fair', attempts: 60 } }), { score: 7, scale: 'nclc' });
assert.equal(card.badgeTone, 'primary', 'at or above target');
card = sectionCard('tef_canada', section({ key: 'PE', label: 'Writing' }), null);
assert.deepEqual([card.badge, card.badgeTone, card.frenchTitle], ['No estimate yet', 'neutral', 'Expression écrite']);
card = sectionCard('delf_dalf', section({ key: 'CE', label: 'Reading', last_attempt: attempt({ section: 'CE', score: 7 }) }), { score: 4, scale: 'cefr' });
assert.deepEqual([card.badge, card.badgeTone, card.frenchTitle, card.last], ['7 / 9', 'primary', 'Compréhension des écrits', 'Last mock: 5 Dec']);
card = sectionCard('delf_dalf', section({ key: 'PO', last_attempt: attempt({ section: 'PO', score: null, max: null, status: 'ungraded' }) }), null);
assert.deepEqual([card.badge, card.badgeTone], ['Awaiting feedback', 'neutral']);
card = sectionCard('delf_dalf', section({}), null);
assert.equal(card.badge, 'No attempt');
assert.equal(card.detail, null, 'no estimate sample for DELF/DALF');

// History rows.
assert.deepEqual(historyRows([attempt({ estimated_nclc: 7 }), attempt({ section: 'PE', label: 'Writing', score: null, max: null, status: 'ungraded' })]), [
  { id: 's1:CO', date: '5 Dec', section: 'Listening', score: '6 / 9', estimate: 'NCLC 7', href: '/app/exam-reports?session=s1' },
  { id: 's1:PE', date: '5 Dec', section: 'Writing', score: 'Awaiting feedback', estimate: '—', href: '/app/exam-reports?session=s1' },
]);
assert.deepEqual(historyRows([]), []);

console.log('exam-hub.presenter: ok (URL, formatters, hero states, section cards per exam, history rows)');
