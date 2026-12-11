// FRA-265: the Play page's display logic. The places along the Expedition
// trail are shared with the run screen (FrenchExpedition), so the hero and
// the run always name the same stop.
import type { PuzzleRun, PuzzleSummary } from '../types';

export const EXPEDITION_PLACES: readonly string[] = ['Trailhead', 'Orchard', 'Village', 'Market', 'River', 'Forest', 'Bridge', 'Highland', 'Cloudline', 'Summit'];
export const EXPEDITION_ENCOUNTERS = EXPEDITION_PLACES.length;

// The stop an encounter index (0-based, the run's `expedition.step`) sits at.
export function expeditionPlace(step: number): string {
  return EXPEDITION_PLACES[Math.min(Math.max(0, Math.floor(step)), EXPEDITION_ENCOUNTERS - 1)];
}

// The combo multiplier the run screen applies: ×2 from three in a row, ×3 from five.
export function comboMultiplier(combo: number): number {
  return combo >= 5 ? 3 : combo >= 3 ? 2 : 1;
}

export type ExpeditionRunState = {
  encounter: number;
  total: number;
  place: string;
  heading: string;
  livesLeft: number;
  lives: number;
  combo: string | null;
  points: string;
};

// What the Play hero shows for a run in progress.
export function expeditionRunState(run: PuzzleRun): ExpeditionRunState {
  const step = Math.min(run.expedition?.step ?? 0, EXPEDITION_ENCOUNTERS - 1);
  const place = expeditionPlace(step);
  const multiplier = comboMultiplier(run.expedition?.combo ?? run.combo);
  return {
    encounter: step + 1,
    total: EXPEDITION_ENCOUNTERS,
    place,
    heading: `Encounter ${step + 1} of ${EXPEDITION_ENCOUNTERS} · The ${place}`,
    livesLeft: run.lives_left,
    lives: run.lives,
    combo: multiplier > 1 ? `Combo ×${multiplier}` : null,
    points: pointsLabel(run.score),
  };
}

export function pointsLabel(points: number): string {
  return `${points} ${points === 1 ? 'pt' : 'pts'}`;
}

export type RushLives = 1 | 3 | 5;
export type RushMinutes = 3 | 5 | null;
export const RUSH_LIVES: readonly RushLives[] = [1, 3, 5];
export const RUSH_MINUTES: readonly RushMinutes[] = [3, 5, null];

// SegmentedControl values are strings: "1", "3", "5" and "3", "5", "none".
export function rushOptionValue(value: RushLives | RushMinutes): string {
  return value === null ? 'none' : String(value);
}

export function rushLivesLabel(lives: RushLives): string {
  return lives === 1 ? '1 life' : `${lives} lives`;
}

export function rushMinutesLabel(minutes: RushMinutes): string {
  return minutes === null ? 'No clock' : `${minutes} min`;
}

export function rushModeNote(lives: RushLives): string {
  return lives === 1 ? 'Sudden death: one miss ends the run.'
    : lives === 3 ? 'Classic: three misses and you’re out.'
      : 'Room to learn: five lives to play with.';
}

// The best French Rush score with these exact rules, or null before any run.
export function rushBest(records: PuzzleSummary['records'], lives: RushLives, minutes: RushMinutes): number | null {
  return records.find(record => record.lives === lives && record.minutes === minutes)?.best ?? null;
}

export type BestEntry = { game: 'rush' | 'sprint' | 'expedition'; label: string; value: string };

// The header's personal bests. A game never played shows a dash.
export function personalBests(summary: PuzzleSummary): BestEntry[] {
  const value = (score: number, unit = '') => score > 0 ? `${score}${unit}` : '—';
  return [
    { game: 'rush', label: 'French Rush', value: value(summary.best) },
    { game: 'sprint', label: 'Verb Sprint', value: value(summary.verb_best) },
    { game: 'expedition', label: 'Expedition', value: value(summary.expedition_best, ' pts') },
  ];
}

// Race room codes are 8 letters and digits (server/races.js). A code that
// can't exist gets this message before any request; the server answers the
// rest (not found, full, already started).
export function raceCodeProblem(code: string): string | null {
  const trimmed = code.trim();
  if (!trimmed) return 'Enter the room code your friend sent.';
  return /^[0-9A-Za-z]{8}$/.test(trimmed) ? null : 'Room codes are 8 letters and numbers.';
}
