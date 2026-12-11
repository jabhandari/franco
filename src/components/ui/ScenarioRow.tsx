import React from 'react';
import { AppLink, type NavigateHandler } from './AppLink';

export type ScenarioRowProps = {
  title: string;
  // Level and time ("B1 · 2 min").
  meta: string;
  href: string;
  onNavigate?: NavigateHandler;
  key?: React.Key;
};

// One speaking scenario (FRA-267): a link with its level and time, on the
// navy speaking partner card.
export function ScenarioRow({ title, meta, href, onNavigate }: ScenarioRowProps) {
  return (
    <AppLink className="v2-scenario-row" href={href} onNavigate={onNavigate}>
      <strong className="v2-scenario-row__title">{title}</strong>
      <span className="v2-scenario-row__meta">{meta}</span>
    </AppLink>
  );
}

export type SpeakingPartnerCardProps = {
  eyebrow: string;
  title: string;
  text: string;
  scenarios: readonly Omit<ScenarioRowProps, 'onNavigate' | 'key'>[];
  onNavigate?: NavigateHandler;
  key?: React.Key;
};

// The speaking partner on Practice (FRA-267): a navy card, what it does on
// the left, its scenarios on the right (stacked on phones).
export function SpeakingPartnerCard({ eyebrow, title, text, scenarios, onNavigate }: SpeakingPartnerCardProps) {
  const id = React.useId();
  return (
    <section className="v2-speaking-partner" aria-labelledby={id}>
      <div className="v2-speaking-partner__text">
        <p className="v2-speaking-partner__eyebrow">{eyebrow}</p>
        <h2 className="v2-speaking-partner__title" id={id}>{title}</h2>
        <p className="v2-speaking-partner__lede">{text}</p>
      </div>
      <ul className="v2-speaking-partner__list">
        {scenarios.map(scenario => <li key={scenario.href}><ScenarioRow {...scenario} onNavigate={onNavigate} /></li>)}
      </ul>
    </section>
  );
}
