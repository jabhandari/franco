import React from 'react';

export type CountListItem = { label: string; count: number };

export type CountListProps = {
  // Names the list for screen readers ("Due today by topic").
  label: string;
  items: readonly CountListItem[];
  key?: React.Key;
};

// Labels with a count on the right, one per row (FRA-51, the review's "Due
// today" by topic). Put it in a Panel under a SectionHeader.
export function CountList({ label, items }: CountListProps) {
  return (
    <ul className="v2-count-list" aria-label={label}>
      {items.map(item => (
        <li className="v2-count-list__row" key={item.label}>
          <span className="v2-count-list__label">{item.label}</span>
          <span className="v2-count-list__count">{item.count}</span>
        </li>
      ))}
    </ul>
  );
}
