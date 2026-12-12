import React from 'react';

// Aria attribute values are caller-provided primitives by definition.
type AriaValue = string | number | boolean | undefined;

// Surface treatments (FRA-243). plain is the default white card.
export type PanelTone = 'plain' | 'tinted' | 'navy' | 'lime' | 'coral';
export type PanelElevation = 'flat' | 'raised';
export type PanelSize = 'default' | 'hero';

export type PanelProps = {
  compact?: boolean;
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

// Card container: a v2 surface in the given tone.
export function Panel({ compact = false, tone = 'plain', elevation = 'flat', size = 'default', as: Tag = 'section', children, ...rest }: PanelProps) {
  const classes = ['v2-surface', `v2-surface--${tone}`, elevation === 'raised' ? 'v2-surface--raised' : '', size === 'hero' ? 'v2-surface--hero' : '', compact ? 'v2-surface--compact' : ''];
  return <Tag className={classes.filter(Boolean).join(' ')} {...rest}>{children}</Tag>;
}
