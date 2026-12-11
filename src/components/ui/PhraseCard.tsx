import React from 'react';
import { SpeakButton } from './SpeakButton';

export type PhraseCardProps = {
  // Optional: lesson examples (FRA-253) list phrases without a label.
  label?: React.ReactNode;
  french: string;
  english?: string | null;
  // A sentence using the phrase, with its translation (words of the day).
  example?: { french: string; english?: string | null } | null;
  // Slight tilt when the card sits on a coloured panel.
  tilted?: boolean;
  // stacked: the listen button sits on the label row and the phrase gets the
  // card's full width (narrow cards in a grid, words of the day).
  layout?: 'inline' | 'stacked';
  key?: React.Key;
};

// A French phrase with its translation and a listen button (FRA-254).
export function PhraseCard({ label, french, english, example = null, tilted = false, layout = 'inline' }: PhraseCardProps) {
  const classes = ['v2-phrase-card'];
  if (tilted) classes.push('v2-phrase-card--tilted');
  if (layout === 'stacked') classes.push('v2-phrase-card--stacked');
  return (
    <div className={classes.join(' ')}>
      {layout === 'stacked' ? (
        <>
          <span className="v2-phrase-card__head">
            <span className="v2-phrase-card__label">{label}</span>
            <SpeakButton text={french} />
          </span>
          <span className="v2-phrase-card__french" lang="fr">{french}</span>
        </>
      ) : (
        <>
          {label ? <span className="v2-phrase-card__label">{label}</span> : null}
          <span className="v2-phrase-card__row">
            <span className="v2-phrase-card__french" lang="fr">{french}</span>
            <SpeakButton text={french} />
          </span>
        </>
      )}
      {english ? <span className="v2-phrase-card__english">{english}</span> : null}
      {example ? (
        <span className="v2-phrase-card__example">
          <span lang="fr">{example.french}</span>
          {example.english ? <span className="v2-phrase-card__example-en">{example.english}</span> : null}
        </span>
      ) : null}
    </div>
  );
}
