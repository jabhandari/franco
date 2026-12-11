import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { ActionLink, type Action } from './ActionLink';

export type CalloutTone = 'info' | 'warm' | 'neutral';

export type CalloutProps = {
  tone?: CalloutTone;
  icon?: LucideIcon | null;
  title?: React.ReactNode;
  children?: React.ReactNode;
  action?: Action;
  key?: React.Key;
};

// v2 tinted message with an optional icon, title and action. Replaces the
// deleted Banner. Static content: use Feedback or a status message for
// anything that announces a change.
export function Callout({ tone = 'info', icon: Icon = null, title, children, action }: CalloutProps) {
  return (
    <div className={`v2-callout v2-callout--${tone}`}>
      {Icon ? <Icon className="v2-callout__icon" size={20} aria-hidden="true" /> : null}
      <div className="v2-callout__body">
        {title ? <p className="v2-callout__title">{title}</p> : null}
        {children ? <div className="v2-callout__text">{children}</div> : null}
      </div>
      {action ? <ActionLink action={action} /> : null}
    </div>
  );
}
