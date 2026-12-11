import React from 'react';
import type { PublicGuide } from '../../types';
import { guideDate } from '../../presenters/public-guide.presenter';
import { guideDisclaimer } from './GuidePage';
import { PublicBreadcrumb } from './PublicBreadcrumb';
import { PublicFooter } from './PublicFooter';
import { PublicHeader } from './PublicHeader';
import { ShortAnswer } from './ShortAnswer';

/** Static hub for /guides: gives crawlers one page that links every guide. Guide template v2 (FRA-279). */
export function GuidesIndexPage({ guides }: { guides: PublicGuide[] }) {
  return <div className="guide-page">
    <PublicHeader current="guides" />
    <main id="public-content" className="guide-main">
      <PublicBreadcrumb trail={[{ label: 'Home', href: '/' }, { label: 'French exam guides' }]} />
      <header className="guide-heading">
        <h1>French exam guides: TEF, TCF, DELF and DALF</h1>
      </header>
      <ShortAnswer><p>Choose the exam that the receiving authority accepts. For Express Entry, TEF Canada and TCF Canada are both accepted. DELF (A1–B2) and DALF (C1–C2) are lifelong diplomas, not interchangeable with an immigration test. Each guide below compares formats, scores and validity, and links the official source beside every claim.</p></ShortAnswer>
      <ul className="guide-index">
        {guides.map(guide => <li key={guide.path}>
          <h2><a href={guide.path}>{guide.heading}</a></h2>
          <p>{guide.description}</p>
          <span className="guide-index-date">Checked <time dateTime={guide.reviewed}>{guideDate(guide.reviewed)}</time></span>
        </li>)}
      </ul>
    </main>
    <PublicFooter disclaimer={guideDisclaimer} />
  </div>;
}
