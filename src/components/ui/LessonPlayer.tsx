import React from 'react';
import { ArrowLeft, ArrowRight, RotateCcw, X } from 'lucide-react';
import { Button } from './Button';
import { IconButton } from './IconButton';
import { LessonStepper, type LessonStepperItem } from './LessonStepper';
import { Meter } from './Meter';

// retry: "Try again" after a wrong Master it answer (icon before the label).
export type LessonPlayerAction = { label: string; onClick: () => void; kind?: 'next' | 'retry' };

export type LessonPlayerProps = {
  // "B1 · Introduction to Subjunctive · Lesson 2 of 5"
  meta: string;
  title: string;
  // The lesson's steps across the top; not shown with `progress`.
  steps?: LessonStepperItem[];
  // A run of questions with no steps (the level checkpoint, FRA-257): a
  // meter in place of the stepper ("12 of 36").
  progress?: { label: string; done: number; total: number };
  // "Step 2 of 5 · Quick check"
  eyebrow: string;
  heading: React.ReactNode;
  // The heading takes focus whenever this changes (a new step or question).
  focusKey: string;
  // "Question 1 of 3" with dots, beside the eyebrow.
  count?: { index: number; total: number; noun?: string };
  // The close button and Esc.
  onExit: () => void;
  exitLabel?: string;
  onBack?: () => void;
  backLabel?: string;
  // The primary action; hidden while null (an unanswered question).
  next?: LessonPlayerAction | null;
  nextNote?: string;
  // Continue takes focus when this changes to a new value (an answer was
  // checked), so Enter checks and Enter again continues.
  nextFocusKey?: string | null;
  aside?: React.ReactNode;
  asideLabel?: string;
  // The lesson's results (a LessonResult, FRA-256): shown in place of the
  // step, with no eyebrow, heading, actions or side column.
  result?: React.ReactNode;
  children?: React.ReactNode;
  key?: React.Key;
};

// One lesson step per screen (FRA-253): a focus mode without the app's nav,
// with the lesson's steps across the top, Back and Continue under the step
// (a sticky bar on phones) and an optional side column. Esc exits. Once the
// lesson is done, `result` takes the whole body (FRA-256).
export function LessonPlayer({
  meta, title, steps = [], progress, eyebrow, heading, focusKey, count, onExit, exitLabel = 'Close lesson and go back to My path',
  onBack, backLabel = 'Back', next, nextNote, nextFocusKey, aside, asideLabel = 'About this lesson', result, children,
}: LessonPlayerProps) {
  const headingId = React.useId();
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const nextRef = React.useRef<HTMLButtonElement>(null);
  const exit = React.useRef(onExit);
  exit.current = onExit;
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) exit.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  React.useEffect(() => { headingRef.current?.focus(); }, [focusKey]);
  React.useEffect(() => { if (nextFocusKey) nextRef.current?.focus(); }, [nextFocusKey]);
  const noun = count?.noun ?? 'Question';
  return (
    <div className="v2-lesson-player">
      <header className="v2-lesson-player__header">
        <div className="v2-lesson-player__lesson">
          <IconButton icon={X} label={exitLabel} onClick={onExit} />
          <span className="v2-lesson-player__titles">
            <span className="v2-lesson-player__meta">{meta}</span>
            <strong className="v2-lesson-player__title">{title}</strong>
          </span>
        </div>
        {progress ? (
          <div className="v2-lesson-player__progress">
            <Meter label={progress.label} value={progress.total ? (progress.done / progress.total) * 100 : 0} valueLabel={`${progress.done} of ${progress.total}`} size="sm" />
          </div>
        ) : steps.length ? <LessonStepper steps={steps} /> : null}
      </header>
      {result ? <div className="v2-lesson-player__result">{result}</div> : (
      <div className="v2-lesson-player__body">
        <section className="v2-lesson-player__main" aria-labelledby={headingId}>
          <div className="v2-lesson-player__column">
            <div className="v2-lesson-player__top">
              <span className="v2-lesson-player__eyebrow">{eyebrow}</span>
              {count && count.total > 1 ? (
                <span className="v2-lesson-player__count">
                  <span className="v2-lesson-player__dots" aria-hidden="true">
                    {Array.from({ length: count.total }, (_, index) => (
                      <span key={index} className={index === count.index ? 'v2-lesson-player__dot v2-lesson-player__dot--current' : index < count.index ? 'v2-lesson-player__dot v2-lesson-player__dot--done' : 'v2-lesson-player__dot'} />
                    ))}
                  </span>
                  {`${noun} ${count.index + 1} of ${count.total}`}
                </span>
              ) : null}
            </div>
            <h1 id={headingId} ref={headingRef} tabIndex={-1} className="v2-lesson-player__heading">{heading}</h1>
            <div className="v2-lesson-player__content">{children}</div>
            {onBack || next || nextNote ? (
              <div className="v2-lesson-player__actions">
                {onBack ? <Button variant="secondary" icon={ArrowLeft} onClick={onBack}>{backLabel}</Button> : null}
                {next ? <Button ref={nextRef} variant="solid" icon={next.kind === 'retry' ? RotateCcw : ArrowRight} iconPosition={next.kind === 'retry' ? 'before' : 'after'} onClick={next.onClick}>{next.label}</Button> : null}
                {nextNote ? <span className="v2-lesson-player__note">{nextNote}</span> : null}
              </div>
            ) : null}
          </div>
        </section>
        {aside ? <aside className="v2-lesson-player__aside" aria-label={asideLabel}>{aside}</aside> : null}
      </div>
      )}
    </div>
  );
}
