import React from 'react';
import type { LucideIcon } from 'lucide-react';

export type SegmentOption<V extends string> = { value: V; label: string; icon?: LucideIcon | null };
export type SegmentedControlSize = 'sm' | 'md';

export type SegmentedControlProps<V extends string> = {
  // Group name for assistive tech. Shown as a legend when showLabel is set.
  label: string;
  showLabel?: boolean;
  // Help text under the control, linked with aria-describedby.
  hint?: string;
  // 2–6 options.
  options: readonly SegmentOption<V>[];
  value: V;
  onChange: (value: V) => void;
  // Form field name. A unique one is generated otherwise, so two controls on
  // a page never share a radio set.
  name?: string;
  disabled?: boolean;
  size?: SegmentedControlSize;
  key?: React.Key;
};

// 2–6 exclusive options (accent, theme, range, minutes, lives, answer mode,
// the CEFR level on a skill page).
// Native radios in a fieldset: Tab reaches the group once, arrows move the
// selection, Space selects, and Enter selects instead of submitting a form.
export function SegmentedControl<V extends string>({
  label, showLabel = false, hint, options, value, onChange, name, disabled = false, size = 'md',
}: SegmentedControlProps<V>) {
  const id = React.useId();
  const hintId = `${id}-hint`;
  return (
    <fieldset className="v2-segmented-field" disabled={disabled} aria-describedby={hint ? hintId : undefined}>
      <legend className={showLabel ? 'v2-segmented-field__legend' : 'v2-visually-hidden'}>{label}</legend>
      <div className={`v2-segmented v2-segmented--${size}`}>
        {options.map(({ value: optionValue, label: optionLabel, icon: Icon }) => (
          <label key={optionValue} className="v2-segmented__option">
            <input
              className="v2-segmented__input"
              type="radio"
              name={name ?? `segmented-${id}`}
              value={optionValue}
              checked={optionValue === value}
              onChange={() => onChange(optionValue)}
              onKeyDown={event => {
                if (event.key !== 'Enter') return;
                event.preventDefault();
                onChange(optionValue);
              }}
            />
            <span className="v2-segmented__text">
              {Icon ? <Icon size={size === 'sm' ? 14 : 16} aria-hidden="true" /> : null}
              {optionLabel}
            </span>
          </label>
        ))}
      </div>
      {hint ? <p className="v2-segmented-field__hint" id={hintId}>{hint}</p> : null}
    </fieldset>
  );
}
