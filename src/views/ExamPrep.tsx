import React from 'react';
import { useApiResource } from '../hooks/useApi.js';
import { ESTIMATE_META, PRACTICE_GRADE } from '../presenters/estimate.presenter';
import {
  HISTORY_UNAVAILABLE, historyRows, nextMockCopy, overviewPath, readExam, sectionCard, showsNclc, unavailableNote, type ExamOverview,
} from '../presenters/exam-hub.presenter';
import type { ExamGoalDetail } from '../types';
import {
  Box, Callout, CardGrid, ContinueLessonCard, ExamSwitcher, LinkList, MockHistoryTable, PageHeader, PageSkeleton, Panel,
  RequestStatus, SectionHeader, SectionScoreCard, SplitLayout,
} from '../components/ui';
import type { NavigateHandler } from '../components/ui/AppLink';

type ExamPrepProps = {
  token: string | null;
  // The learner's learning goal ('exam' or 'everyday'); null when not chosen.
  goal: string | null;
  // Opens an app href without a reload (the shell's openHref).
  onNavigate: NavigateHandler;
  // Moves to an Exam prep location; replace keeps the exam switch out of history.
  onLocation: (params: URLSearchParams, replace?: boolean) => void;
};

// FRA-188 runs full mocks only, so a single timed section has nowhere to go yet.
const TIMED_NOTE = 'Timed single sections are not available yet; the full mock times every section.';

// /app/exam (FRA-277, board 4): the Exam prep hub. One call to
// GET /api/me/exam/overview (FRA-274) fills the exam switcher, the next full
// mock, the four sections (format, practice-grade estimate, last mock), the
// mock history and the "Know the exam" guides. ?exam= picks another exam
// than the learner's own; without it the server uses their goal.
export function ExamPrep({ token, goal, onNavigate, onLocation }: ExamPrepProps) {
  const [exam, setExam] = React.useState<ExamGoalDetail | null>(() => readExam(window.location.search));
  React.useEffect(() => {
    const onPopState = () => setExam(readExam(window.location.search));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const resource = useApiResource<ExamOverview>(overviewPath(exam), token);
  const overview = resource.data;
  const sectionsId = React.useId();
  const historyId = React.useId();
  const guidesId = React.useId();

  const pick = (next: ExamGoalDetail) => {
    setExam(next);
    onLocation(new URLSearchParams({ exam: next }), true);
  };

  if (goal !== null && goal !== 'exam') {
    return (
      <Box as="section" direction="column" gap="lg" aria-label="Exam prep">
        <PageHeader variant="v2" title="Exam prep" lede="Timed mocks, drills by task and a practice-grade estimate for TCF Canada, TEF Canada and DELF/DALF." />
        <Callout tone="neutral" action={{ label: 'Set an exam goal', href: '/app/profile', onNavigate }}>
          Exam prep is for learners preparing an exam. Choose an exam goal in your profile to open it.
        </Callout>
      </Box>
    );
  }

  const nclc = overview ? showsNclc(overview.exam) : false;
  // A block the server couldn't load comes back as an empty fallback, listed
  // in `unavailable`: say so and offer a retry, never "No mocks yet".
  const failed = overview?.unavailable ?? [];
  const hero = overview ? nextMockCopy(overview, failed.includes('next_mock')) : null;
  const partial = unavailableNote(failed);
  return (
    <Box as="section" direction="column" gap="lg" aria-label="Exam prep">
      <PageHeader
        variant="v2"
        title="Exam prep"
        lede="Timed mocks in the real format, drills by task, and a practice-grade estimate after every attempt."
        aside={overview ? <ExamSwitcher value={overview.exam} onChange={pick} /> : null}
      />
      <RequestStatus label="Exam prep" {...resource} onRetry={resource.retry} />
      {resource.loading && !overview ? <PageSkeleton label="Loading exam prep…" layout="cards" count={4} /> : null}
      {partial && !resource.error ? <RequestStatus label="Exam prep" error={partial} onRetry={resource.retry} /> : null}
      {overview && hero ? (
        <>
          <ContinueLessonCard
            eyebrow={hero.eyebrow}
            title={hero.title}
            description={hero.description}
            action={hero.action ? { ...hero.action, onNavigate } : undefined}
            secondaryAction={{ label: 'How scoring works', href: overview.scoring_guide }}
          />
          <Box as="section" direction="column" gap="md" aria-labelledby={sectionsId}>
            <SectionHeader
              id={sectionsId}
              title="Practise one section"
              meta={`${nclc ? ESTIMATE_META : `Last mock score per section · ${PRACTICE_GRADE}`}. ${TIMED_NOTE}`}
            />
            <CardGrid min="xs" aria-label={`${overview.exam_label} sections`}>
              {overview.sections.map(section => {
                const card = sectionCard(overview.exam, section, overview.target, overview.estimates?.window_days);
                return (
                  <SectionScoreCard
                    key={card.id}
                    title={card.title}
                    frenchTitle={card.frenchTitle}
                    badge={card.badge}
                    badgeTone={card.badgeTone}
                    format={card.format}
                    detail={card.detail ?? undefined}
                    last={card.last}
                    drillHref={card.drillHref}
                    timedNote={TIMED_NOTE}
                    onNavigate={onNavigate}
                  />
                );
              })}
            </CardGrid>
          </Box>
          <SplitLayout
            asideLabel="Know the exam"
            main={(
              <Panel tone="plain" aria-labelledby={historyId}>
                <SectionHeader id={historyId} title="Your mock history" meta="Practice-grade only; not an official exam score" />
                <MockHistoryTable
                  caption="Your mock history"
                  rows={historyRows(overview.history)}
                  showEstimate={nclc}
                  emptyText={failed.includes('history') ? HISTORY_UNAVAILABLE : overview.next_mock.status === 'unavailable'
                    ? 'No mocks yet. Your attempts will show here once a full mock is available for this exam.'
                    : 'No mocks yet. Finish a full mock to see each section here.'}
                  onNavigate={onNavigate}
                />
              </Panel>
            )}
            aside={(
              <Panel tone="plain" aria-labelledby={guidesId}>
                <SectionHeader id={guidesId} title="Know the exam" />
                <LinkList links={overview.guides.map(guide => ({ label: guide.title, href: guide.href }))} />
              </Panel>
            )}
          />
        </>
      ) : null}
    </Box>
  );
}
