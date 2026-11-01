import React from 'react';
import type { DialectVariant } from '../../types';

type Props = { value?: DialectVariant; onChange?: (value: DialectVariant) => void; disabled?: boolean };
const variants: { value: DialectVariant; label: string }[] = [
  { value: 'france', label: 'France' }, { value: 'quebec', label: 'Québec' }, { value: 'both', label: 'Both' },
];
export function DialectPicker({ value = 'both', onChange, disabled }: Props) {
  return <fieldset className="dialect-picker" disabled={disabled}>
    <legend>French variant</legend>
    <div className="dialect-options">{variants.map(option => <label key={option.value}>
      <input type="radio" name="dialect_variant" value={option.value} checked={onChange ? value === option.value : undefined}
        defaultChecked={onChange ? undefined : option.value === value} onChange={() => onChange?.(option.value)} />
      {option.label}
    </label>)}</div>
    <p>Shared French is always included. Your concept progress stays together.</p>
  </fieldset>;
}
