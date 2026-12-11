import React from 'react';

type InlineLinkProps = { href: string; children: React.ReactNode };

/** Underlined navigation with theme-aware text contrast. */
export function InlineLink({ href, children }: InlineLinkProps) {
  return <a className="inline-link" href={href}>{children}</a>;
}
