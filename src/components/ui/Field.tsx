import React from 'react';

// Aria attribute values are caller-provided primitives by definition.
type AriaValue = string | number | boolean | undefined;

export type FieldProps = {
  label?: React.ReactNode;
  children?: React.ReactNode;
  // FRA-271: help under the input, tied to it with aria-describedby
  // ("At least 8 characters.").
  hint?: string;
  // FRA-271: a quiet link or button at the end of the label row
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

// Labeled input (FRA-268): the label above a bordered input.
export function Field({ label, children, hint, action, ...inputProps }: FieldProps) {
  const id = React.useId();
  if ((hint || action) && !children) {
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
  return (
    <label className="v2-field">
      <span className="v2-field__label">{label}</span>
      {children || <input className="v2-input" {...inputProps} />}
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
  // FRA-273: monospace, for JSON and code.
  code?: boolean;
  key?: React.Key;
  [ariaProp: `aria-${string}`]: AriaValue;
};

// Multi-line answer box: textarea.v2-input.v2-textarea.
export function Textarea({ rows = 3, code = false, ...rest }: TextareaProps) {
  return <textarea className={`v2-input v2-textarea${code ? ' v2-textarea--code' : ''}`} rows={rows} {...rest} />;
}
