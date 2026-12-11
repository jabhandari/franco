import React from 'react';
import type { GuideFact } from '../../types';

/** Fact strip (static): label over a short value, wrapping to as many columns as fit. */
export function KeyFacts({ facts }: { facts: GuideFact[] }) {
  return <dl className="public-key-facts">
    {facts.map(fact => <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}
  </dl>;
}
