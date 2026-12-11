import React from 'react';
import { ChevronRight } from 'lucide-react';
import { AppLink, type NavigateHandler } from './AppLink';

export type WeakConceptTone = 'warm' | 'neutral';

export type WeakConcept = {
  id: string;
  title: string;
  right: number;
  total: number;
  // warm: among the weakest; neutral: the rest.
  tone: WeakConceptTone;
  // The concept's lesson; rows without one are plain text.
  href: string | null;
};

export type WeakConceptListProps = {
  concepts: readonly WeakConcept[];
  onNavigate?: NavigateHandler;
  'aria-label'?: string;
  key?: React.Key;
};

function Row({ concept }: { concept: WeakConcept }) {
  return (
    <>
      <span className="v2-weak-list__text">
        <strong className="v2-weak-list__title">{concept.title}</strong>
        <span className="v2-weak-list__score">{concept.right} of {concept.total} right</span>
      </span>
      {concept.href ? <ChevronRight className="v2-weak-list__chevron" size={18} aria-hidden="true" /> : null}
    </>
  );
}

// FRA-266: concepts to strengthen, weakest first. A row links to its lesson
// when it has one; the weakest rows carry the warm tint.
export function WeakConceptList({ concepts, onNavigate, ...aria }: WeakConceptListProps) {
  return (
    <ul className="v2-weak-list" {...aria}>
      {concepts.map(concept => (
        <li key={concept.id} className={`v2-weak-list__item v2-weak-list__item--${concept.tone}`}>
          {concept.href
            ? <AppLink className="v2-weak-list__row" href={concept.href} onNavigate={onNavigate}><Row concept={concept} /></AppLink>
            : <span className="v2-weak-list__row"><Row concept={concept} /></span>}
        </li>
      ))}
    </ul>
  );
}
