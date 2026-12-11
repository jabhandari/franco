import React from 'react';

// Aria attribute values are caller-provided primitives by definition.
type AriaValue = string | number | boolean | undefined;

// v2 surface treatments (FRA-243). Setting `tone` opts a panel into the v2
// card look; without it the panel keeps the legacy section.panel styling, so
// unmigrated screens don't change.
export type PanelTone = 'plain' | 'tinted' | 'navy' | 'lime' | 'coral';
export type PanelElevation = 'flat' | 'raised';
export type PanelSize = 'default' | 'hero';

export type PanelProps = {
  compact?: boolean;
  layout?: 'grid';
  tone?: PanelTone;
  elevation?: PanelElevation;
  size?: PanelSize;
  as?: React.ElementType;
  children?: React.ReactNode;
  key?: React.Key;
  // Extra props spread onto the tag, but only aria-* attributes are
  // part of the contract.
  [ariaProp: `aria-${string}`]: AriaValue;
};

// Card container. Legacy: section.panel (+ .compact); layout="grid" switches
// the body to the grid treatment (section.panel-grid). v2: pass `tone`.
export function Panel({ compact = false, layout, tone, elevation = 'flat', size = 'default', as: Tag = 'section', children, ...rest }: PanelProps) {
  const classes = tone
    ? ['v2-surface', `v2-surface--${tone}`, elevation === 'raised' ? 'v2-surface--raised' : '', size === 'hero' ? 'v2-surface--hero' : '', compact ? 'v2-surface--compact' : '']
    : ['panel', compact ? 'compact' : '', layout === 'grid' ? 'panel-grid' : ''];
  return <Tag className={classes.filter(Boolean).join(' ')} {...rest}>{children}</Tag>;
}

export type PanelHeaderProps = {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  aside?: React.ReactNode;
  key?: React.Key;
};

// Heading row used at the top of panels: eyebrow + title on the left,
// optional trailing node (icon, chip, meta text) on the right.
export function PanelHeader({ eyebrow, title, aside = null }: PanelHeaderProps) {
  return (
    <div className="panel-title">
      <div>
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h2>{title}</h2>
      </div>
      {aside}
    </div>
  );
}
