import React from 'react';
import { AppLink, type NavigateHandler } from './AppLink';

export type PlanStepProps = {
  number: number;
  // Why this step: "Weakest skill", "From your path", "Review".
  kicker: string;
  minutes: number;
  title: React.ReactNode;
  description?: React.ReactNode;
  href: string;
  onNavigate?: NavigateHandler;
  // The step to do next; highlighted.
  current?: boolean;
  key?: React.Key;
};

// One numbered step of Today's plan (FRA-254): a list item whose whole card
// links to the step. Render inside <CardGrid list>.
export function PlanStep({ number, kicker, minutes, title, description, href, onNavigate, current = false }: PlanStepProps) {
  return (
    <li className="v2-plan-step-item">
      <AppLink className={current ? 'v2-plan-step v2-plan-step--current' : 'v2-plan-step'} href={href} onNavigate={onNavigate} aria-current={current ? 'step' : undefined}>
        <span className="v2-plan-step__head">
          <span>{number} · {kicker}</span>
          <span>{minutes} min</span>
        </span>
        <strong className="v2-plan-step__title">{title}</strong>
        {description ? <span className="v2-plan-step__text">{description}</span> : null}
      </AppLink>
    </li>
  );
}
