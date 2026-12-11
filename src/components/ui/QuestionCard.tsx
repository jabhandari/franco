import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from './Button';

export type QuestionCardProps = {
  // "Question 13 of 36 · Listening passage": where the learner is in the set.
  position: string;
  // The exercise (an ExerciseCard), with a listening item's audio above it.
  children: React.ReactNode;
  // Before an answer the footer offers a quiet Skip; once answered, Next is
  // the main action.
  answered: boolean;
  nextLabel: string;
  onNext: () => void;
  // The next page of questions is loading: Next waits.
  busy?: boolean;
  // Moving on to this card: focus its position line, so a screen reader
  // hears where the learner is and Tab starts at the new exercise.
  autoFocus?: boolean;
  key?: React.Key;
};

// One practice question at a time (FRA-284): the position line, the
// exercise, then Skip or Next.
export function QuestionCard({ position, children, answered, nextLabel, onNext, busy = false, autoFocus = false }: QuestionCardProps) {
  const id = React.useId();
  const positionRef = React.useRef<HTMLParagraphElement>(null);
  React.useEffect(() => { if (autoFocus) positionRef.current?.focus(); }, [autoFocus]);
  return (
    <section className="v2-question-card" aria-labelledby={id} aria-busy={busy || undefined}>
      <p className="v2-question-card__position" id={id} ref={positionRef} tabIndex={-1}>{position}</p>
      <div className="v2-question-card__exercise">{children}</div>
      <div className="v2-question-card__footer">
        <Button variant={answered ? 'solid' : 'ghost'} icon={ArrowRight} iconPosition="after" disabled={busy} onClick={onNext}>{nextLabel}</Button>
      </div>
    </section>
  );
}
