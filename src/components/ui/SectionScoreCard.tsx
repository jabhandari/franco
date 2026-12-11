import React from 'react';
import { AppLink, type NavigateHandler } from './AppLink';
import { Tag, type TagTone } from './Tag';

export type SectionScoreCardProps = {
  // "Listening" and the exam's own name for the section ("Compréhension orale").
  title: string;
  frenchTitle: string;
  // The estimate or last score ("NCLC 5–7", "6 / 9", "No attempt").
  badge: string;
  badgeTone?: Extract<TagTone, 'primary' | 'coral' | 'neutral'>;
  // "39 multiple-choice questions · 35 min".
  format: string;
  // "Last mock: 3 Dec" or "No mock yet".
  last: string;
  drillHref: string;
  // Estimate sample under the format ("40 first tries in 90 days").
  detail?: string;
  // A timed run of this section alone. Without it the button shows disabled;
  // `timedNote` says why to screen readers (the page shows it once, visibly).
  timedHref?: string;
  timedNote?: string;
  onNavigate?: NavigateHandler;
  key?: React.Key;
};

// One exam section on the Exam hub (FRA-277): names, the estimate badge,
// format and timing, the last mock, then "Timed section" and "Drill by task".
export function SectionScoreCard({
  title, frenchTitle, badge, badgeTone = 'neutral', format, detail, last, drillHref, timedHref, timedNote, onNavigate,
}: SectionScoreCardProps) {
  const headingId = React.useId();
  const noteId = React.useId();
  return (
    <article className="v2-section-card" aria-labelledby={headingId}>
      <div className="v2-section-card__top">
        <div className="v2-section-card__names">
          <h3 id={headingId} className="v2-section-card__title">{title}</h3>
          <span className="v2-section-card__fr" lang="fr">{frenchTitle}</span>
        </div>
        <Tag tone={badgeTone} size="sm">{badge}</Tag>
      </div>
      <p className="v2-section-card__format">{format}</p>
      {detail ? <p className="v2-section-card__detail">{detail}</p> : null}
      <p className="v2-section-card__last">{last}</p>
      <div className="v2-section-card__actions">
        {timedHref ? (
          <AppLink className="v2-button v2-button--md v2-button--solid v2-section-card__action" href={timedHref} onNavigate={onNavigate} aria-label={`Timed section: ${title}`}>
            Timed section
          </AppLink>
        ) : (
          <button type="button" className="v2-button v2-button--md v2-button--solid v2-section-card__action" disabled aria-describedby={timedNote ? noteId : undefined}>
            Timed section
          </button>
        )}
        <AppLink className="v2-button v2-button--md v2-button--secondary v2-section-card__action" href={drillHref} onNavigate={onNavigate} aria-label={`Drill by task: ${title}`}>
          Drill by task
        </AppLink>
      </div>
      {!timedHref && timedNote ? <span id={noteId} className="v2-visually-hidden">{timedNote}</span> : null}
    </article>
  );
}
