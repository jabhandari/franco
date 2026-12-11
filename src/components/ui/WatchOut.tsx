import React from 'react';
import { AlertTriangle, ArrowRight, Check, X } from 'lucide-react';

export type WatchOutProps = {
  // A common mistake (FRA-249): the wrong French, the right French, why.
  wrong?: string | null;
  right?: string | null;
  why: string;
  title?: string;
  key?: React.Key;
};

// One common mistake, wrong → right + why (FRA-255, lesson Master it; the
// grammar pages reuse it in M4). Without a pair it shows the advice alone.
// A wrong answer alone (FRA-51, the mistake review) is the learner's own,
// struck, before they try again: the right one stays hidden.
export function WatchOut({ wrong = null, right = null, why, title = 'Watch out' }: WatchOutProps) {
  const titleId = React.useId();
  return (
    <section className="v2-watch-out" aria-labelledby={titleId}>
      <span className="v2-watch-out__icon" aria-hidden="true"><AlertTriangle size={18} /></span>
      <div className="v2-watch-out__body">
        <h2 id={titleId} className="v2-watch-out__title">{title}</h2>
        {wrong ? (
          <p className="v2-watch-out__pair">
            <span className="v2-watch-out__wrong"><X size={16} aria-hidden="true" /><span className="v2-visually-hidden">{right ? 'Not: ' : 'You answered: '}</span><s lang="fr">{wrong}</s></span>
            {right ? (
              <>
                <ArrowRight className="v2-watch-out__arrow" size={16} aria-hidden="true" />
                <span className="v2-watch-out__right"><Check size={16} aria-hidden="true" /><span className="v2-visually-hidden">Say: </span><span lang="fr">{right}</span></span>
              </>
            ) : null}
          </p>
        ) : null}
        <p className="v2-watch-out__why">{why}</p>
      </div>
    </section>
  );
}
