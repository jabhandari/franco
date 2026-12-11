import React from 'react';
import { AppLink, type NavigateHandler } from './AppLink';

export type QuestionTypeChip = { id: string; label: string; count?: number; href: string };

export type QuestionTypeChipsProps = {
  // Names the list for assistive tech ("Question types").
  label: string;
  items: readonly QuestionTypeChip[];
  onNavigate?: NavigateHandler;
  key?: React.Key;
};

// Question formats as pill links (FRA-267, Practice): each opens practice
// filtered to that format, with its question count.
export function QuestionTypeChips({ label, items, onNavigate }: QuestionTypeChipsProps) {
  return (
    <ul className="v2-type-chips" aria-label={label}>
      {items.map(item => (
        <li key={item.id}>
          <AppLink className="v2-type-chips__chip" href={item.href} onNavigate={onNavigate}>
            {item.label}
            {item.count === undefined ? null : <span className="v2-type-chips__count">{item.count}</span>}
          </AppLink>
        </li>
      ))}
    </ul>
  );
}
