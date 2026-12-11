import React from 'react';
import { Button } from './Button';
import { TokenTray, WordToken } from './Token';

export type WordBankState = 'idle' | 'correct' | 'incorrect';

export type WordBankProps = {
  // The tokens in display order (shuffled by the caller).
  tokens: readonly string[];
  // Indexes into tokens, in sentence order.
  placed: readonly number[];
  onPlace: (index: number) => void;
  onRemove: (index: number) => void;
  // A Check button, for banks with extra words (FRA-249 distractors). Without
  // it the caller checks once every token is placed.
  onCheck?: () => void;
  state?: WordBankState;
  hint?: string;
  key?: React.Key;
};

// Build a French sentence from word tokens (FRA-255, lesson Master it):
// "Your sentence" above, the bank below. A token moves on tap, Enter or a
// swipe, and focus follows to the next token, so the whole build works from
// the keyboard. The bank hides once every word is placed. Locks once
// checked; the state colours the sentence. When a checked answer is cleared
// (Try again), focus returns to the bank.
export function WordBank({
  tokens, placed, onPlace, onRemove, onCheck, state = 'idle', hint = 'Tap words to add them to your sentence. Tap a placed word to take it back.',
}: WordBankProps) {
  const checked = state !== 'idle';
  const available = tokens.map((_, index) => index).filter(index => !placed.includes(index));
  const tray = React.useRef<HTMLDivElement>(null);
  const bank = React.useRef<HTMLDivElement>(null);
  const pending = React.useRef<{ area: 'tray' | 'bank'; at: number } | null>(null);
  const previous = React.useRef(state);
  React.useEffect(() => {
    const target = pending.current;
    pending.current = null;
    if (!target) return;
    const [first, second] = target.area === 'bank' ? [bank, tray] : [tray, bank];
    const own = first.current?.querySelectorAll('button') ?? [];
    const other = second.current?.querySelectorAll('button') ?? [];
    if (own.length) own[Math.min(target.at, own.length - 1)].focus();
    else if (other.length) other[other.length - 1].focus();
  });
  React.useEffect(() => {
    if (previous.current !== 'idle' && state === 'idle') bank.current?.querySelector('button')?.focus();
    previous.current = state;
  }, [state]);
  function place(index: number) {
    if (checked) return;
    pending.current = { area: 'bank', at: available.indexOf(index) };
    onPlace(index);
  }
  function remove(index: number) {
    if (checked) return;
    pending.current = { area: 'tray', at: placed.indexOf(index) };
    onRemove(index);
  }
  return (
    <div className={`v2-word-bank v2-word-bank--${state}`}>
      {hint ? <p className="v2-word-bank__hint">{hint}</p> : null}
      <span className="v2-word-bank__label" aria-hidden="true">Your sentence</span>
      <div ref={tray} className="v2-word-bank__tray">
        <TokenTray variant="answer" label="Your sentence" emptyHint="Tap a word below to begin.">
          {placed.map(index => (
            <WordToken key={`placed-${index}`} placed lang="fr" label={`Remove ${tokens[index]}`} disabled={checked} onClick={() => remove(index)} onSwipe={() => remove(index)}>{tokens[index]}</WordToken>
          ))}
        </TokenTray>
      </div>
      {available.length ? <>
        <span className="v2-word-bank__label" aria-hidden="true">Word bank</span>
        <div ref={bank} className="v2-word-bank__bank">
          <TokenTray variant="bank" label="Word bank">
            {available.map(index => (
              <WordToken key={`bank-${index}`} lang="fr" disabled={checked} onClick={() => place(index)} onSwipe={() => place(index)}>{tokens[index]}</WordToken>
            ))}
          </TokenTray>
        </div>
      </> : null}
      {onCheck ? <span className="v2-word-bank__check"><Button variant="solid" disabled={checked || !placed.length} onClick={onCheck}>Check</Button></span> : null}
    </div>
  );
}
