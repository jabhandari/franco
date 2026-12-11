import React from 'react';

export type FooterColumn = { heading: string; links: { href: string; label: string }[] };

/** Static footer for public pages: brand line, optional link columns (the landing's guide links) and the page family's disclaimer. */
export function PublicFooter({ disclaimer, columns = [] }: { disclaimer: string; columns?: FooterColumn[] }) {
  return <footer className="public-footer"><div className="public-footer-inner">
    <p><strong>franco</strong> · Free French lessons and exam practice</p>
    {columns.length > 0 && <div className="public-footer-columns">
      {columns.map(column => <nav key={column.heading} className="public-footer-column" aria-label={column.heading}>
        <strong>{column.heading}</strong>
        <ul>{column.links.map(link => <li key={link.href}><a href={link.href}>{link.label}</a></li>)}</ul>
      </nav>)}
    </div>}
    <p>{disclaimer}</p>
  </div></footer>;
}
