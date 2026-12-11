import React from 'react';
import type { DialectVariant } from '../../types';
import { SegmentedControl } from './SegmentedControl';
import type { SegmentOption } from './SegmentedControl';

// label and hint: My path shows it as "Accent" (FRA-252). bare: no visible
// legend or hint, for a row that shows them itself (Profile, FRA-268).
type Props = { value?: DialectVariant; onChange?: (value: DialectVariant) => void; disabled?: boolean; label?: string; hint?: string; bare?: boolean };
const HINT = 'Shared French is always included. Your concept progress stays together.';

const variants: SegmentOption<DialectVariant>[] = [
  { value: 'france', label: 'France' }, { value: 'quebec', label: 'Québec' }, { value: 'both', label: 'Both' },
];

// France / Québec / Both, on SegmentedControl (FRA-244). Without onChange it keeps its own state and still submits as
// the `dialect_variant` form field.
export function DialectPicker({ value = 'both', onChange, disabled, label = 'French variant', hint = HINT, bare = false }: Props) {
  const [own, setOwn] = React.useState<DialectVariant>(value);
  return (
    <SegmentedControl
      label={label}
      showLabel={!bare}
      hint={bare ? undefined : hint}
      name="dialect_variant"
      options={variants}
      value={onChange ? value : own}
      onChange={next => (onChange ? onChange(next) : setOwn(next))}
      disabled={disabled}
    />
  );
}
