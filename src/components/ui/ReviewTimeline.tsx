import React from 'react';
import { Check } from 'lucide-react';

export type ReviewTimelineState = 'done' | 'next' | 'later';
export type ReviewTimelineItem = {
  // "Tomorrow", "In 3 days", "+7 days", "Done"
  label: string;
  // "1st review · Wed 9 Dec"
  detail: string;
  state: ReviewTimelineState;
};

export type ReviewTimelineProps = {
  title: string;
  lede?: string;
  items: readonly ReviewTimelineItem[];
  // A status in place of the dots while the schedule saves, or if it failed.
  children?: React.ReactNode;
  key?: React.Key;
};

// A lesson's review schedule (FRA-256, lesson results): the 1, 3, 7, 14 and
// 30-day reviews in a row of dots, done ones ticked and the next one marked.
// A column on phones.
export function ReviewTimeline({ title, lede, items, children }: ReviewTimelineProps) {
  const titleId = React.useId();
  return (
    <section className="v2-review-timeline" aria-labelledby={titleId}>
      <h2 id={titleId} className="v2-review-timeline__title">{title}</h2>
      {lede ? <p className="v2-review-timeline__lede">{lede}</p> : null}
      {children}
      {items.length ? <ol className="v2-review-timeline__list">
        {items.map((item, index) => (
          <li key={index} className={`v2-review-timeline__item v2-review-timeline__item--${item.state}`} aria-current={item.state === 'next' ? 'step' : undefined}>
            <span className="v2-review-timeline__dot" aria-hidden="true">{item.state === 'done' ? <Check size={10} strokeWidth={3.5} /> : null}</span>
            <span className="v2-review-timeline__text">
              <strong className="v2-review-timeline__label">{item.label}</strong>
              <span className="v2-review-timeline__detail">{item.detail}</span>
            </span>
          </li>
        ))}
      </ol> : null}
    </section>
  );
}
