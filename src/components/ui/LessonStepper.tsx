import React from 'react';
import { Check } from 'lucide-react';

export type LessonStepperState = 'done' | 'current' | 'todo';
export type LessonStepperItem = {
  id: string;
  label: string;
  state: LessonStepperState;
  // Outline only: a line under the label ("3 questions", "You are here").
  detail?: string;
};

export type LessonStepperProps = {
  steps: LessonStepperItem[];
  // bar: the header's segmented bar (labels hide on phones). outline: a
  // numbered list with details, for the lesson's side column.
  variant?: 'bar' | 'outline';
  // Outline only: the list's heading.
  heading?: string;
  key?: React.Key;
};

// The lesson player's steps (FRA-253): Learn · Quick check · Your turn ·
// Read · Master it, with done, current and to-do states.
export function LessonStepper({ steps, variant = 'bar', heading = 'In this lesson' }: LessonStepperProps) {
  const headingId = React.useId();
  const current = steps.findIndex(step => step.state === 'current');
  if (variant === 'outline') {
    return (
      <section className="v2-lesson-outline" aria-labelledby={headingId}>
        <h2 id={headingId} className="v2-lesson-outline__heading">{heading}</h2>
        <ol className="v2-lesson-outline__list">
          {steps.map((step, index) => (
            <li key={step.id} className={`v2-lesson-outline__step v2-lesson-outline__step--${step.state}`} aria-current={step.state === 'current' ? 'step' : undefined}>
              <span className="v2-lesson-outline__mark" aria-hidden="true">{step.state === 'done' ? <Check size={14} strokeWidth={3} /> : index + 1}</span>
              <span className="v2-lesson-outline__text">
                <strong className="v2-lesson-outline__label">{step.label}{step.state === 'done' ? <span className="v2-visually-hidden">, done</span> : null}</strong>
                {step.detail ? <span className="v2-lesson-outline__detail">{step.detail}</span> : null}
              </span>
            </li>
          ))}
        </ol>
      </section>
    );
  }
  const label = current >= 0 ? `Lesson steps: step ${current + 1} of ${steps.length}, ${steps[current].label}` : 'Lesson steps';
  return (
    <ol className="v2-lesson-stepper" aria-label={label}>
      {steps.map(step => (
        <li key={step.id} className={`v2-lesson-stepper__step v2-lesson-stepper__step--${step.state}`} aria-current={step.state === 'current' ? 'step' : undefined}>
          <span className="v2-lesson-stepper__bar" aria-hidden="true" />
          <span className="v2-lesson-stepper__label">{step.label}{step.state === 'done' ? <span className="v2-visually-hidden">, done</span> : null}</span>
        </li>
      ))}
    </ol>
  );
}
