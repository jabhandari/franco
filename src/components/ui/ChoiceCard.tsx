import React from 'react';
import { CircleCheck } from 'lucide-react';
import { Tag } from './Tag';
import type { TagTone } from './Tag';
import { moveChoiceFocus, tabStopIndex } from './roving';

export type ChoiceCardTag = { label: string; tone?: TagTone };

export type ChoiceCardProps = {
  title: string;
  blurb?: string;
  tag?: ChoiceCardTag;
  pressed: boolean;
  onPress: () => void;
  disabled?: boolean;
  // Set by ChoiceCardGroup for its single Tab stop.
  tabIndex?: 0 | -1;
  // Position in a ChoiceCardGroup, for its arrow keys.
  index?: number;
  // Language of the title ("fr" for French answers).
  lang?: string;
  key?: React.Key;
};

// Large selectable card (onboarding goals). A toggle button: aria-pressed
// carries the state. Selected: tint fill, a 2px primary border and a check.
// The tag sits under the blurb, as on the onboarding board.
export function ChoiceCard({ title, blurb, tag, pressed, onPress, disabled = false, tabIndex, index, lang }: ChoiceCardProps) {
  return (
    <button
      type="button"
      className="v2-choice-card"
      aria-pressed={pressed}
      disabled={disabled}
      tabIndex={tabIndex}
      data-choice={index}
      onClick={onPress}
    >
      <span className="v2-choice-card__head">
        <span className="v2-choice-card__title" lang={lang}>{title}</span>
        {pressed ? <CircleCheck className="v2-choice-card__check" size={22} aria-hidden="true" /> : null}
      </span>
      {blurb ? <span className="v2-choice-card__blurb">{blurb}</span> : null}
      {tag ? <Tag tone={tag.tone ?? 'neutral'} size="sm">{tag.label}</Tag> : null}
    </button>
  );
}

export type ChoiceCardOption<V extends string> = { value: V; title: string; blurb?: string; tag?: ChoiceCardTag };

export type ChoiceCardGroupProps<V extends string> = {
  // Accessible group name.
  label: string;
  options: readonly ChoiceCardOption<V>[];
  value: V | null;
  onChange: (value: V) => void;
  columns?: 1 | 2 | 3;
  disabled?: boolean;
  // Show the label as a heading above the cards (FRA-250); otherwise it
  // only names the group for assistive tech.
  showLabel?: boolean;
  // Language of the card titles ("fr" for French answers).
  lang?: string;
  // Focus the group's Tab stop when it mounts (the next quiz question).
  autoFocus?: boolean;
  key?: React.Key;
};

// Single-select group of ChoiceCards. One Tab stop; arrows move the
// selection; Space or Enter selects. Follow-up content under the group (the
// onboarding "follow-up" slot) is the caller's layout, not the group's.
export function ChoiceCardGroup<V extends string>({ label, options, value, onChange, columns = 2, disabled = false, showLabel = false, lang, autoFocus = false }: ChoiceCardGroupProps<V>) {
  const stop = tabStopIndex(options.map(option => option.value === value));
  const labelId = React.useId();
  const groupRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!autoFocus) return;
    const target = groupRef.current?.querySelector('[tabindex="0"]');
    if (target instanceof HTMLElement) target.focus();
  }, [autoFocus]);
  const group = (
    <div
      ref={groupRef}
      className={`v2-choice-group v2-choice-group--cols-${columns}`}
      role="group"
      aria-label={showLabel ? undefined : label}
      aria-labelledby={showLabel ? labelId : undefined}
      onKeyDown={event => {
        const next = moveChoiceFocus(event);
        if (next !== null) onChange(options[next].value);
      }}
    >
      {options.map((option, index) => (
        <ChoiceCard
          key={option.value}
          index={index}
          title={option.title}
          blurb={option.blurb}
          tag={option.tag}
          pressed={option.value === value}
          onPress={() => onChange(option.value)}
          disabled={disabled}
          tabIndex={index === stop ? 0 : -1}
          lang={lang}
        />
      ))}
    </div>
  );
  if (!showLabel) return group;
  return (
    <div className="v2-choice-field">
      <h2 id={labelId} className="v2-choice-field__label">{label}</h2>
      {group}
    </div>
  );
}
