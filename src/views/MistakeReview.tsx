import React from 'react';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import type { MistakesResponse } from '../api/client';
import { useApiResource } from '../hooks/useApi';
import { viewPaths } from '../routing';
import {
  deckCounts, dueRows, mistakeChips, mistakeLessonHref, mistakeNote, mistakePosition, mistakesLede, mistakesPath,
  missedOnLabel, nextBatchSummary, nextLabel, roundSummary, type MistakeFilter,
} from '../presenters/mistakes.presenter';
import { ExerciseCard, type AttemptResult } from '../components/exercises/ExerciseCard';
import {
  AudioPlayer, Box, Button, Callout, ChipGroup, CountList, EmptyState, MistakeCard, PageHeader, PageSkeleton, Panel,
  RequestStatus, SectionHeader, SplitLayout,
} from '../components/ui';
import type { NavigateHandler } from '../components/ui/AppLink';

type MistakeReviewProps = {
  token?: string | null;
  onNavigate: NavigateHandler;
};

// One pass through the deck. A right answer leaves the deck for today; a
// miss or a skip comes back in the next round, as the server keeps it due.
type Run = {
  // The response this run belongs to: a new load (another filter) starts afresh.
  source: MistakesResponse | null;
  round: readonly string[];
  roundNo: number;
  index: number;
  // This round's answers, by item id: right or not.
  answered: Readonly<Record<string, boolean>>;
  // Right this visit, across rounds; they leave the counts.
  right: ReadonlySet<string>;
};

const freshRun = (source: MistakesResponse | null): Run => ({
  source, round: source?.items.map(item => item.entry.id) ?? [], roundNo: 1, index: 0, answered: {}, right: new Set(),
});

// FRA-51: Practice's mistake review, one due mistake at a time. Answers go
// through the same attempts call as Practice, so the schedule moves as it
// always does: right pushes the item to a later day, wrong keeps it due.
export function MistakeReview({ token, onNavigate }: MistakeReviewProps) {
  const [filter, setFilter] = React.useState<MistakeFilter>('all');
  const deck = useApiResource<MistakesResponse>(mistakesPath(filter === 'all' ? null : filter), token);
  const data = deck.data;
  const [stored, setRun] = React.useState<Run>(() => freshRun(null));
  const run = stored.source === data ? stored : freshRun(data);
  // Functional, so an answer that lands after a skip can't undo the skip.
  const update = (change: (current: Run) => Partial<Run>) => setRun(previous => {
    const current = previous.source === data ? previous : freshRun(data);
    return { ...current, ...change(current) };
  });

  const counts = data ? deckCounts(data, run.right) : null;
  const items = new Map(data?.items.map(item => [item.entry.id, item]) ?? []);
  const id = run.round[run.index];
  const item = id ? items.get(id) ?? null : null;
  const answered = id !== undefined && id in run.answered;
  const last = run.index === run.round.length - 1;
  const left = run.round.filter(roundId => !run.right.has(roundId)).length;
  const tried = Object.keys(run.answered).length;
  const rightThisRound = Object.values(run.answered).filter(Boolean).length;

  function onResult(itemId: string, result: AttemptResult) {
    const correct = result.correct;
    if (result.error || correct === undefined) return;
    update(current => {
      const right = new Set(current.right);
      if (correct) right.add(itemId); else right.delete(itemId);
      return { answered: { ...current.answered, [itemId]: correct }, right };
    });
  }
  function again() {
    update(current => ({ round: current.round.filter(roundId => !current.right.has(roundId)), roundNo: current.roundNo + 1, index: 0, answered: {} }));
  }

  const header = (
    <>
      <Box direction="row">
        <Button variant="link" icon={ArrowLeft} href={viewPaths.practice} onNavigate={onNavigate}>Practice</Button>
      </Box>
      <PageHeader variant="v2" title="Review your mistakes" lede={counts ? mistakesLede(counts.total) : undefined} />
    </>
  );
  if (!data) {
    return (
      <Box as="section" direction="column" gap="lg">
        {header}
        <RequestStatus slow={deck.slow} error={deck.error} onRetry={deck.retry} />
        {deck.loading ? <PageSkeleton label="Loading your mistakes…" /> : null}
      </Box>
    );
  }
  if (!counts?.total && filter === 'all' && !run.right.size) {
    return (
      <Box as="section" direction="column" gap="lg">
        {header}
        <EmptyState
          icon={CheckCircle2}
          title="No mistakes to review"
          text="Questions you miss in Practice and sessions come back here on a spaced schedule until they stick."
          action={<Button variant="secondary" href={viewPaths.practice} onNavigate={onNavigate}>Back to Practice</Button>}
        />
      </Box>
    );
  }

  const summary = roundSummary(rightThisRound, tried, left);
  // The counts cover every due mistake while items stops at the page, so a
  // finished page can still leave some due — in this filter, not just overall.
  // Answering the fetched page right pushes those items out, so refetching
  // returns the next batch instead of the same one.
  const remaining = counts
    ? filter === 'all' ? counts.total : counts.skills.find(row => row.skill === filter)?.count ?? 0
    : 0;
  const done = left ? summary : remaining ? nextBatchSummary(remaining) : summary;
  const lesson = item ? mistakeLessonHref(item.topic) : null;
  const main = item ? (
    <MistakeCard
      key={`${id}:${run.roundNo}`}
      position={mistakePosition(run.index, run.round.length, item)}
      missedOn={missedOnLabel(item.missed_at)}
      note={mistakeNote(item)}
      answered={answered}
      autoFocus={run.index > 0 || run.roundNo > 1}
      nextLabel={nextLabel(answered, last)}
      onNext={() => update(current => ({ index: current.index + 1 }))}
      lesson={lesson ? { label: 'Open the lesson on this', href: lesson, onNavigate } : null}
    >
      {item.entry.type === 'listening' ? <AudioPlayer src={item.entry.media.find(media => media.kind === 'audio')?.url} emptyText="Audio is unavailable for this question." /> : null}
      <ExerciseCard entry={item.entry} token={token} onResult={result => onResult(item.entry.id, result)} />
    </MistakeCard>
  ) : (
    <EmptyState
      icon={CheckCircle2}
      title={done.title}
      text={done.text}
      action={left
        ? <Button variant="solid" onClick={again}>Go through them again</Button>
        : remaining
          ? <Button variant="solid" onClick={deck.refetch}>Continue with the next batch</Button>
          : <Button variant="secondary" href={viewPaths.practice} onNavigate={onNavigate}>Back to Practice</Button>}
    />
  );
  const rows = counts ? dueRows(counts.topics) : [];
  return (
    <Box as="section" direction="column" gap="lg">
      {header}
      <ChipGroup label="Filter by skill" options={mistakeChips(counts ?? data)} value={filter} onChange={setFilter} />
      <RequestStatus refreshing={deck.refreshing} slow={deck.slow} error={deck.error} onRetry={deck.retry} />
      <SplitLayout
        main={main}
        asideLabel="Today's review"
        aside={
          <>
            <Panel tone="plain">
              <Box direction="column" gap="sm">
                <SectionHeader title="Due today" />
                {rows.length ? <CountList label="Due today by topic" items={rows} /> : <Callout tone="neutral">Nothing left for today.</Callout>}
              </Box>
            </Panel>
            <Callout tone="info" title="Got one right?">
              It comes back later, at a longer gap each time. Miss it again and it stays in today's review.
            </Callout>
          </>
        }
      />
    </Box>
  );
}
