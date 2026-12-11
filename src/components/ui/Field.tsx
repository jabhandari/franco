import React from 'react';
import type { LucideIcon } from 'lucide-react';

// Aria attribute values are caller-provided primitives by definition.
type AriaValue = string | number | boolean | undefined;

export type FieldProps = {
  label?: React.ReactNode;
  icon?: LucideIcon | null;
  iconSize?: number;
  children?: React.ReactNode;
  // v2 (FRA-268): the label above a bordered v2 input, no icon or wrapper.
  variant?: 'legacy' | 'v2';
  // v2 only (FRA-271): help under the input, tied to it with
  // aria-describedby ("At least 8 characters.").
  hint?: string;
  // v2 only (FRA-271): a quiet link or button at the end of the label row
  // ("Forgot password?"). It sits outside the <label>, so a click on it never
  // focuses the input.
  action?: React.ReactNode;
  // Remaining props land on the inner <input> (or are overridden by
  // an explicit children input).
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: React.ChangeEventHandler<HTMLInputElement>;
  onBlur?: React.FocusEventHandler<HTMLInputElement>;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
  placeholder?: string;
  type?: string;
  disabled?: boolean;
  required?: boolean;
  autoComplete?: string;
  autoFocus?: boolean;
  maxLength?: number;
  minLength?: number;
  readOnly?: boolean;
  pattern?: string;
  inputMode?: 'text' | 'numeric' | 'decimal' | 'tel' | 'search' | 'email' | 'url';
  key?: React.Key;
  [ariaProp: `aria-${string}`]: AriaValue;
};

// Labeled input with an icon: label > span.input-wrap > icon + input.
export function Field({ label, icon: Icon = null, iconSize = 18, children, variant = 'legacy', hint, action, ...inputProps }: FieldProps) {
  const id = React.useId();
  if (variant === 'v2' && (hint || action) && !children) {
    const hintId = `${id}-hint`;
    return (
      <div className="v2-field">
        <span className="v2-field__head">
          <label className="v2-field__label" htmlFor={id}>{label}</label>
          {action}
        </span>
        <input className="v2-input" id={id} aria-describedby={hint ? hintId : undefined} {...inputProps} />
        {hint ? <span className="v2-field__hint" id={hintId}>{hint}</span> : null}
      </div>
    );
  }
  if (variant === 'v2') {
    return (
      <label className="v2-field">
        <span className="v2-field__label">{label}</span>
        {children || <input className="v2-input" {...inputProps} />}
      </label>
    );
  }
  return (
    <label>
      {label}
      <span className="input-wrap">
        {Icon ? <Icon size={iconSize} aria-hidden="true" /> : null}
        {children || <input {...inputProps} />}
      </span>
    </label>
  );
}

export type FieldRowProps = { children: React.ReactNode };

// v2 (FRA-271): fields side by side that stack when there is no room for two
// 160 px columns (first and last name).
export function FieldRow({ children }: FieldRowProps) {
  return <div className="v2-field-row">{children}</div>;
}

export type TextareaProps = {
  rows?: number;
  value?: string;
  defaultValue?: string;
  onChange?: React.ChangeEventHandler<HTMLTextAreaElement>;
  placeholder?: string;
  disabled?: boolean;
  name?: string;
  maxLength?: number;
  minLength?: number;
  readOnly?: boolean;
  autoFocus?: boolean;
  required?: boolean;
  // v2 (FRA-273): the v2 input look; monospace for JSON and code.
  variant?: 'legacy' | 'v2' | 'v2-code';
  key?: React.Key;
  [ariaProp: `aria-${string}`]: AriaValue;
};

// Free-text answer box: textarea.free-text-input (v2: v2-input v2-textarea).
export function Textarea({ rows = 3, variant = 'legacy', ...rest }: TextareaProps) {
  const className = variant === 'legacy' ? 'free-text-input' : `v2-input v2-textarea${variant === 'v2-code' ? ' v2-textarea--code' : ''}`;
  return <textarea className={className} rows={rows} {...rest} />;
}
