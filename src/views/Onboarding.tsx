import React from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { saveProfile, type LearnerProfile, type UpdateProfileRequest } from '../api/client.js';
import { getErrorMessage } from '../presenters/format.presenter.js';
import {
  draftFromProfile, goalRequest, goalSummary, levelSummary, onboardingStage, planPreview, type GoalDraft,
} from '../presenters/onboarding.presenter';
import type { PlacementResult } from '../presenters/placement.presenter';
import { ActionStatus, Button, CardGrid, OnboardingStep, Panel, RequestStatus, SectionHeader, StatTile } from '../components/ui';
import { GoalChoices } from '../components/GoalChoices';
import { PlacementQuiz } from '../components/PlacementQuiz';

type Step = 'goal' | 'level' | 'plan' | 'goal-prompt';

type OnboardingProps = {
  token: string | null;
  profile: LearnerProfile | null;
  // A saved profile row, so the app shell sees each step as it lands.
  onProfile: (profile: LearnerProfile) => void;
  // Onboarding is complete: open Today.
  onDone: () => void;
  onLogout: () => void;
};

const RAIL: readonly { title: string; hint: string }[] = [
  { title: 'Your goal', hint: 'Why you’re learning' },
  { title: 'Your level', hint: '2-minute placement, or start from zero' },
  { title: 'Your plan', hint: 'What Today will lead with' },
];
const RAIL_INDEX: Record<Exclude<Step, 'goal-prompt'>, number> = { goal: 0, level: 1, plan: 2 };
const QUOTE = { french: 'Petit à petit, l’oiseau fait son nid.', english: 'Little by little, the bird builds its nest.' };
const EVERYTHING_OPEN = 'You can still open every lesson, story and exam paper, whatever you pick.';

// FRA-250: goal → level → plan, before the app shell. Each step saves to the
// profile, so a refresh reopens the first step not yet saved. Learners who
// already have a level but no goal answer the goal question once instead.
export function Onboarding({ token, profile, onProfile, onDone, onLogout }: OnboardingProps) {
  const [step, setStep] = React.useState<Step>(() => {
    const stage = onboardingStage(profile);
    return stage === 'done' ? 'plan' : stage;
  });
  const [draft, setDraft] = React.useState<GoalDraft>(() => draftFromProfile(profile));
  const [placement, setPlacement] = React.useState<PlacementResult | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState('');
  const [retry, setRetry] = React.useState<(() => void) | null>(null);

  async function save(body: UpdateProfileRequest, then: () => void): Promise<void> {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const payload = await saveProfile(body, token);
      if (payload.profile) onProfile(payload.profile);
      then();
    } catch (requestError) {
      setError(requestError instanceof Error ? getErrorMessage(requestError) : 'Could not save. Please try again.');
      setRetry(() => () => void save(body, then));
    } finally {
      setSaving(false);
    }
  }

  function saveGoal(extra: UpdateProfileRequest, then: () => void): void {
    const body = goalRequest(draft);
    if (!body) {
      setError('Pick the goal that fits you best, then continue.');
      setRetry(null);
      return;
    }
    void save({ ...body, ...extra }, then);
  }

  const go = (next: Step) => () => { setError(''); setStep(next); };
  const levelSet = profile?.placement_status === 'complete' || profile?.placement_status === 'skipped';
  const exit = { label: 'Log out', onClick: onLogout };
  const status = (
    <>
      {saving ? <ActionStatus label="Saving…" /> : null}
      <RequestStatus label="Setup" error={error} onRetry={() => retry?.()} />
    </>
  );

  if (step === 'goal' || step === 'goal-prompt') {
    const prompt = step === 'goal-prompt';
    const footer = prompt ? (
      <>
        <Button variant="solid" icon={ArrowRight} iconPosition="after" disabled={saving} onClick={() => saveGoal({ onboarding_completed: true }, onDone)}>Save my goal</Button>
        <Button variant="ghost" disabled={saving} onClick={() => void save({ onboarding_completed: true }, onDone)}>Skip for now</Button>
      </>
    ) : levelSet ? (
      <Button variant="solid" icon={ArrowRight} iconPosition="after" disabled={saving} onClick={() => saveGoal({}, go('plan'))}>Continue</Button>
    ) : (
      <>
        <Button variant="solid" icon={ArrowRight} iconPosition="after" disabled={saving} onClick={() => saveGoal({}, go('level'))}>Find my level: 2-minute placement</Button>
        <Button variant="secondary" disabled={saving} onClick={() => saveGoal({ placement_skipped: true }, go('plan'))}>I’m a complete beginner</Button>
      </>
    );
    return (
      <OnboardingStep
        steps={prompt ? [] : RAIL}
        current={RAIL_INDEX.goal}
        eyebrow={prompt ? 'One quick question' : 'Step 1 of 3'}
        title="What brings you to French?"
        lede={prompt ? 'Your answer shapes Today. Your level and progress stay as they are.' : `Your answer shapes your daily plan. ${EVERYTHING_OPEN}`}
        quote={QUOTE}
        exit={exit}
        footer={<>{footer}{status}</>}
      >
        <GoalChoices draft={draft} onDraft={next => { setError(''); setDraft(next); }} disabled={saving} />
      </OnboardingStep>
    );
  }

  if (step === 'level') {
    return (
      <OnboardingStep
        steps={RAIL}
        current={RAIL_INDEX.level}
        eyebrow="Step 2 of 3"
        title="Find your level"
        lede="Ten quick questions, A1 to B2. Nothing is graded: your result sets where lessons start."
        quote={QUOTE}
        exit={exit}
        footer={(
          <>
            <Button variant="ghost" icon={ArrowLeft} disabled={saving} onClick={go('goal')}>Back</Button>
            <Button variant="secondary" disabled={saving} onClick={() => void save({ placement_skipped: true }, go('plan'))}>I’m a complete beginner</Button>
            {status}
          </>
        )}
      >
        <PlacementQuiz
          token={token}
          onPlaced={result => {
            setPlacement(result);
            if (profile) onProfile({ ...profile, current_level: result.level, placement_status: 'complete' });
            setStep('plan');
          }}
        />
      </OnboardingStep>
    );
  }

  const goal = goalSummary(profile);
  const level = profile ? levelSummary(profile, placement) : null;
  const preview = profile?.goal_detail ? planPreview(profile.goal_detail, profile.exam_window) : null;
  return (
    <OnboardingStep
      steps={RAIL}
      current={RAIL_INDEX.plan}
      eyebrow="Step 3 of 3"
      title="Your plan is ready"
      lede="You can still open every lesson, story and exam paper."

      quote={QUOTE}
      exit={exit}
      footer={(
        <>
          <Button variant="solid" icon={ArrowRight} iconPosition="after" disabled={saving} onClick={() => void save({ onboarding_completed: true }, onDone)}>Start today’s plan</Button>
          <Button variant="ghost" icon={ArrowLeft} disabled={saving} onClick={go('goal')}>Change my goal</Button>
          {status}
        </>
      )}
    >
      <CardGrid min="sm">
        {goal ? <StatTile label="Your goal" value={goal.title} note={goal.note} /> : null}
        {level ? <StatTile label="Starting level" value={level.value} note={level.note} /> : null}
      </CardGrid>
      {preview ? (
        <Panel tone="plain">
          <SectionHeader eyebrow="Your plan will lead with" title={preview.lead} meta={preview.detail} />
        </Panel>
      ) : null}
    </OnboardingStep>
  );
}
