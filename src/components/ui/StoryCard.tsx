import React from 'react';
import { Check } from 'lucide-react';
import { AppLink, type NavigateHandler } from './AppLink';
import type { CefrLevel } from '../../types';

type StoryCoverProps = {
  level: CefrLevel;
  // The story's French title, set on the cover.
  title: string;
  // The English title, under the French one on the cover (Today's teaser).
  subtitle?: string;
  done?: boolean;
  // Keys the illustration, `public/stories/<id>.webp`. Without one, or when
  // the file is missing, the level colour shows on its own.
  artId?: string;
  // art: fills its frame (the reader's StoryCoverImage).
  size?: 'card' | 'hero' | 'teaser' | 'art';
};

// The story cover StoryCard, ContinueReadingCard, StoryTeaser and
// StoryCoverImage share (FRA-264). Internal: not in the barrel. The story's
// illustration fills it, with a dark scrim so the title reads on any
// picture; under the picture each CEFR level has its own paint, from tokens,
// which is all that shows while the image loads or if it is missing.
export function StoryCover({ level, title, subtitle, done = false, artId, size = 'card' }: StoryCoverProps) {
  const [missing, setMissing] = React.useState(false);
  const [loaded, setLoaded] = React.useState(false);
  const art = artId && !missing ? artId : null;
  // Vite sets BASE_URL; under plain Node (the render tests) env is absent.
  const base = import.meta.env?.BASE_URL ?? '/';
  const classes = ['v2-story-cover', `v2-story-cover--${level.toLowerCase()}`, `v2-story-cover--${size}`];
  if (art) classes.push('v2-story-cover--with-art');
  if (art && loaded) classes.push('is-loaded');
  return (
    <span className={classes.join(' ')}>
      {art ? (
        <img
          className="v2-story-cover__art"
          src={`${base}stories/${art}.webp`}
          alt=""
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setMissing(true)}
        />
      ) : null}
      <span className="v2-story-cover__top">
        <span className="v2-story-cover__level">{level}</span>
        {done ? <span className="v2-story-cover__done"><Check size={14} aria-hidden="true" />Done</span> : null}
      </span>
      <span className="v2-story-cover__titles">
        <span className="v2-story-cover__title" lang="fr">{title}</span>
        {subtitle ? <span className="v2-story-cover__subtitle">{subtitle}</span> : null}
      </span>
    </span>
  );
}

export type StoryCardProps = {
  // Keys the cover illustration.
  storyId: string;
  level: CefrLevel;
  title: string;
  // The English title, under the cover.
  titleEn: string;
  // One line: "6 questions", "4 of 6 answered".
  meta: string;
  done?: boolean;
  href: string;
  onNavigate?: NavigateHandler;
  key?: React.Key;
};

// A story in the Library grid (FRA-264): its illustrated cover, English title
// and state. The whole card is one link into the reader.
export function StoryCard({ storyId, level, title, titleEn, meta, done = false, href, onNavigate }: StoryCardProps) {
  return (
    <AppLink className="v2-story-card" href={href} onNavigate={onNavigate}>
      <StoryCover level={level} title={title} done={done} artId={storyId} />
      <span className="v2-story-card__text">
        <strong className="v2-story-card__title">{titleEn}</strong>
        <span className="v2-story-card__meta">{meta}</span>
      </span>
    </AppLink>
  );
}
