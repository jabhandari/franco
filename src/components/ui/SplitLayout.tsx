import React from 'react';

export type SplitLayoutProps = {
  main: React.ReactNode;
  aside: React.ReactNode;
  // Names the side column for screen readers ("Next steps").
  asideLabel: string;
  // Optional top of the side column (My path's Up next). On narrow
  // containers it comes first, above main; the rest of the aside follows main.
  lead?: React.ReactNode;
};

// A wide main column and a narrow side column (FRA-252, My path). Below
// about 820 px of width the columns stack: lead, main, then aside.
export function SplitLayout({ main, aside, asideLabel, lead }: SplitLayoutProps) {
  return (
    <div className="v2-split">
      <div className={lead ? 'v2-split__grid v2-split__grid--lead' : 'v2-split__grid'}>
        {lead ? <div className="v2-split__lead">{lead}</div> : null}
        <div className="v2-split__main">{main}</div>
        <aside className="v2-split__aside" aria-label={asideLabel}>{aside}</aside>
      </div>
    </div>
  );
}
