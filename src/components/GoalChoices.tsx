// FRA-250 goal step, shared with Profile (FRA-268): exam and life goals as
// choice cards, then the follow-up chips (exam timing, or daily time) and a
// preview of what the plan will lead with.
import React from 'react';
import {
  EVERYDAY_GOALS, EXAM_GOALS, followUp, followUpValue, goalFamily, pickFollowUp, pickGoal, planPreview,
  type GoalDraft, type GoalOption,
} from '../presenters/onboarding.presenter';
import type { GoalDetail } from '../types';
import { Box, CardGrid, ChipGroup, ChoiceCardGroup, Panel, SectionHeader } from './ui';

const cards = <V extends GoalDetail>(options: readonly GoalOption<V>[]) => options.map(option => ({ value: option.value, title: option.title, blurb: option.blurb, tag: { label: option.tag } }));

export type GoalChoicesProps = { draft: GoalDraft; onDraft: (draft: GoalDraft) => void; disabled: boolean };

// Step 1's body: exam and life goals, then the follow-up chips and a preview
// of what the plan will lead with.
export function GoalChoices({ draft, onDraft, disabled }: GoalChoicesProps) {
  const goal = draft.goal;
  const family = goal ? goalFamily(goal) : null;
  const follow = goal ? followUp(goal) : null;
  const preview = goal ? planPreview(goal, draft.examWindow) : null;
  return (
    <>
      <ChoiceCardGroup
        showLabel
        label="I have an exam coming up"
        options={cards(EXAM_GOALS)}
        value={family === 'exam' ? goal : null}
        onChange={value => onDraft(pickGoal(draft, value))}
        columns={3}
        disabled={disabled}
      />
      <ChoiceCardGroup
        showLabel
        label="I’m learning for life"
        options={cards(EVERYDAY_GOALS)}
        value={family === 'everyday' ? goal : null}
        onChange={value => onDraft(pickGoal(draft, value))}
        columns={3}
        disabled={disabled}
      />
      {follow && preview ? (
        <Panel tone="plain">
          <CardGrid min="md">
            <ChipGroup
              showLabel
              label={follow.title}
              hint={follow.hint}
              options={follow.options}
              value={followUpValue(draft)}
              onChange={value => onDraft(pickFollowUp(draft, value))}
              disabled={disabled}
            />
            <Box direction="column">
              <SectionHeader level={3} eyebrow="Your plan will lead with" title={preview.lead} meta={preview.detail} />
            </Box>
          </CardGrid>
        </Panel>
      ) : null}
    </>
  );
}
