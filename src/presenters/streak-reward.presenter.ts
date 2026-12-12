// FRA-292: what the learner sees when a counted completion comes back with
// a streak reward. Pure display logic — the moment to show, its copy, the
// confetti size, and the once-a-day celebration key. No JSX, no DOM.
import type { StreakReward, StreakSource } from '../api/streak-events';

/**
 * - 'celebrate': the Week Builder pop-up — the first whole finish of the day.
 * - 'toast': a small non-blocking "Day N" note — an answer lit the day.
 * - null: nothing beyond the answer's own flame.
 */
export type RewardMoment = 'celebrate' | 'toast' | null;

export function rewardMoment(reward: StreakReward, celebratedToday: boolean): RewardMoment {
  if (reward.finish && !celebratedToday) return 'celebrate';
  if (reward.extended_today) return 'toast';
  return null;
}

export function dayLabel(current: number): string {
  return current === 1 ? '1-day streak' : `${current}-day streak`;
}

type Copy = { title: string; french: string };

const FINISH_COPY: Partial<Record<StreakSource, Copy>> = {
  lesson: { title: 'Lesson complete!', french: 'Tu as fini ta leçon !' },
  story: { title: 'Story finished!', french: 'Tu as fini une histoire !' },
  game: { title: 'Run complete!', french: 'Belle partie !' },
  placement: { title: 'Placement done!', french: 'Ton niveau est prêt !' },
};

/** Pop-up headline: the finish is the news, the streak is the supporting line. */
export function celebrationCopy(source: StreakSource): Copy {
  return FINISH_COPY[source] ?? { title: 'Nice work!', french: 'Bien joué !' };
}

/** Toast line, e.g. "Day 4 — streak lit" or the milestone. */
export function toastTitle(reward: StreakReward): string {
  if (reward.milestone) return `${reward.milestone}-day milestone!`;
  return reward.current === 1 ? 'Day 1 — streak started' : `Day ${reward.current} — streak lit`;
}

/** The supporting line, when there is something worth saying. */
export function rewardNote(reward: StreakReward): string | null {
  if (reward.freeze_used) return 'A streak freeze covered yesterday.';
  if (reward.milestone) return `${reward.milestone} days in a row. Chapeau !`;
  return null;
}

/** Freeze bank line for the pop-up: earned one per full week, up to two. */
export function freezeLine(freezes: number): string {
  if (freezes <= 0) return 'Every 7 days you study earns a streak freeze.';
  return freezes === 1 ? '1 streak freeze banked' : `${freezes} streak freezes banked`;
}

/** Milestones get the bigger confetti. */
export function confettiCount(reward: StreakReward): number {
  return reward.milestone ? 48 : 24;
}

/**
 * Once-a-day gate for the pop-up, per device, keyed by learner and
 * learner-local day, so one account on a shared browser never uses up
 * another's celebration.
 */
export function celebrationKey(learnerId: string, today: string): string {
  return `franco-streak-celebration:${learnerId}:${today}`;
}
