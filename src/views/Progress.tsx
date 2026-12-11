import React from 'react';
import { useApiResource } from '../hooks/useApi.js';
import {
  Box, CardGrid, PageHeader, PageSkeleton, Panel, RequestStatus, SectionHeader, SegmentedControl, SkillAccuracyList,
  StatTile, StreakHeatmap, Text, WeakConceptList,
} from '../components/ui';
import {
  answersLabel, bestStreakNote, DEFAULT_PROGRESS_RANGE, firstTryNote, heatmapFrom, heatmapTitle, learnedNote,
  PROGRESS_RANGE_OPTIONS, progressSummaryPath, reviewsValue, topicsNote, weakConceptRows, weakConceptsEmpty,
} from '../presenters/progress-summary.presenter';
import type { ProgressRange, ProgressSummary } from '../types';

type ProgressProps = {
  token?: string | null;
  onNavigate?: (href: string) => void;
};

// FRA-266: Progress from one GET /api/me/progress/summary per range. The
// server counts; the range picks answers, accuracy, skills, weak concepts
// and the heatmap. Level, streak and reviews are the same in every range.
export function Progress({ token, onNavigate }: ProgressProps) {
  const [range, setRange] = React.useState<ProgressRange>(DEFAULT_PROGRESS_RANGE);
  const resource = useApiResource<ProgressSummary>(progressSummaryPath(range), token);
  const summary = resource.data;
  const rangeControl = (
    <SegmentedControl label="Time range" options={PROGRESS_RANGE_OPTIONS} value={range} onChange={setRange} size="sm" />
  );
  return (
    <Box as="section" direction="column" gap="lg" aria-label="Progress">
      <PageHeader
        variant="v2"
        title="Progress"
        lede="Built only from answers you've submitted. No points for opening a page."
        aside={rangeControl}
      />
      <RequestStatus label="Progress" {...resource} onRetry={resource.retry} />
      {summary ? <ProgressBody summary={summary} onNavigate={onNavigate} /> : null}
      {!summary && resource.loading ? <PageSkeleton label="Loading progress…" layout="cards" count={4} /> : null}
    </Box>
  );
}

function ProgressBody({ summary, onNavigate }: { summary: ProgressSummary; onNavigate?: (href: string) => void }) {
  const heatId = React.useId();
  const skillsId = React.useId();
  const weakId = React.useId();
  const weak = weakConceptRows(summary.weak_concepts);
  return (
    <>
      <CardGrid min="xs" aria-label="Summary">
        <StatTile tone="navy" label="Current level" value={summary.level} note={topicsNote(summary)} />
        <StatTile label="Day streak" value={summary.streak.current} note={bestStreakNote(summary)} />
        <StatTile label={answersLabel(summary.range)} value={summary.answers} note={firstTryNote(summary)} />
        <StatTile label="Review cards" value={reviewsValue(summary)} note={learnedNote(summary)} />
      </CardGrid>
      <Panel tone="plain" aria-labelledby={heatId}>
        <SectionHeader id={heatId} title={heatmapTitle(summary.range)} meta="Darker = more answers that day" />
        <StreakHeatmap days={summary.heatmap} today={summary.today} from={heatmapFrom(summary)} size="lg" />
      </Panel>
      <CardGrid min="lg">
        <Panel tone="plain" aria-labelledby={skillsId}>
          <SectionHeader id={skillsId} title="Accuracy by skill" meta="First tries only." />
          <SkillAccuracyList skills={summary.skills.map(skill => ({ id: skill.skill, label: skill.label, accuracy: skill.accuracy }))} />
        </Panel>
        <Panel tone="plain" aria-labelledby={weakId}>
          <SectionHeader
            id={weakId}
            title="Concepts to strengthen"
            meta={weak.some(row => row.href) ? 'Where your answers were weakest. Each links to its lesson.' : 'Where your answers were weakest.'}
          />
          {weak.length
            ? <WeakConceptList concepts={weak} onNavigate={onNavigate} />
            : <Text variant="muted">{weakConceptsEmpty(summary)}</Text>}
        </Panel>
      </CardGrid>
    </>
  );
}
