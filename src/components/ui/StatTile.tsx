import React from 'react';

export type StatTileTone = 'plain' | 'navy' | 'alert';

export type StatTileProps = {
  label: React.ReactNode;
  value: React.ReactNode;
  note?: React.ReactNode;
  size?: 'md' | 'lg';
  // navy: the lead tile of a row (Progress's current level). alert: a value
  // running out (a game's last seconds).
  tone?: StatTileTone;
  key?: React.Key;
};

// v2 stat: label, big number in the display font, optional note.
export function StatTile({ label, value, note, size = 'md', tone = 'plain' }: StatTileProps) {
  return (
    <div className={`v2-stat v2-stat--${size}${tone === 'plain' ? '' : ` v2-stat--${tone}`}`}>
      <span className="v2-stat__label">{label}</span>
      <strong className="v2-stat__value">{value}</strong>
      {note ? <span className="v2-stat__note">{note}</span> : null}
    </div>
  );
}
