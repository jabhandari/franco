import React from 'react';
import { ArrowRight } from 'lucide-react';
import { ActionLink, type LinkAction } from './ActionLink';
import { Button } from './Button';
import { WatchOut } from './WatchOut';

export type MistakeCardProps = {
  // "2 of 14 · Reading · The subjunctive": where the learner is in the deck.
  position: string;
  // "Missed on 2 December".
  missedOn: string;
  // The learner's wrong answer, struck, and what to do now.
  note: { title: string; wrong: string | null; why: string };
  // The exercise to try again (an ExerciseCard).
  children: React.ReactNode;
  // Once answered, Next is the main action; before, it skips quietly.
  answered: boolean;
  nextLabel: string;
  onNext: () => void;
  // The lesson on this mistake's topic, when it has one.
  lesson?: LinkAction | null;
  // Moving on to this card: focus its position line, so a screen reader
  // hears where the learner is and Tab starts at the new exercise.
  autoFocus?: boolean;
  key?: React.Key;
};

// One mistake in the review (FRA-51): where it sits in the deck, when it was
// missed and with what, the exercise to try again, then Next and the lesson.
export function MistakeCard({ position, missedOn, note, children, answered, nextLabel, onNext, lesson = null, autoFocus = false }: MistakeCardProps) {
  const id = React.useId();
  const positionRef = React.useRef<HTMLParagraphElement>(null);
  React.useEffect(() => { if (autoFocus) positionRef.current?.focus(); }, [autoFocus]);
  return (
    <section className="v2-mistake-card" aria-labelledby={id}>
      <div className="v2-mistake-card__meta">
        <p className="v2-mistake-card__position" id={id} ref={positionRef} tabIndex={-1}>{position}</p>
        <p className="v2-mistake-card__missed">{missedOn}</p>
      </div>
      <WatchOut title={note.title} wrong={note.wrong} why={note.why} />
      <div className="v2-mistake-card__exercise">{children}</div>
      <div className="v2-mistake-card__footer">
        <Button variant={answered ? 'solid' : 'ghost'} icon={ArrowRight} iconPosition="after" onClick={onNext}>{nextLabel}</Button>
        {lesson ? <ActionLink action={lesson} /> : null}
      </div>
    </section>
  );
}
