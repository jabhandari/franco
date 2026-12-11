import React from 'react';

export type SourceCreditProps = {
  // "Adapted from …", the author and the licence, in that order.
  parts: string[];
  // Link to the original, opened in a new tab.
  href?: string | null;
  key?: React.Key;
};

// A credit line for adapted content (FRA-282, the lesson player's
// attribution): the parts joined with middots, then a Source link.
export function SourceCredit({ parts, href = null }: SourceCreditProps) {
  return (
    <small className="v2-source-credit">
      {parts.filter(Boolean).join(' · ')}
      {href ? <> <a href={href} target="_blank" rel="noreferrer">Source</a></> : null}
    </small>
  );
}
