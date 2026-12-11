import React from 'react';

export type CardGridMin = '2xs' | 'xs' | 'sm' | 'md' | 'lg';

export type CardGridProps = {
  // Narrowest a card gets before the grid drops a column: 2xs 160 px (story
  // covers), xs 200 px (stat tiles), sm 260 px, md 300 px, lg 380 px. One
  // column on phones either way, except 2xs, which keeps two.
  min?: CardGridMin;
  // Render an ordered list (children are list items, e.g. PlanStep).
  list?: boolean;
  // 2xs only: let a short row of cards share the full width instead of
  // keeping empty tracks (auto-fit, not auto-fill). Words of the day (FRA-290).
  // Story covers leave it off so cover size stays steady.
  stretch?: boolean;
  'aria-label'?: string;
  children?: React.ReactNode;
  key?: React.Key;
};

// v2 responsive card grid: as many equal columns as fit (FRA-254).
export function CardGrid({ min = 'md', list = false, stretch = false, children, ...aria }: CardGridProps) {
  const Tag = list ? 'ol' : 'div';
  return <Tag className={`v2-card-grid v2-card-grid--${min}${stretch ? ' v2-card-grid--stretch' : ''}`} {...aria}>{children}</Tag>;
}
