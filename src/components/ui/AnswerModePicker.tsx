import React from 'react';
import { Keyboard, Mic } from 'lucide-react';
import { SegmentedControl } from './SegmentedControl';

export type AnswerMode = 'spoken' | 'typed';

type Props = {
  value: AnswerMode;
  onChange: (value: AnswerMode) => void;
  onSpokenAction?: () => void;
  spokenLabel?: string;
  disabled?: boolean;
};

// Speak or type, on SegmentedControl (FRA-244). Public props are unchanged;
// choosing "spoken" runs onSpokenAction instead of onChange when given.
export function AnswerModePicker({ value, onChange, onSpokenAction, spokenLabel = 'Record yourself', disabled = false }: Props) {
  return (
    <SegmentedControl<AnswerMode>
      label="How to answer"
      options={[{ value: 'spoken', label: spokenLabel, icon: Mic }, { value: 'typed', label: 'Type answer', icon: Keyboard }]}
      value={value}
      onChange={next => (next === 'spoken' && onSpokenAction ? onSpokenAction() : onChange(next))}
      disabled={disabled}
    />
  );
}
