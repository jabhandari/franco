import React from 'react';
import { ArrowRight } from 'lucide-react';
import { AppLink } from './AppLink';
import type { LinkAction } from './ActionLink';

export type UpNextCardProps = {
  title: React.ReactNode;
  // "Introduction to the subjunctive · lesson 2 of 5 · 7 min"
  line: string;
  action: LinkAction;
  eyebrow?: string;
};

// The next lesson on My path, one tap away (FRA-252). Navy, for a side column.
export function UpNextCard({ title, line, action, eyebrow = 'Up next' }: UpNextCardProps) {
  const headingId = React.useId();
  return (
    <section className="v2-up-next" aria-labelledby={headingId}>
      <p className="v2-up-next__eyebrow">{eyebrow}</p>
      <h2 id={headingId} className="v2-up-next__title">{title}</h2>
      <p className="v2-up-next__line">{line}</p>
      <AppLink className="v2-button v2-button--md v2-up-next__cta" href={action.href} onNavigate={action.onNavigate}>
        {action.label}
        <ArrowRight size={18} aria-hidden="true" />
      </AppLink>
    </section>
  );
}
