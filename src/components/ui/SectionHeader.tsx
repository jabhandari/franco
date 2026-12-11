import React from 'react';
import { ActionLink, type Action } from './ActionLink';

export type SectionHeaderProps = {
  title: React.ReactNode;
  eyebrow?: React.ReactNode;
  // Short supporting line under the title ("3 steps · about 25 min").
  meta?: React.ReactNode;
  // Optional trailing action ("See all").
  action?: Action;
  level?: 2 | 3;
  // sm: a quiet label-size heading ("Got more time?").
  size?: 'md' | 'sm';
  // Language of the title ("fr" for a French prompt).
  titleLang?: string;
  id?: string;
  key?: React.Key;
};

// v2 section heading: optional eyebrow, title, meta line and a trailing action.
export function SectionHeader({ title, eyebrow, meta, action, level = 2, size = 'md', titleLang, id }: SectionHeaderProps) {
  const Heading = level === 3 ? 'h3' : 'h2';
  return (
    <div className={size === 'sm' ? 'v2-section-header v2-section-header--sm' : 'v2-section-header'}>
      <div className="v2-section-header__text">
        {eyebrow ? <p className="v2-eyebrow">{eyebrow}</p> : null}
        <Heading id={id} className="v2-section-header__title" lang={titleLang}>{title}</Heading>
        {meta ? <p className="v2-section-header__meta">{meta}</p> : null}
      </div>
      {action ? <ActionLink action={action} /> : null}
    </div>
  );
}
