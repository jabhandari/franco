import React from 'react';
import type { GuideFact } from '../../types';
import { KeyFacts } from './KeyFacts';

/** Answer-first block (static, AEO): the page's direct answer, then its key facts. */
export function ShortAnswer({ children, facts = [] }: { children: React.ReactNode; facts?: GuideFact[] }) {
  return <section className="public-short-answer" id="short-answer" aria-labelledby="short-answer-title">
    <h2 id="short-answer-title">The short answer</h2>
    {children}
    {facts.length > 0 && <KeyFacts facts={facts} />}
  </section>;
}
