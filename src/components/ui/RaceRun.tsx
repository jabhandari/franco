import React from 'react';
import { Trophy } from 'lucide-react';

// FRA-276: the friend race's lobby seats and standings, on v2 tokens.

function initial(name: string | null) {
  return name ? name.slice(0, 1).toUpperCase() : '?';
}

// One of the five seats in the lobby: who sits there ("Lina"), their role
// ("You", "Host", "Player 3") and a line; an open seat has no name.
export type RaceSeat = { key: string; role: string; name: string | null; line: string };

export type RaceLineupProps = {
  // Names the list ("Starting line-up").
  label: string;
  seats: readonly RaceSeat[];
  key?: React.Key;
};

// The starting line-up: a seat per player, open seats dashed.
export function RaceLineup({ label, seats }: RaceLineupProps) {
  return (
    <ul className="race-lineup" aria-label={label}>
      {seats.map((seat) => (
        <li key={seat.key} className={`race-seat${seat.name ? ' is-here' : ''}`}>
          <span className="race-seat__avatar" aria-hidden="true">{initial(seat.name)}</span>
          <small className="race-seat__role">{seat.role}</small>
          <strong className="race-seat__name">{seat.name ?? 'Open seat'}</strong>
          <span className="race-seat__line">{seat.line}</span>
        </li>
      ))}
    </ul>
  );
}

// A player's row on the board: role, name, progress line and points.
export type RaceStanding = {
  key: string;
  role: string;
  name: string | null;
  line: string;
  points: number;
  you?: boolean;
  winner?: boolean;
};

export type RaceStandingsProps = {
  // Names the list ("Live standings", "Final standings").
  label: string;
  rows: readonly RaceStanding[];
  // "correct" under each score.
  pointsLabel?: string;
  key?: React.Key;
};

// The race board: one row per player, yours tinted, winners with a trophy.
export function RaceStandings({ label, rows, pointsLabel = 'correct' }: RaceStandingsProps) {
  return (
    <ol className="race-standings" aria-label={label}>
      {rows.map((row) => (
        <li key={row.key} className={`race-standing${row.you ? ' is-you' : ''}${row.winner ? ' is-winner' : ''}`}>
          <span className="race-standing__avatar" aria-hidden="true">{row.winner ? <Trophy size={18} /> : initial(row.name)}</span>
          <span className="race-standing__person">
            <small>{row.role}</small>
            <strong>{row.name ?? 'Waiting…'}</strong>
            <span>{row.line}</span>
          </span>
          <span className="race-standing__points"><strong>{row.points}</strong><small>{pointsLabel}</small></span>
        </li>
      ))}
    </ol>
  );
}
