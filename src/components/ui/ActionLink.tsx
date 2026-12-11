import React from 'react';
import { AppLink, type NavigateHandler } from './AppLink';

// An action rendered as a link when it has an href, otherwise as a button.
// Shared by SectionHeader, Callout and the Today cards; not exported from
// the barrel. The link styling is owned here (FRA-16: no className prop on
// a semantic component) — every caller renders the same v2-link treatment.
// With onNavigate, a plain click on an href stays in the app.
export type Action = {
  label: React.ReactNode;
  href?: string;
  onClick?: React.MouseEventHandler<HTMLElement>;
  onNavigate?: NavigateHandler;
};

// A link-only action, for buttons that must navigate (Continue lesson, Record).
export type LinkAction = { label: React.ReactNode; href: string; onNavigate?: NavigateHandler };

export function ActionLink({ action }: { action: Action }) {
  if (action.href) return <AppLink className="v2-link" href={action.href} onClick={action.onClick} onNavigate={action.onNavigate}>{action.label}</AppLink>;
  return <button type="button" className="v2-link" onClick={action.onClick}>{action.label}</button>;
}
