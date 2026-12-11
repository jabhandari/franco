// FRA-250 presenter: where onboarding resumes, the goal step's choices and
// copy, and how a chosen goal reads (onboarding plan step and Profile).
// Pure functions, no JSX.
import type {
  DailyMinutes, EverydayGoalDetail, ExamGoalDetail, ExamWindow, GoalDetail, LearnerGoals, LearningGoal,
} from '../types';
import type { UpdateProfileRequest } from '../api/client';

/** The profile fields onboarding reads (GET /api/me `profile`). */
export type OnboardingProfile = Pick<LearnerGoals, 'learning_goal' | 'goal_detail' | 'exam_window' | 'daily_minutes' | 'onboarding_completed_at'> & {
  current_level: string | null;
  placement_status: string;
};

/**
 * goal, level, plan: the three steps for a new learner.
 * goal-prompt: an existing learner with a level but no goal answers the goal
 * question once. done: onboarding is finished.
 */
export type OnboardingStage = 'goal' | 'level' | 'plan' | 'goal-prompt' | 'done';

export type GoalOption<V extends GoalDetail> = { value: V; title: string; blurb: string; tag: string };
export type FollowUpChip = { value: string; label: string };
export type FollowUp = { title: string; hint: string; options: FollowUpChip[] };
export type GoalDraft = { goal: GoalDetail | null; examWindow: ExamWindow | null; dailyMinutes: DailyMinutes | null };
export type PlanPreview = { lead: string; detail: string };
export type GoalSummary = { title: string; note: string };
export type LevelSummary = { value: string; note: string };

export const EXAM_GOALS: readonly GoalOption<ExamGoalDetail>[] = [
  { value: 'tcf_canada', title: 'TCF Canada', blurb: 'For Express Entry and citizenship. Four sections scored on the NCLC scale.', tag: 'Target NCLC 5–10' },
  { value: 'tef_canada', title: 'TEF Canada', blurb: 'The alternative IRCC test. Same skills, different task formats and timing.', tag: 'Target NCLC 5–10' },
  { value: 'delf_dalf', title: 'DELF / DALF', blurb: 'The lifelong diplomas from A1 to C2, for study or work in France.', tag: 'A1 to C2 diploma' },
];
export const EVERYDAY_GOALS: readonly GoalOption<EverydayGoalDetail>[] = [
  { value: 'travel', title: 'Travel & everyday', blurb: 'Order, ask, chat. The French you need for a trip or a new neighbourhood.', tag: 'Speaking first' },
  { value: 'move', title: 'Moving or working', blurb: 'Settling in Québec or France: forms, workplaces, local accents.', tag: 'France · Québec' },
  { value: 'fun', title: 'Just for the love of it', blurb: 'Stories, words and puzzles at your own pace, with no deadline.', tag: 'Relaxed pace' },
];

const EXAM_WINDOWS: readonly { value: ExamWindow; label: string; note: string }[] = [
  { value: 'lt_1m', label: 'In under 1 month', note: 'Exam in under a month' },
  { value: '1_3m', label: '1–3 months', note: 'Exam in 1–3 months' },
  { value: '3_6m', label: '3–6 months', note: 'Exam in 3–6 months' },
  { value: 'none', label: 'No date yet', note: 'No exam date yet' },
];
const DAILY_MINUTES: readonly DailyMinutes[] = [5, 10, 20, 30];
const EVERYDAY_LEADS: Record<EverydayGoalDetail, string> = {
  travel: 'Speaking and listening for real situations',
  move: 'Practical French with your region’s accent',
  fun: 'Stories, words of the day and puzzles',
};

const isExamGoal = (goal: GoalDetail): goal is ExamGoalDetail => EXAM_GOALS.some(option => option.value === goal);
export const goalFamily = (goal: GoalDetail): LearningGoal => (isExamGoal(goal) ? 'exam' : 'everyday');

/** "30+ min a day" for 30, the top of the range. */
export function minutesLabel(minutes: DailyMinutes): string {
  return `${minutes}${minutes === 30 ? '+' : ''} min a day`;
}

function goalComplete(profile: OnboardingProfile): boolean {
  if (!profile.learning_goal || !profile.goal_detail) return false;
  return profile.learning_goal === 'exam' ? profile.exam_window !== null : profile.daily_minutes !== null;
}

/** Where onboarding opens: the first step not yet saved on the profile. */
export function onboardingStage(profile: OnboardingProfile | null): OnboardingStage {
  if (!profile) return 'goal';
  if (profile.onboarding_completed_at) return 'done';
  const hasLevel = profile.placement_status === 'complete' || profile.placement_status === 'skipped' || profile.current_level !== null;
  if (!goalComplete(profile)) return hasLevel ? 'goal-prompt' : 'goal';
  return hasLevel ? 'plan' : 'level';
}

/** The saved goal, to prefill the goal step on Back or resume. */
export function draftFromProfile(profile: OnboardingProfile | null): GoalDraft {
  const goal = profile?.goal_detail ?? null;
  return {
    goal,
    examWindow: goal && isExamGoal(goal) ? profile?.exam_window ?? null : null,
    dailyMinutes: profile?.daily_minutes ?? null,
  };
}

/** Pick a goal. The follow-up starts on its second chip, as designed
 *  (1–3 months, 10 min a day), unless one is already chosen. */
export function pickGoal(draft: GoalDraft, goal: GoalDetail): GoalDraft {
  return isExamGoal(goal)
    ? { goal, examWindow: draft.examWindow ?? '1_3m', dailyMinutes: draft.dailyMinutes }
    : { goal, examWindow: null, dailyMinutes: draft.dailyMinutes ?? 10 };
}

export function draftReady(draft: GoalDraft): boolean {
  if (!draft.goal) return false;
  return isExamGoal(draft.goal) ? draft.examWindow !== null : draft.dailyMinutes !== null;
}

/** The follow-up chip row for the chosen goal: exam timing or daily time. */
export function followUp(goal: GoalDetail): FollowUp {
  if (isExamGoal(goal)) {
    return { title: 'When is your exam?', hint: 'We pace mock exams and weak-skill drills to your date.', options: EXAM_WINDOWS.map(({ value, label }) => ({ value, label })) };
  }
  return { title: 'How much time can you give it?', hint: 'Short, steady sessions beat long, rare ones.', options: DAILY_MINUTES.map(minutes => ({ value: String(minutes), label: minutesLabel(minutes) })) };
}

/** The chosen follow-up chip's value. */
export function followUpValue(draft: GoalDraft): string | null {
  if (!draft.goal) return null;
  if (isExamGoal(draft.goal)) return draft.examWindow;
  return draft.dailyMinutes === null ? null : String(draft.dailyMinutes);
}

/** Apply a follow-up chip to the draft. Unknown values change nothing. */
export function pickFollowUp(draft: GoalDraft, value: string): GoalDraft {
  if (!draft.goal) return draft;
  if (isExamGoal(draft.goal)) {
    const timing = EXAM_WINDOWS.find(option => option.value === value);
    return timing ? { ...draft, examWindow: timing.value } : draft;
  }
  const minutes = DAILY_MINUTES.find(option => String(option) === value);
  return minutes === undefined ? draft : { ...draft, dailyMinutes: minutes };
}

/** "Your plan will lead with …". */
export function planPreview(goal: GoalDetail, examWindow: ExamWindow | null = null): PlanPreview {
  if (isExamGoal(goal)) {
    const name = goalTitle(goal);
    return {
      lead: examWindow === 'none' ? `${name} prep at a steady pace` : `${name} prep, paced to your date`,
      detail: 'A weekly mock section, daily drills on your weakest skill, and lessons from your path to fill the gaps.',
    };
  }
  return {
    lead: EVERYDAY_LEADS[goal],
    detail: 'Today’s lesson from your path, one story, and five new words. The exam tools stay one click away if you ever need them.',
  };
}

/** POST /api/me/profile body for the goal step. Moving to an everyday goal
 *  clears the exam fields on the server. */
export function goalRequest(draft: GoalDraft): UpdateProfileRequest | null {
  if (!draft.goal || !draftReady(draft)) return null;
  if (isExamGoal(draft.goal)) return { learning_goal: 'exam', goal_detail: draft.goal, exam_window: draft.examWindow };
  return { learning_goal: 'everyday', goal_detail: draft.goal, daily_minutes: draft.dailyMinutes };
}

export function goalTitle(goal: GoalDetail): string {
  return [...EXAM_GOALS, ...EVERYDAY_GOALS].find(option => option.value === goal)?.title ?? goal;
}

/** The saved goal as a title and a note ("TCF Canada", "Exam in 1–3 months"). */
export function goalSummary(profile: Pick<LearnerGoals, 'goal_detail' | 'exam_window' | 'daily_minutes'> | null): GoalSummary | null {
  if (!profile?.goal_detail) return null;
  const goal = profile.goal_detail;
  if (isExamGoal(goal)) {
    const timing = EXAM_WINDOWS.find(option => option.value === profile.exam_window);
    return { title: goalTitle(goal), note: timing?.note ?? 'Exam date not set' };
  }
  return { title: goalTitle(goal), note: profile.daily_minutes ? minutesLabel(profile.daily_minutes) : 'No daily time set' };
}

/** The starting level on the plan step. */
export function levelSummary(profile: Pick<OnboardingProfile, 'current_level' | 'placement_status'>, score: { score: number; total: number } | null = null): LevelSummary {
  const value = profile.current_level ?? 'A1';
  if (profile.placement_status === 'skipped') return { value, note: 'Starting from zero' };
  if (score) return { value, note: `From your placement: ${score.score} of ${score.total} right` };
  return { value, note: profile.placement_status === 'complete' ? 'From your placement' : 'Your current level' };
}

/** Profile's placement fact. */
export function placementLabel(status: string | undefined): string {
  if (status === 'complete') return 'Placement complete';
  if (status === 'skipped') return 'Started as a beginner';
  return 'Placement pending';
}
