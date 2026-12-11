import React from 'react';

// The signed-in app frame (FRA-282): AppNav, the language tools and the
// page column. Its grid, phone padding and the lesson player's focus mode
// live in styles.css under .app-shell; LanguageTools finds the page
// behind it by this class.
export function AppShell({ children }: { children?: React.ReactNode }) {
  return <div className="app-shell">{children}</div>;
}

// The page column inside AppShell: the one <main>, capped at the broad
// layout width (1440 px).
export function AppMain({ children }: { children?: React.ReactNode }) {
  return <main className="main-content">{children}</main>;
}
