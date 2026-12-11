import React from 'react';

export type PageProps = {
  // Caps the column and centres it: narrow (720 px) for a single card,
  // wide (1000 px) for a two-column screen. Omitted: the full page width.
  width?: 'narrow' | 'wide';
  children?: React.ReactNode;
  key?: React.Key;
};

// Page-level container. Replaces <section className="page-stack">.
export function Page({ width, children }: PageProps) {
  return <section className={width ? `page-stack page-stack--${width}` : 'page-stack'}>{children}</section>;
}
