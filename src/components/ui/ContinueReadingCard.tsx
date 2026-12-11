import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from './Button';
import type { LinkAction } from './ActionLink';
import { Meter } from './Meter';
import { StoryCover } from './StoryCard';
import type { CefrLevel } from '../../types';

export type ContinueReadingCardProps = {
  // "Continue reading", "Up next".
  eyebrow: string;
  // Keys the cover illustration.
  storyId: string;
  level: CefrLevel;
  title: string;
  titleEn: string;
  // "Chapter 3 · B1 · 6 questions".
  meta: string;
  // Questions answered so far; leave out before the first answer.
  progress?: { value: number; label: string };
  action: LinkAction;
  key?: React.Key;
};

// The story to resume, at the top of the Library (FRA-264): its illustrated cover, title,
// how far the questions got and one button back into the reader.
export function ContinueReadingCard({ eyebrow, storyId, level, title, titleEn, meta, progress, action }: ContinueReadingCardProps) {
  const headingId = React.useId();
  return (
    <section className="v2-reading-card" aria-labelledby={headingId}>
      <StoryCover level={level} title={title} size="hero" artId={storyId} />
      <div className="v2-reading-card__main">
        <p className="v2-reading-card__eyebrow">{eyebrow}</p>
        <h2 id={headingId} className="v2-reading-card__title">
          <span lang="fr">{title}</span> <span className="v2-reading-card__title-en">{titleEn}</span>
        </h2>
        <p className="v2-reading-card__meta">{meta}</p>
        {progress ? (
          <div className="v2-reading-card__progress">
            <Meter label={progress.label} value={progress.value} size="sm" hideLabel />
            <span aria-hidden="true">{progress.label}</span>
          </div>
        ) : null}
        <div className="v2-reading-card__actions">
          <Button variant="solid" href={action.href} onNavigate={action.onNavigate} icon={ArrowRight} iconPosition="after">{action.label}</Button>
        </div>
      </div>
    </section>
  );
}
