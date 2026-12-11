import React from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react';
import { useApiResource } from '../hooks/useApi';
import { usePracticeInventory } from '../hooks/usePracticeInventory';
import { viewPaths } from '../routing';
import type { ContentItemCountsForLevel, MeResponse, MistakesResponse } from '../api/client';
import type { CefrLevel, PracticeFilterId, SkillId } from '../types';
import { CEFR_LEVELS } from '../presenters/levels.presenter';
import { PRACTICE_PAGE_SIZE } from '../presenters/learn.presenter';
import { isMistakesPath, MISTAKES_PATH, mistakesCalloutCopy } from '../presenters/mistakes.presenter';
import {
  practiceParams, practiceSkill, PRACTICE_SKILLS, questionNextLabel, questionPosition, questionTypeChips, questionTypeLinks,
  readPracticeLocation, recordResult, scenarioLinks, setDoneCopy, setTally, skillTileStats, type PracticeLocation, type SetResults,
} from '../presenters/practice.presenter';
import { ExerciseCard, type AttemptResult } from '../components/exercises/ExerciseCard';
import { MistakeReview } from './MistakeReview';
import {
  AudioPlayer, Box, Button, CardGrid, ChipGroup, EmptyState, Meter, PageHeader, PageSkeleton, Panel, QuestionCard, QuestionTypeChips,
  RequestStatus, ReviewCallout, SectionHeader, SegmentedControl, SkillTile, SpeakingPartnerCard, SplitLayout, StatTile, Text,
} from '../components/ui';
import type { NavigateHandler } from '../components/ui/AppLink';

type PracticeProps = {
  token?: string | null;
  // Opens an app href without a reload (the shell's openHref).
  onNavigate: NavigateHandler;
  // Moves to a Practice location; replace keeps the level filter out of history.
  onLocation: (params: URLSearchParams, replace?: boolean) => void;
};

const LEVEL_OPTIONS = CEFR_LEVELS.map(level => ({ value: level, label: level }));

// FRA-267: one Practice page. Without ?skill= it lists the skills at a level
// (?level=), the speaking partner, question types and the mistake review;
// with ?skill= it is that skill's questions (a Today drill link, a skill tile
// or a question type chip). The level defaults to the learner's own.
// /app/practice/mistakes is the mistake review (FRA-51).
export function Practice({ token, onNavigate, onLocation }: PracticeProps) {
  const [location, setLocation] = React.useState<PracticeLocation>(() => readPracticeLocation(window.location.search));
  const [mistakes, setMistakes] = React.useState(() => isMistakesPath(window.location.pathname));
  const [revision, setRevision] = React.useState(0);
  React.useEffect(() => {
    const onPopState = () => { setLocation(readPracticeLocation(window.location.search)); setMistakes(isMistakesPath(window.location.pathname)); };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const learnerResource = useApiResource<MeResponse>(`/api/me?practice=${revision}`, token);
  const learner = learnerResource.data;
  const ownLevel = CEFR_LEVELS.find(level => level === learner?.profile?.current_level) ?? null;
  const level = location.level ?? ownLevel;
  const go = (next: PracticeLocation, replace = false) => { setLocation(next); onLocation(practiceParams(next), replace); };

  if (mistakes) return <MistakeReview token={token} onNavigate={onNavigate} />;

  if (!level) {
    return (
      <Box as="section" direction="column" gap="lg">
        <PageHeader variant="v2" title="Practice" />
        <RequestStatus error={learnerResource.error} onRetry={learnerResource.retry} />
        {learnerResource.loading ? <PageSkeleton label="Loading practice…" /> : null}
      </Box>
    );
  }
  if (location.skill) {
    return (
      <PracticeQuestions
        key={`${location.skill}:${level}:${location.type ?? ''}`}
        token={token}
        skill={location.skill}
        level={level}
        type={location.type}
        onBack={() => go({ skill: null, level, type: null })}
        onLevel={next => go({ skill: location.skill, level: next, type: location.type }, true)}
        onAnswer={() => setRevision(value => value + 1)}
        onNavigate={onNavigate}
      />
    );
  }
  return (
    <PracticeHome
      token={token}
      level={level}
      learner={learner}
      learnerError={learnerResource.error}
      onRetryLearner={learnerResource.retry}
      onLevel={next => go({ skill: null, level: next, type: null }, true)}
      onNavigate={onNavigate}
    />
  );
}

type PracticeHomeProps = {
  token?: string | null;
  level: CefrLevel;
  learner: MeResponse | null;
  learnerError: string;
  onRetryLearner: () => void;
  onLevel: (level: CefrLevel) => void;
  onNavigate: NavigateHandler;
};

function PracticeHome({ token, level, learner, learnerError, onRetryLearner, onLevel, onNavigate }: PracticeHomeProps) {
  const skillsId = React.useId();
  const typesId = React.useId();
  // The mistake review's count: its counts alone, no items.
  const mistakes = useApiResource<MistakesResponse>('/api/me/mistakes?limit=0', token);
  const counts = useApiResource<ContentItemCountsForLevel>(`/api/content/v1/item-counts?level=${level}`, token);
  const types = counts.data ? questionTypeLinks(counts.data.byType, level) : [];
  const review = mistakesCalloutCopy(mistakes.data?.total ?? null);
  return (
    <Box as="section" direction="column" gap="lg">
      <PageHeader
        variant="v2"
        title="Practice"
        lede="Pick a skill and a level, or let us mix a 10-minute set from your weak spots."
        aside={<Button variant="solid" href={viewPaths.session} onNavigate={onNavigate} icon={ArrowRight} iconPosition="after">Mix me a 10-minute set</Button>}
      />
      <Box as="section" direction="column" gap="md" aria-labelledby={skillsId}>
        <Box direction="row" wrap justify="space-between" align="center" gap="sm">
          <SectionHeader id={skillsId} title="By skill" />
          <ChipGroup label="Level" options={LEVEL_OPTIONS} value={level} onChange={onLevel} />
        </Box>
        <RequestStatus error={learnerError} onRetry={onRetryLearner} />
        {learner ? (
          <CardGrid min="xs">
            {PRACTICE_SKILLS.map(skill => (
              <SkillTile
                key={skill.id}
                abbr={skill.abbr}
                name={skill.name}
                nameFr={skill.nameFr}
                blurb={skill.blurb}
                tone={skill.tone}
                {...skillTileStats(learner.skill_progress, skill.id, level)}
                href={`${viewPaths.practice}?${practiceParams({ skill: skill.id, level, type: null })}`}
                onNavigate={onNavigate}
              />
            ))}
          </CardGrid>
        ) : learnerError ? null : <PageSkeleton label="Loading skills…" />}
      </Box>
      <SpeakingPartnerCard
        eyebrow="Speaking partner"
        title="Have a real conversation, out loud"
        text="Pick a situation, talk, and get a transcript with corrections after each turn."
        scenarios={scenarioLinks(level)}
        onNavigate={onNavigate}
      />
      <CardGrid min="md">
        <Panel tone="plain" aria-labelledby={typesId}>
          <Box direction="column" gap="md">
            <SectionHeader id={typesId} title="By question type" meta={`Formats with questions at ${level}`} />
            <RequestStatus error={counts.error} onRetry={counts.retry} />
            {counts.loading ? <PageSkeleton label="Loading question types…" layout="chips" count={8} /> : null}
            {counts.data && types.length ? <QuestionTypeChips label={`Question types at ${level}`} items={types} onNavigate={onNavigate} /> : null}
            {counts.data && !types.length ? <Text variant="muted">No questions at {level} yet. Try another level.</Text> : null}
          </Box>
        </Panel>
        {mistakes.data || mistakes.error ? (
          <ReviewCallout
            title="Review your mistakes"
            text={mistakes.error ? 'Your mistakes could not be loaded. Try again in a moment.' : review.text}
            action={review.action ? { ...review.action, onNavigate } : null}
          />
        ) : null}
      </CardGrid>
    </Box>
  );
}

type PracticeQuestionsProps = {
  token?: string | null;
  skill: SkillId;
  level: CefrLevel;
  // A question type chip opens the skill with that type already on.
  type: PracticeFilterId | null;
  onBack: () => void;
  onLevel: (level: CefrLevel) => void;
  onAnswer: () => void;
  onNavigate: NavigateHandler;
  key?: React.Key;
};

// FRA-284: one skill's questions at a level, one at a time. A new level
// remounts the page (Practice keys it); a type change or Start over starts
// a new set, which forgets this visit's answers and reloads from the top.
function PracticeQuestions({ token, skill, level, type, onBack, onLevel, onAnswer, onNavigate }: PracticeQuestionsProps) {
  const [filters, setFilters] = React.useState<PracticeFilterId[]>(type ? [type] : []);
  const [run, setRun] = React.useState(0);
  const info = practiceSkill(skill);
  const counts = useApiResource<ContentItemCountsForLevel>(`/api/content/v1/item-counts?level=${level}`, token);
  const startOver = () => setRun(value => value + 1);
  return (
    <Box as="section" direction="column" gap="lg">
      <Box direction="row">
        <Button variant="link" icon={ArrowLeft} onClick={onBack}>All skills</Button>
      </Box>
      <PageHeader
        variant="v2"
        eyebrow={`Practice · ${info.nameFr}`}
        title={info.name}
        lede={info.blurb}
        aside={<SegmentedControl label="Level" size="sm" options={LEVEL_OPTIONS} value={level} onChange={onLevel} />}
      />
      <Box direction="row" wrap justify="space-between" align="center" gap="sm">
        <ChipGroup multiple label="Question types" options={questionTypeChips(skill, counts.data?.byType ?? null)} value={filters} onChange={setFilters} />
        <Button variant="secondary" onClick={startOver}>Start over</Button>
      </Box>
      <QuestionSet
        key={`${filters.join(',')}:${run}`}
        token={token}
        skill={skill}
        level={level}
        filters={filters}
        onAnswer={onAnswer}
        onNavigate={onNavigate}
        onStartOver={startOver}
        onBack={onBack}
        onClearTypes={() => setFilters([])}
      />
    </Box>
  );
}

type QuestionSetProps = {
  token?: string | null;
  skill: SkillId;
  level: CefrLevel;
  filters: PracticeFilterId[];
  onAnswer: () => void;
  onNavigate: NavigateHandler;
  onStartOver: () => void;
  onBack: () => void;
  onClearTypes: () => void;
  key?: React.Key;
};

// Where the learner is: the inventory page and the question on it.
type Cursor = { page: number; index: number; done: boolean };

function QuestionSet({ token, skill, level, filters, onAnswer, onNavigate, onStartOver, onBack, onClearTypes }: QuestionSetProps) {
  const inventory = usePracticeInventory(skill, level, true, token, filters);
  const [cursor, setCursor] = React.useState<Cursor>({ page: 0, index: 0, done: false });
  const [results, setResults] = React.useState<SetResults>({});
  // Focus follows the learner once they move past the first question.
  const [moved, setMoved] = React.useState(false);

  if (inventory.loading) {
    return (
      <>
        <RequestStatus slow={inventory.slow} onRetry={inventory.retry} />
        <PageSkeleton label="Loading questions…" layout="list" />
      </>
    );
  }
  if (inventory.error) return <RequestStatus error={inventory.error} onRetry={inventory.retry} />;
  if (!inventory.items.length) {
    return (
      <Box direction="column" gap="sm" align="start">
        <Text variant="muted">No questions match this level{filters.length ? ' and these types' : ''}. Try another level{filters.length ? ' or clear the types' : ''}.</Text>
        <Box direction="row" gap="sm" wrap>
          <Button variant="secondary" onClick={onBack}>Choose another level</Button>
          {filters.length ? <Button variant="ghost" onClick={onClearTypes}>Clear types</Button> : null}
        </Box>
      </Box>
    );
  }

  // A newly loaded page starts at its first question.
  const index = cursor.page === inventory.page ? cursor.index : 0;
  const item = inventory.items[Math.min(index, inventory.items.length - 1)];
  const lastOnPage = index >= inventory.items.length - 1;
  const lastPage = inventory.page >= inventory.pageCount - 1;
  const answered = item.id in results;
  const tally = setTally(results, inventory.total);

  function next() {
    setMoved(true);
    if (!lastOnPage) setCursor({ page: inventory.page, index: index + 1, done: false });
    else if (!lastPage) void inventory.goToPage(inventory.page + 1);
    else setCursor(current => ({ ...current, done: true }));
  }
  function onResult(id: string, result: AttemptResult) {
    if (result.error) return;
    setResults(current => recordResult(current, id, result));
    onAnswer();
  }

  const doneCopy = setDoneCopy(tally);
  const main = cursor.done ? (
    <EmptyState
      icon={CheckCircle2}
      title={doneCopy.title}
      text={doneCopy.text}
      action={
        <Box direction="row" gap="sm" wrap justify="center">
          <Button variant="solid" onClick={onStartOver}>Start over</Button>
          <Button variant="secondary" onClick={onBack}>All skills</Button>
        </Box>
      }
    />
  ) : (
    <Box direction="column" gap="sm">
      <RequestStatus slow={inventory.slow && inventory.loadingPage} refreshing={inventory.loadingPage} error={inventory.pageError} onRetry={inventory.retryPage} />
      <QuestionCard
        key={item.id}
        position={questionPosition(inventory.page * PRACTICE_PAGE_SIZE + index + 1, inventory.total, item.type)}
        answered={answered}
        nextLabel={questionNextLabel(answered, lastOnPage && lastPage)}
        onNext={next}
        busy={inventory.loadingPage}
        autoFocus={moved}
      >
        {item.type === 'listening' ? <AudioPlayer src={item.media?.find(media => media.kind === 'audio')?.url} emptyText="Audio is unavailable for this question." /> : null}
        <ExerciseCard entry={item} token={token} onResult={result => onResult(item.id, result)} />
      </QuestionCard>
    </Box>
  );
  return (
    <SplitLayout
      main={main}
      asideLabel="This set"
      aside={
        <>
          <Panel tone="plain">
            <Box direction="column" gap="md">
              <SectionHeader title="This set" />
              <CardGrid min="2xs">
                <StatTile label="Answered" value={tally.answered} />
                <StatTile label="Right first time" value={tally.right} />
              </CardGrid>
              <Meter label={`${tally.answered} of ${inventory.total} answered`} value={tally.percent} valueLabel={`${tally.left} to go`} />
            </Box>
          </Panel>
          {tally.missed ? (
            <ReviewCallout
              title={`${tally.missed} to look at again`}
              text="Questions you miss here join Review your mistakes and come back on a spaced schedule."
              action={{ label: 'Review your mistakes', href: MISTAKES_PATH, onNavigate }}
            />
          ) : null}
        </>
      }
    />
  );
}
