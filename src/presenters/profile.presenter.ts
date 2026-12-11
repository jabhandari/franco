// FRA-268 presenter: how Profile's settings read and what they send. Pure
// functions, no JSX. Goal copy comes from the onboarding presenter, so
// Profile and onboarding describe a goal the same way.
import type { LearnerProfile } from '../api/client';
import type { DailyMinutes, UserPayload } from '../types';
import { goalSummary, placementLabel } from './onboarding.presenter';

export type ThemeChoice = 'light' | 'dark' | 'system';
export type MinutesChoice = '5' | '10' | '20' | '30';
export type PasswordDraft = { current: string; next: string; confirm: string };

export const THEME_OPTIONS: readonly { value: ThemeChoice; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'Match device' },
];
// The one set onboarding and the API use (FRA-246); 30 reads "30+".
export const MINUTES_OPTIONS: readonly { value: MinutesChoice; label: string }[] = [
  { value: '5', label: '5 min' },
  { value: '10', label: '10 min' },
  { value: '20', label: '20 min' },
  { value: '30', label: '30+ min' },
];
const MINUTES: Record<MinutesChoice, DailyMinutes> = { 5: 5, 10: 10, 20: 20, 30: 30 };
// Today plans 10 minutes when none are saved (server/today.js).
export const DEFAULT_MINUTES: DailyMinutes = 10;
export const MIN_PASSWORD_LENGTH = 8;
export const EMPTY_PASSWORD: PasswordDraft = { current: '', next: '', confirm: '' };

/** next-themes' `theme` as one of the three choices ("system" until one is picked). */
export function themeChoice(theme: string | undefined): ThemeChoice {
  return theme === 'light' || theme === 'dark' ? theme : 'system';
}

export function minutesChoice(minutes: DailyMinutes | null | undefined): MinutesChoice {
  const value = minutes ?? DEFAULT_MINUTES;
  return MINUTES_OPTIONS.find(option => MINUTES[option.value] === value)?.value ?? '10';
}

export function minutesFromChoice(choice: MinutesChoice): DailyMinutes {
  return MINUTES[choice];
}

/** "Learning since December 2026", from the profile row's creation. */
export function learningSince(createdAt: string | null | undefined): string | null {
  if (!createdAt) return null;
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return null;
  return `Learning since ${date.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}`;
}

/** The header's line under the name: email, then "Learning since …". */
export function headerLede(user: Pick<UserPayload, 'email'>, profile: Pick<LearnerProfile, 'created_at'> | null): string {
  const since = learningSince(profile?.created_at);
  return since ? `${user.email} · ${since}` : user.email;
}

/** "TCF Canada · Exam in 1–3 months", or that no goal is set. */
export function goalValue(profile: Pick<LearnerProfile, 'goal_detail' | 'exam_window' | 'daily_minutes'> | null): string {
  const summary = goalSummary(profile);
  return summary ? `${summary.title} · ${summary.note}` : 'No goal set yet';
}

/** "B1 · Placement complete". */
export function levelValue(profile: Pick<LearnerProfile, 'current_level' | 'placement_status'> | null): string {
  if (!profile?.current_level) return `Not placed yet · ${placementLabel(profile?.placement_status)}`;
  return `${profile.current_level} · ${placementLabel(profile.placement_status)}`;
}

export function minutesValue(profile: Pick<LearnerProfile, 'daily_minutes'> | null): string {
  return profile?.daily_minutes ? 'How long Today’s plan runs' : `How long Today’s plan runs (${DEFAULT_MINUTES} min until you choose)`;
}

/** How this account signs in. */
export function passwordValue(user: Pick<UserPayload, 'has_password'>): string {
  return user.has_password ? 'Sign in with email and password' : 'You sign in with Google, so there is no password to change';
}

/** Checks before the request; the server checks the current password. */
export function passwordDraftError(draft: PasswordDraft): string | null {
  if (!draft.current) return 'Enter your current password.';
  if (draft.next.length < MIN_PASSWORD_LENGTH) return `Your new password needs at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (draft.next !== draft.confirm) return 'The new passwords don’t match.';
  if (draft.next === draft.current) return 'Choose a new password, not your current one.';
  return null;
}

export function nameError(first: string, last: string): string | null {
  return first.trim() && last.trim() ? null : 'Please enter your first and last name.';
}
