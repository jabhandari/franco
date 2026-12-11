import React from 'react';

export type Crumb = { label: string; href?: string };

/** Visible trail; BreadcrumbList JSON-LD must list the same names. */
export function PublicBreadcrumb({ trail }: { trail: Crumb[] }) {
  return <nav className="public-breadcrumb" aria-label="Breadcrumb"><ol>
    {trail.map(crumb => <li key={crumb.label} aria-current={crumb.href ? undefined : 'page'}>{crumb.href ? <a href={crumb.href}>{crumb.label}</a> : crumb.label}</li>)}
  </ol></nav>;
}
