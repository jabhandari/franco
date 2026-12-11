// FRA-250: onboarding resume and goal copy. Run with tsx (in npm test).
import assert from 'node:assert/strict';
import {
  EVERYDAY_GOALS, EXAM_GOALS, draftFromProfile, draftReady, followUp, followUpValue, goalFamily, goalRequest,
  goalSummary, levelSummary, minutesLabel, onboardingStage, pickFollowUp, pickGoal, placementLabel, planPreview,
  type OnboardingProfile,
} from './onboarding.presenter';

const fresh: OnboardingProfile = {
  learning_goal: null, goal_detail: null, exam_window: null, daily_minutes: null, onboarding_completed_at: null,
  current_level: null, placement_status: 'not_started',
};
const examGoal: OnboardingProfile = { ...fresh, learning_goal: 'exam', goal_detail: 'tcf_canada', exam_window: '1_3m' };
const lifeGoal: OnboardingProfile = { ...fresh, learning_goal: 'everyday', goal_detail: 'travel', daily_minutes: 10 };

// Resume at the first step not saved yet.
assert.equal(onboardingStage(null), 'goal');
assert.equal(onboardingStage(fresh), 'goal');
assert.equal(onboardingStage({ ...fresh, learning_goal: 'exam', goal_detail: 'tcf_canada' }), 'goal', 'goal without timing is not saved yet');
assert.equal(onboardingStage(examGoal), 'level');
assert.equal(onboardingStage(lifeGoal), 'level');
assert.equal(onboardingStage({ ...lifeGoal, current_level: 'B1', placement_status: 'complete' }), 'plan');
assert.equal(onboardingStage({ ...lifeGoal, current_level: 'A1', placement_status: 'skipped' }), 'plan');
assert.equal(onboardingStage({ ...lifeGoal, current_level: 'A1', placement_status: 'skipped', onboarding_completed_at: '2026-12-08T10:00:00Z' }), 'done');
// Existing learners: a level but no goal gets the one-time goal prompt.
assert.equal(onboardingStage({ ...fresh, current_level: 'B1', placement_status: 'complete' }), 'goal-prompt');
assert.equal(onboardingStage({ ...fresh, current_level: 'A2' }), 'goal-prompt');
assert.equal(onboardingStage({ ...fresh, onboarding_completed_at: '2026-12-08T10:00:00Z' }), 'done', 'skipped prompt stays done');

// Goal choices match the API values.
assert.deepEqual(EXAM_GOALS.map(goal => goal.value), ['tcf_canada', 'tef_canada', 'delf_dalf']);
assert.deepEqual(EVERYDAY_GOALS.map(goal => goal.value), ['travel', 'move', 'fun']);
assert.equal(goalFamily('delf_dalf'), 'exam');
assert.equal(goalFamily('fun'), 'everyday');

// Draft: picking a goal preselects the second follow-up chip; switching keeps earlier choices.
const empty = draftFromProfile(null);
assert.deepEqual(empty, { goal: null, examWindow: null, dailyMinutes: null });
assert.equal(draftReady(empty), false);
const exam = pickGoal(empty, 'tef_canada');
assert.deepEqual(exam, { goal: 'tef_canada', examWindow: '1_3m', dailyMinutes: null });
assert.equal(draftReady(exam), true);
assert.equal(followUpValue(exam), '1_3m');
const life = pickGoal(pickFollowUp(exam, '3_6m'), 'move');
assert.deepEqual(life, { goal: 'move', examWindow: null, dailyMinutes: 10 });
assert.deepEqual(pickFollowUp(life, '30'), { goal: 'move', examWindow: null, dailyMinutes: 30 });
assert.deepEqual(pickFollowUp(life, '25'), life, 'unknown chip changes nothing');
assert.equal(followUpValue(pickFollowUp(life, '5')), '5');
assert.deepEqual(draftFromProfile({ ...examGoal, daily_minutes: 20 }), { goal: 'tcf_canada', examWindow: '1_3m', dailyMinutes: 20 });

// Follow-up rows.
assert.deepEqual(followUp('tcf_canada').options.map(chip => chip.label), ['In under 1 month', '1–3 months', '3–6 months', 'No date yet']);
assert.equal(followUp('tcf_canada').title, 'When is your exam?');
assert.deepEqual(followUp('fun').options.map(chip => chip.label), ['5 min a day', '10 min a day', '20 min a day', '30+ min a day']);
assert.deepEqual(followUp('fun').options.map(chip => chip.value), ['5', '10', '20', '30']);
assert.equal(minutesLabel(30), '30+ min a day');

// Plan preview.
assert.equal(planPreview('tcf_canada', '1_3m').lead, 'TCF Canada prep, paced to your date');
assert.equal(planPreview('delf_dalf', 'none').lead, 'DELF / DALF prep at a steady pace');
assert.equal(planPreview('move').lead, 'Practical French with your region’s accent');
assert.match(planPreview('fun').detail, /five new words/);

// Request bodies.
assert.equal(goalRequest(empty), null);
assert.deepEqual(goalRequest(exam), { learning_goal: 'exam', goal_detail: 'tef_canada', exam_window: '1_3m' });
assert.deepEqual(goalRequest(life), { learning_goal: 'everyday', goal_detail: 'move', daily_minutes: 10 });

// Summaries for the plan step and Profile.
assert.deepEqual(goalSummary(examGoal), { title: 'TCF Canada', note: 'Exam in 1–3 months' });
assert.deepEqual(goalSummary(lifeGoal), { title: 'Travel & everyday', note: '10 min a day' });
assert.equal(goalSummary(fresh), null);
assert.equal(goalSummary(null), null);
assert.deepEqual(levelSummary({ current_level: 'A1', placement_status: 'skipped' }), { value: 'A1', note: 'Starting from zero' });
assert.deepEqual(levelSummary({ current_level: 'B1', placement_status: 'complete' }, { score: 6, total: 10 }), { value: 'B1', note: 'From your placement: 6 of 10 right' });
assert.deepEqual(levelSummary({ current_level: 'B1', placement_status: 'complete' }), { value: 'B1', note: 'From your placement' });
assert.deepEqual(levelSummary({ current_level: null, placement_status: 'not_started' }), { value: 'A1', note: 'Your current level' });
assert.deepEqual(['complete', 'skipped', 'not_started', undefined].map(placementLabel), ['Placement complete', 'Started as a beginner', 'Placement pending', 'Placement pending']);

console.log('onboarding.presenter: ok (resume stage, goal draft, follow-ups, plan preview, requests, summaries)');
