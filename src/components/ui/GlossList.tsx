import React from 'react';
import { Check, Trash2, X } from 'lucide-react';
import { IconButton } from './IconButton';
import { SpeakButton } from './SpeakButton';

// result marks the row right or missed (a race's question review).
export type GlossItem = { id: string; term: string; gloss: string; result?: 'correct' | 'incorrect' };

export type GlossListProps = {
  items: GlossItem[];
  // A listen button before each French term (the notebook).
  listen?: boolean;
  // A remove button on each row, named "Remove <term>".
  onRemove?: (item: GlossItem) => void;
  'aria-label'?: string;
  key?: React.Key;
};

// French terms with their English gloss, one per row (FRA-254, words of
// the day; listen and remove for the Library notebook, FRA-264; a right or
// missed mark per row for a race's review, FRA-276).
export function GlossList({ items, listen = false, onRemove, ...aria }: GlossListProps) {
  return (
    <ul className="v2-gloss-list" {...aria}>
      {items.map(item => (
        <li key={item.id} className={`v2-gloss-list__row${item.result ? ` v2-gloss-list__row--${item.result}` : ''}`}>
          {item.result ? (
            <span className="v2-gloss-list__mark">
              {item.result === 'correct' ? <Check size={15} aria-hidden="true" /> : <X size={15} aria-hidden="true" />}
              <span className="v2-visually-hidden">{item.result === 'correct' ? 'Right:' : 'Missed:'}</span>
            </span>
          ) : null}
          {listen ? (
            <span className="v2-gloss-list__term-cell">
              <SpeakButton text={item.term} />
              <strong className="v2-gloss-list__term" lang="fr">{item.term}</strong>
            </span>
          ) : <strong className="v2-gloss-list__term" lang="fr">{item.term}</strong>}
          <span className="v2-gloss-list__gloss">{item.gloss}</span>
          {onRemove ? <IconButton icon={Trash2} label={`Remove ${item.term}`} variant="plain" size="sm" onClick={() => onRemove(item)} /> : null}
        </li>
      ))}
    </ul>
  );
}
