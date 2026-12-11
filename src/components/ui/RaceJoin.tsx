import React from 'react';
import { Swords, Users } from 'lucide-react';
import { Button } from './Button';
import type { GameAction } from './Games';

// FRA-265, Play: race a friend. Create a room, or join one with its code.
// The join form is a real form (Enter submits); its error is announced and
// tied to the input.
export type RaceJoinProps = {
  eyebrow: string;
  title: string;
  steps: readonly string[];
  // Under the decorative race art.
  caption: string;
  create: GameAction;
  // A quieter link beside Create (the learner's open rooms).
  rooms?: GameAction | null;
  // Why creating a room failed (the server's message: too many open rooms…).
  createError?: string | null;
  code: string;
  onCodeChange: (code: string) => void;
  onJoin: () => void;
  joining?: boolean;
  error?: string | null;
  codeLabel?: string;
  placeholder?: string;
};

// The decorative runners: three friends mid-race on the same ten questions.
const RUNNERS: readonly { initial: string; done: number; tone: 'navy' | 'primary' | 'ember' }[] = [
  { initial: 'D', done: 8, tone: 'navy' },
  { initial: 'A', done: 7, tone: 'primary' },
  { initial: 'L', done: 5, tone: 'ember' },
];

export function RaceJoin({
  eyebrow, title, steps, caption, create, rooms, createError, code, onCodeChange, onJoin, joining = false, error, codeLabel = 'Got a room code?', placeholder = 'e.g. 4kX9qZ2m',
}: RaceJoinProps) {
  const titleId = React.useId();
  const inputId = React.useId();
  const errorId = React.useId();
  return (
    <section className="v2-race-join" aria-labelledby={titleId}>
      <div className="v2-race-join__art" aria-hidden="true">
        {RUNNERS.map(({ initial, done, tone }) => (
          <span key={initial} className={`v2-race-join__runner v2-race-join__runner--${tone}`}>
            <span className="v2-race-join__avatar">{initial}</span>
            <span className="v2-race-join__track"><span className="v2-race-join__fill" style={{ width: `${done * 10}%` }} /></span>
            <strong className="v2-race-join__score">{done}/10</strong>
          </span>
        ))}
        <span className="v2-race-join__caption"><Users size={16} />{caption}</span>
      </div>
      <div className="v2-race-join__body">
        <span className="v2-race-join__eyebrow">{eyebrow}</span>
        <h2 className="v2-race-join__title" id={titleId}>{title}</h2>
        <ol className="v2-race-join__steps">
          {steps.map((step, index) => <li key={step} className="v2-race-join__step"><span className="v2-race-join__step-number" aria-hidden="true">{index + 1}</span>{step}</li>)}
        </ol>
        <div className="v2-race-join__actions">
          <div className="v2-race-join__create">
            <Button variant="solid" onClick={create.onClick} disabled={create.disabled} icon={create.icon ?? Swords}>{create.label}</Button>
            {rooms ? <Button variant="link" onClick={rooms.onClick} disabled={rooms.disabled} icon={rooms.icon}>{rooms.label}</Button> : null}
            {createError ? <p className="v2-race-join__error" role="alert">{createError}</p> : null}
          </div>
          <form className="v2-race-join__form" onSubmit={event => { event.preventDefault(); onJoin(); }} noValidate>
            <label className="v2-race-join__label" htmlFor={inputId}>{codeLabel}</label>
            <span className="v2-race-join__field">
              <input
                id={inputId}
                className="v2-race-join__input"
                value={code}
                onChange={event => onCodeChange(event.target.value)}
                placeholder={placeholder}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                maxLength={16}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
              />
              <button className="v2-race-join__submit" type="submit" disabled={joining}>{joining ? 'Joining…' : 'Join'}</button>
            </span>
            {error ? <p className="v2-race-join__error" id={errorId} role="alert">{error}</p> : null}
          </form>
        </div>
      </div>
    </section>
  );
}
