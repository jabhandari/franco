import React from 'react';
import { Check } from 'lucide-react';

export type OnboardingRailStep = { title: string; hint: string };
export type OnboardingQuote = { french: string; english: string };

export type OnboardingStepProps = {
  // The step rail. Leave empty for a single question (the goal prompt).
  steps?: readonly OnboardingRailStep[];
  // Index of the current step in `steps`; earlier steps show as done.
  current?: number;
  // "Step 1 of 3".
  eyebrow?: string;
  title: React.ReactNode;
  lede?: React.ReactNode;
  // A French line at the foot of the rail, with its translation.
  quote?: OnboardingQuote;
  // A quiet way out at the foot of the rail ("Log out").
  exit?: { label: string; onClick: () => void };
  // The step's question: choices, follow-ups, a quiz.
  children: React.ReactNode;
  // The step's actions.
  footer: React.ReactNode;
};

// FRA-250: the onboarding screen. A navy rail (brand, the steps, a French
// line) beside the step: eyebrow, question, body and footer. It stands in
// for the app shell until onboarding is done. Focus moves to the question
// when the step changes, so screen readers hear the new step.
export function OnboardingStep({ steps = [], current = 0, eyebrow, title, lede, quote, exit, children, footer }: OnboardingStepProps) {
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => {
    headingRef.current?.focus();
  }, [current, eyebrow]);
  return (
    <div className="v2-onboarding">
      <aside className="v2-onboarding__rail" aria-label="Setup">
        <p className="v2-onboarding__brand">
          <span className="v2-onboarding__mark" aria-hidden="true">fr</span>
          Franco
        </p>
        {steps.length ? (
          <ol className="v2-onboarding__steps" aria-label="Setup steps">
            {steps.map((step, index) => {
              const state = index < current ? 'done' : index === current ? 'current' : 'next';
              return (
                <li key={step.title} className={`v2-onboarding__step v2-onboarding__step--${state}`} aria-current={state === 'current' ? 'step' : undefined}>
                  <span className="v2-onboarding__number" aria-hidden="true">{state === 'done' ? <Check size={16} /> : index + 1}</span>
                  <span className="v2-onboarding__step-text">
                    <strong className="v2-onboarding__step-title">
                      {step.title}
                      {state === 'done' ? <span className="v2-visually-hidden"> (done)</span> : null}
                    </strong>
                    <span className="v2-onboarding__step-hint">{step.hint}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        ) : null}
        {quote || exit ? (
          <div className="v2-onboarding__foot">
            {quote ? (
              <figure className="v2-onboarding__quote">
                <blockquote className="v2-onboarding__french" lang="fr">{quote.french}</blockquote>
                <figcaption className="v2-onboarding__english">{quote.english}</figcaption>
              </figure>
            ) : null}
            {exit ? <button type="button" className="v2-onboarding__exit" onClick={exit.onClick}>{exit.label}</button> : null}
          </div>
        ) : null}
      </aside>
      <main className="v2-onboarding__main">
        <header className="v2-onboarding__header">
          {eyebrow ? <p className="v2-onboarding__eyebrow">{eyebrow}</p> : null}
          <h1 ref={headingRef} className="v2-onboarding__title" tabIndex={-1}>{title}</h1>
          {lede ? <p className="v2-onboarding__lede">{lede}</p> : null}
        </header>
        {children}
        <div className="v2-onboarding__footer">{footer}</div>
      </main>
    </div>
  );
}
