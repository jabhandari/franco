import React from 'react';
import { ArrowRight } from 'lucide-react';
import { AppLink, type NavigateHandler } from './AppLink';

export type LinkListItem = { label: string; href: string };

export type LinkListProps = {
  links: LinkListItem[];
  // Leave out for links that leave the app (public /guides/* pages load in full).
  onNavigate?: NavigateHandler;
  key?: React.Key;
};

// A list of plain links, one per 44 px row with an arrow, divided by lines.
// The Exam hub's "Know the exam" guides (FRA-277).
export function LinkList({ links, onNavigate }: LinkListProps) {
  return (
    <ul className="v2-link-list">
      {links.map(link => (
        <li key={link.href} className="v2-link-list__item">
          <AppLink className="v2-link-list__link" href={link.href} onNavigate={onNavigate}>
            <span>{link.label}</span>
            <ArrowRight size={16} aria-hidden="true" />
          </AppLink>
        </li>
      ))}
    </ul>
  );
}
