import React from 'react';
import type { LegalDocument } from '../../content/legal';
import { guideDate } from '../../presenters/public-guide.presenter';
import { PublicBreadcrumb } from './PublicBreadcrumb';
import { PublicFooter } from './PublicFooter';
import { PublicHeader } from './PublicHeader';

const legalDisclaimer = 'Franco is an independent learning app, not affiliated with any exam body.';

/** Static legal page (/privacy, /terms): breadcrumb, h1, last-updated line, intro, then plain sections. */
export function LegalPage({ document }: { document: LegalDocument }) {
  return <div className="guide-page">
    <PublicHeader />
    <main id="public-content" className="guide-main guide-legal">
      <PublicBreadcrumb trail={[{ label: 'Home', href: '/' }, { label: document.heading }]} />
      <header className="guide-heading">
        <h1>{document.heading}</h1>
        <p className="guide-legal-updated">Last updated <time dateTime={document.updated}>{guideDate(document.updated)}</time></p>
        <p>{document.intro}</p>
      </header>
      {document.sections.map(section => <section key={section.heading} className="guide-section">
        <h2>{section.heading}</h2>
        {section.paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
        {section.items && <ul className="guide-legal-list">{section.items.map(item => <li key={item}>{item}</li>)}</ul>}
      </section>)}
    </main>
    <PublicFooter disclaimer={legalDisclaimer} columns={[{ heading: 'Franco', links: [{ href: '/', label: 'Home' }, { href: '/privacy', label: 'Privacy policy' }, { href: '/terms', label: 'Terms of service' }] }]} />
  </div>;
}
