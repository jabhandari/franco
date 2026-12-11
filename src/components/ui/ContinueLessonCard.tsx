import React from 'react';
import { ArrowRight } from 'lucide-react';
import { AppLink } from './AppLink';
import type { LinkAction } from './ActionLink';
import { Meter } from './Meter';

export type ContinueLessonCardProps = {
  eyebrow: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  // 0–100 through the topic, and its text ("Lesson 2 of 3 · 4 min left").
  // Leave both out for a hero with no progress (the Exam hub's next mock).
  progress?: number;
  progressLabel?: string;
  // Leave out when there is nothing to start (no mock paper yet).
  action?: LinkAction;
  secondaryAction?: LinkAction;
  // Right-hand panel, e.g. a PhraseCard. Stacks below on narrow screens.
  aside?: React.ReactNode;
  key?: React.Key;
};

// Navy hero that resumes the learner's path (FRA-254, Today everyday), and
// the Exam hub's next full mock (FRA-277).
export function ContinueLessonCard({ eyebrow, title, description, progress, progressLabel, action, secondaryAction, aside }: ContinueLessonCardProps) {
  const headingId = React.useId();
  return (
    <section className="v2-continue" aria-labelledby={headingId}>
      <div className="v2-continue__main">
        <p className="v2-continue__eyebrow">{eyebrow}</p>
        <h2 id={headingId} className="v2-continue__title">{title}</h2>
        {description ? <p className="v2-continue__text">{description}</p> : null}
        {progress !== undefined && progressLabel ? (
          <div className="v2-continue__progress">
            <Meter label={progressLabel} value={progress} tone="inverse" size="sm" hideLabel />
            <span className="v2-continue__progress-label" aria-hidden="true">{progressLabel}</span>
          </div>
        ) : null}
        {action || secondaryAction ? <div className="v2-continue__actions">
          {action ? (
            <AppLink className="v2-button v2-button--md v2-continue__cta" href={action.href} onNavigate={action.onNavigate}>
              {action.label}
              <ArrowRight size={18} aria-hidden="true" />
            </AppLink>
          ) : null}
          {secondaryAction ? (
            <AppLink className="v2-button v2-button--md v2-continue__more" href={secondaryAction.href} onNavigate={secondaryAction.onNavigate}>
              {secondaryAction.label}
            </AppLink>
          ) : null}
        </div> : null}
      </div>
      {aside ? <div className="v2-continue__aside">{aside}</div> : null}
    </section>
  );
}
