import React from 'react';
import { ActionLink, type Action } from './ActionLink';
import { Panel } from './Panel';
import { SectionHeader } from './SectionHeader';
import { StoryCover } from './StoryCard';
import type { CefrLevel } from '../../types';

export type StoryTeaserProps = {
  heading?: React.ReactNode;
  meta?: React.ReactNode;
  // Keys the cover illustration.
  storyId: string;
  level: CefrLevel;
  // The story's French title, on the cover.
  title: string;
  // Its English title, under the French one on the cover.
  titleEn?: string;
  // One line under the cover: what reading it involves, or how far it got.
  text?: React.ReactNode;
  action: Action;
  key?: React.Key;
};

// Story of the day (FRA-254, Today everyday): the story's illustrated cover
// with its French title and translation, a line about it and a link into the
// Library.
export function StoryTeaser({ heading = 'Story for today', meta, storyId, level, title, titleEn, text, action }: StoryTeaserProps) {
  const headingId = React.useId();
  return (
    <Panel tone="plain" aria-labelledby={headingId}>
      <SectionHeader id={headingId} title={heading} meta={meta} />
      <StoryCover level={level} title={title} subtitle={titleEn} artId={storyId} size="teaser" />
      {text ? <p className="v2-story-teaser__text">{text}</p> : null}
      <div className="v2-card-footer"><ActionLink action={action} /></div>
    </Panel>
  );
}
