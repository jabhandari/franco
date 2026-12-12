// FRA-292: the streak reward channel. Every API response that recorded a
// counted completion carries a `streak` reward (server/activity.js); the API
// client publishes it here, and the app-level StreakRewards host plus the
// answer Feedback flame subscribe. No fetching, no DOM.
import type { JsonValue } from './client';

// The reward types are shared with the presenter, the host and the UI, so
// they live in src/types.ts; re-exported here for the channel's callers.
export type { StreakReward, StreakSource, StreakWeekCell } from '../types';
import type { StreakReward, StreakSource, StreakWeekCell } from '../types';

const SOURCES: string[] = ['practice', 'race', 'lesson', 'story', 'game', 'mock_exam', 'placement', 'conversation', 'checkpoint'];

type JsonRecord = { [key: string]: JsonValue };

function isRecord(value: JsonValue | undefined): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSource(value: JsonValue | undefined): value is StreakSource {
  return typeof value === 'string' && SOURCES.includes(value);
}

function isWeekCell(value: JsonValue): value is StreakWeekCell {
  return isRecord(value) && typeof value.date === 'string' && typeof value.label === 'string'
    && typeof value.active === 'boolean' && typeof value.today === 'boolean' && typeof value.future === 'boolean';
}

export function isStreakReward(value: JsonValue | undefined): value is StreakReward {
  return isRecord(value)
    && typeof value.current === 'number' && typeof value.best === 'number'
    && typeof value.studied_today === 'boolean' && typeof value.extended_today === 'boolean'
    && (value.milestone === null || typeof value.milestone === 'number')
    && typeof value.freeze_used === 'boolean' && typeof value.freezes === 'number'
    && isSource(value.source) && typeof value.finish === 'boolean' && typeof value.today === 'string'
    && Array.isArray(value.week) && value.week.every(isWeekCell);
}

type Listener = (reward: StreakReward) => void;
const listeners = new Set<Listener>();
let latest: { reward: StreakReward; at: number; claimed: boolean } | null = null;

export function onStreakReward(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function emitStreakReward(reward: StreakReward, at: number = Date.now()): void {
  latest = { reward, at, claimed: false };
  for (const listener of listeners) listener(reward);
}

/** How long after a response its answer feedback may still claim the flame. */
export const FLAME_WINDOW_MS = 2000;

/**
 * The answer feedback that renders right after a recorded answer claims its
 * reward once, to show the small flame. Feedback with no recorded answer
 * behind it (Words of the day, simulated submits, client-graded checks)
 * finds nothing fresh to claim.
 */
export function claimRecentStreakReward(now: number = Date.now()): StreakReward | null {
  if (!latest || latest.claimed || now - latest.at > FLAME_WINDOW_MS) return null;
  latest.claimed = true;
  return latest.reward;
}

/** Test hook: forget the last reward and every listener. */
export function resetStreakEvents(): void {
  latest = null;
  listeners.clear();
}
