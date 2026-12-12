import React from 'react';

export type ToolbarProps = {
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  key?: React.Key;
};

// Meta row with trailing actions ("12 questions · 3 reviews due" … Reset all).
export function Toolbar({ meta, actions = null }: ToolbarProps) {
  return (
    <div className="v2-toolbar">
      <span className="v2-toolbar__meta">{meta}</span>
      {actions}
    </div>
  );
}
