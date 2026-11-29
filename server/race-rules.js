import { publicPuzzleQuestion } from './puzzle-rules.js';

export const RACE_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
export const RACE_ABANDON_GRACE_MS = 10 * 60 * 1000;
export const MAX_RACE_PLAYERS = 5;

export function nextRaceSeat(players) {
  for (let seat = 2; seat <= MAX_RACE_PLAYERS; seat += 1) {
    if (!players.some((player) => player.seat === seat)) return seat;
  }
  return null;
}

export function canStartRace(players) {
  return players.length >= 2 && players.length <= MAX_RACE_PLAYERS;
}

export function abandonedRacePlayer(players, now = Date.now()) {
  const finisher = players.filter((player) => player.finished_at).sort((a, b) =>
    new Date(a.finished_at).getTime() - new Date(b.finished_at).getTime())[0];
  if (!finisher || players.length < 2) return null;
  return players.find((player) => !player.finished_at && player.last_seen_at
    && now - Math.max(new Date(player.last_seen_at).getTime(), new Date(finisher.finished_at).getTime()) >= RACE_ABANDON_GRACE_MS) ?? null;
}

export function validRaceConfig(value) {
  return value && typeof value === 'object' && !Array.isArray(value)
    && value.source === 'lesson_exercises'
    && RACE_LEVELS.includes(value.level)
    && Number.isInteger(value.question_count) && value.question_count >= 1 && value.question_count <= 30
    && [null, 1, 3, 5].includes(value.lives)
    && (value.timer_seconds === null || Number.isInteger(value.timer_seconds)
      && value.timer_seconds >= 60 && value.timer_seconds <= 1800);
}

export function publicRaceQuestion(row, secret) {
  return row ? publicPuzzleQuestion(row, secret) : null;
}

export function raceWinningSeats(players) {
  if (players.length < 2 || players.some((player) => !player.finished_at)) return [];
  const best = Math.max(...players.map((player) => player.final_score ?? player.correct_count));
  return players.filter((player) => (player.final_score ?? player.correct_count) === best).map((player) => player.seat);
}

export function raceWinner(players) {
  const winners = raceWinningSeats(players);
  return winners.length === 1 ? winners[0] : winners.length > 1 ? 'tie' : null;
}
