import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { toggleChoice } from '../../presenters/choice-input.presenter';
import { moveChoiceFocus, tabStopIndex } from './roving';

export type ChipOption<V extends string> = { value: V; label: string; icon?: LucideIcon | null };

type ChipGroupBase<V extends string> = {
  // Accessible group name.
  label: string;
  options: readonly ChipOption<V>[];
  disabled?: boolean;
  // Show the label above the chips (FRA-250); otherwise it only names the
  // group for assistive tech.
  showLabel?: boolean;
  // A short line under the chips, tied to the group as its description.
  hint?: string;
  key?: React.Key;
};

export type ChipGroupProps<V extends string> =
  | (ChipGroupBase<V> & { multiple?: false; value: V | null; onChange: (value: V) => void })
  | (ChipGroupBase<V> & { multiple: true; value: readonly V[]; onChange: (value: V[]) => void });

// Single- or multi-select chips (timing, daily minutes, filters). Toggle
// buttons with aria-pressed and 44px targets. One Tab stop: arrows move
// focus, and in single-select they move the selection too. Space or Enter
// toggles the focused chip. The tab stop follows focus, not selection — in
// multi-select the arrows move focus without changing selection, so a
// selection-derived tab stop would make Tab land back on the selected chip
// instead of leaving the group.
export function ChipGroup<V extends string>(props: ChipGroupProps<V>) {
  const { label, options, disabled = false, showLabel = false, hint } = props;
  const labelId = React.useId();
  const hintId = React.useId();
  const isOn = (value: V) => (props.multiple === true ? props.value.includes(value) : props.value === value);
  const press = (value: V) => {
    if (props.multiple === true) props.onChange(toggleChoice(props.value, value, options.map(option => option.value)));
    else props.onChange(value);
  };
  const [focusIndex, setFocusIndex] = React.useState<number | null>(null);
  const selectedStop = tabStopIndex(options.map(option => isOn(option.value)));
  const stop = focusIndex !== null && focusIndex < options.length ? focusIndex : selectedStop;
  const group = (
    <div
      className="v2-chip-group"
      role="group"
      aria-label={showLabel ? undefined : label}
      aria-labelledby={showLabel ? labelId : undefined}
      aria-describedby={hint ? hintId : undefined}
      onKeyDown={event => {
        const next = moveChoiceFocus(event);
        if (next !== null && props.multiple !== true) props.onChange(options[next].value);
      }}
      onBlur={event => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setFocusIndex(null);
      }}
    >
      {options.map(({ value, label: chipLabel, icon: Icon }, index) => (
        <button
          key={value}
          type="button"
          className="v2-chip"
          aria-pressed={isOn(value)}
          disabled={disabled}
          tabIndex={index === stop ? 0 : -1}
          data-choice={index}
          onFocus={() => setFocusIndex(index)}
          onClick={() => press(value)}
        >
          {Icon ? <Icon size={16} aria-hidden="true" /> : null}
          {chipLabel}
        </button>
      ))}
    </div>
  );
  if (!showLabel && !hint) return group;
  return (
    <div className="v2-chip-field">
      {showLabel ? <span id={labelId} className="v2-chip-field__label">{label}</span> : null}
      {group}
      {hint ? <span id={hintId} className="v2-chip-field__hint">{hint}</span> : null}
    </div>
  );
}
