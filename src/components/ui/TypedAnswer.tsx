import React from 'react';
import { AccentKeys } from './AccentKeys';
import { Button } from './Button';

export type TypedAnswerState = 'idle' | 'correct' | 'incorrect';

// The French letters a typed lesson answer needs (no guillemets).
export const TYPED_ANSWER_KEYS: readonly string[] = ['é', 'è', 'ê', 'ë', 'à', 'â', 'ç', 'î', 'ï', 'ô', 'û', 'ù', 'œ'];

export type TypedAnswerProps = {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  // Enter or the Check button; not called once the answer is checked.
  onCheck: () => void;
  state?: TypedAnswerState;
  placeholder?: string;
  checkLabel?: string;
  // A line under the input ("Spelling and word order count…").
  hint?: string;
  key?: React.Key;
};

// A typed French answer (FRA-253, Your turn): the input, a Check button and
// accent keys bound to the input. Locks once checked; the state colours it.
export function TypedAnswer({
  label = 'Your answer', value, onChange, onCheck, state = 'idle', placeholder = 'Type in French…', checkLabel = 'Check', hint,
}: TypedAnswerProps) {
  const input = React.useRef<HTMLInputElement>(null);
  const inputId = React.useId();
  const hintId = React.useId();
  const checked = state !== 'idle';
  return (
    <form className={`v2-typed-answer v2-typed-answer--${state}`} onSubmit={event => { event.preventDefault(); if (!checked) onCheck(); }}>
      <label className="v2-typed-answer__label" htmlFor={inputId}>{label}</label>
      <span className="v2-typed-answer__row">
        <input
          ref={input}
          id={inputId}
          className="v2-input v2-typed-answer__input"
          lang="fr"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          value={value}
          placeholder={placeholder}
          disabled={checked}
          aria-invalid={state === 'incorrect' || undefined}
          aria-describedby={hint ? hintId : undefined}
          onChange={event => onChange(event.target.value)}
        />
        <Button type="submit" variant="solid" disabled={checked}>{checkLabel}</Button>
      </span>
      {hint ? <span id={hintId} className="v2-typed-answer__hint">{hint}</span> : null}
      <AccentKeys target={input} keys={TYPED_ANSWER_KEYS} disabled={checked} />
    </form>
  );
}
