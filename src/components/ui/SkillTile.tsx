import React from 'react';
import { AppLink, type NavigateHandler } from './AppLink';

export type SkillTileTone = 'listening' | 'reading' | 'writing' | 'speaking';

export type SkillTileProps = {
  // The skill's short exam name ("CO"), in the badge.
  abbr: string;
  name: string;
  // The French name, under the English one.
  nameFr: string;
  blurb: string;
  // How many questions at the chosen level ("48 at B1").
  count: string;
  // 0–100, or null before the first graded answer at this level.
  accuracy: number | null;
  // "62% correct", "3 answered" (ungraded answers only) or "Not started".
  accuracyLabel: string;
  tone: SkillTileTone;
  href: string;
  onNavigate?: NavigateHandler;
  key?: React.Key;
};

// A skill on Practice (FRA-267): badge, count at the level, names, a line on
// what it trains and an accuracy bar. The whole tile is one link into the
// skill's questions.
export function SkillTile({ abbr, name, nameFr, blurb, count, accuracy, accuracyLabel, tone, href, onNavigate }: SkillTileProps) {
  const width = accuracy === null ? 0 : Math.min(100, Math.max(0, accuracy));
  return (
    <AppLink className="v2-skill-tile" href={href} onNavigate={onNavigate}>
      <span className="v2-skill-tile__top">
        <span className={`v2-skill-tile__badge v2-skill-tile__badge--${tone}`} aria-hidden="true">{abbr}</span>
        <span className="v2-skill-tile__count">{count}</span>
      </span>
      <span className="v2-skill-tile__names">
        <strong className="v2-skill-tile__name">{name}</strong>
        <span className="v2-skill-tile__name-fr" lang="fr">{nameFr}</span>
      </span>
      <span className="v2-skill-tile__blurb">{blurb}</span>
      <span className="v2-skill-tile__accuracy">
        <span className="v2-skill-tile__bar" aria-hidden="true"><span className="v2-skill-tile__fill" style={{ width: `${width}%` }} /></span>
        <span>{accuracyLabel}</span>
      </span>
    </AppLink>
  );
}
