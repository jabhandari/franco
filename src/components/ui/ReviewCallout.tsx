import React from 'react';
import { Button } from './Button';
import type { LinkAction } from './ActionLink';

export type ReviewCalloutProps = {
  title: string;
  text: string;
  // Into the due reviews; leave out when none are due.
  action?: LinkAction | null;
  key?: React.Key;
};

// Due reviews on Practice (FRA-267): a titled card with the count and one
// button into them.
export function ReviewCallout({ title, text, action = null }: ReviewCalloutProps) {
  const id = React.useId();
  return (
    <section className="v2-review-callout" aria-labelledby={id}>
      <div className="v2-review-callout__text">
        <h2 className="v2-review-callout__title" id={id}>{title}</h2>
        <p className="v2-review-callout__body">{text}</p>
      </div>
      {action ? <Button variant="secondary" href={action.href} onNavigate={action.onNavigate}>{action.label}</Button> : null}
    </section>
  );
}
