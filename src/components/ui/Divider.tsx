import React from 'react';

export type DividerProps = {
  // Optional words in the middle of the rule ("or with email").
  label?: string;
  key?: React.Key;
};

// A horizontal rule, optionally with a label in the middle (FRA-271).
export function Divider({ label }: DividerProps) {
  if (!label) return <hr className="v2-divider" />;
  return (
    <div className="v2-divider v2-divider--labelled" role="separator" aria-label={label}>
      <span className="v2-divider__label" aria-hidden="true">{label}</span>
    </div>
  );
}
