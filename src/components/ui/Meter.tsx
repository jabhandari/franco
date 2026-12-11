import React from 'react';

// inverse: white fill on a translucent track, for navy surfaces.
// muted: slate value and fill, for a meter with nothing to measure yet.
export type MeterTone = 'primary' | 'ember' | 'lime' | 'inverse' | 'muted';

export type MeterProps = {
  label: string;
  // 0–100. Values outside are clamped.
  value: number;
  // Shown on the right of the label row ("NCLC 7"); defaults to the percent.
  valueLabel?: React.ReactNode;
  // Optional 0–100 target marker (the learner's goal).
  target?: number;
  targetLabel?: string;
  tone?: MeterTone;
  size?: 'sm' | 'md';
  // Hide the label row when a surrounding row already shows it.
  hideLabel?: boolean;
  key?: React.Key;
};

function clamp(value: number) {
  return Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
}

// v2 thin bar with label, value and optional target marker. Fill width and
// marker position are data-driven and owned here; callers pass numbers.
export function Meter({ label, value, valueLabel, target, targetLabel, tone = 'primary', size = 'md', hideLabel = false }: MeterProps) {
  const pct = clamp(value);
  const shown = valueLabel ?? `${Math.round(pct)}%`;
  const targetPct = target === undefined ? null : clamp(target);
  const valueText = typeof shown === 'string' ? shown : `${Math.round(pct)}%`;
  return (
    <div className={`v2-meter v2-meter--${tone} v2-meter--${size}`}>
      {hideLabel ? null : (
        <div className="v2-meter__row">
          <span className="v2-meter__label">{label}</span>
          <strong className="v2-meter__value">{shown}</strong>
        </div>
      )}
      <div
        className="v2-meter__track"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
        aria-valuetext={targetPct === null ? valueText : `${valueText}; target ${targetLabel ?? `${Math.round(targetPct)}%`}`}
      >
        <span className="v2-meter__fill" style={{ width: `${pct}%` }} />
        {targetPct === null ? null : <span className="v2-meter__target" style={{ left: `${targetPct}%` }} aria-hidden="true" />}
      </div>
    </div>
  );
}
