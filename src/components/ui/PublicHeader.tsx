import React from 'react';
import { grammarSnapshot } from '../../content/public-grammar';
import { publishedGrammarTopics } from '../../presenters/grammar-page.presenter';

// Grammar links to /grammar once reviewed topics are published (FRA-280); until then, to the landing's path section.
const grammarHref = publishedGrammarTopics(grammarSnapshot).length ? '/grammar' : '/#path';

/** Static header for public pages (FRA-279): no client script. The nav lists only pages that exist. */
export function PublicHeader({ current }: { current?: 'guides' | 'grammar' }) {
  return <header className="public-header">
    <a className="public-skip" href="#public-content">Skip to content</a>
    <div className="public-header-inner">
      <a className="public-brand" href="/" aria-label="franco home"><span aria-hidden="true">fr</span>franco</a>
      <nav className="public-nav" aria-label="Main">
        <a href="/guides" aria-current={current === 'guides' ? 'page' : undefined}>Exam guides</a>
        <a href={grammarHref} aria-current={current === 'grammar' ? 'page' : undefined}>Grammar</a>
        <a href="/#stories">Stories</a>
      </nav>
      <div className="public-actions">
        <a className="public-login" href="/app/login">Log in</a>
        <a className="public-start" href="/app/signup">Start free</a>
      </div>
    </div>
  </header>;
}
