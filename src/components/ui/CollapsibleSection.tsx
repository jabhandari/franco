import React from 'react';
import { ChevronDown } from 'lucide-react';

export type CollapsibleSectionProps = {
  title?: React.ReactNode;
  badge?: React.ReactNode;
  defaultOpen?: boolean;
  // v2 (FRA-273): a bordered disclosure, its body spaced below the summary.
  variant?: 'legacy' | 'v2';
  children?: React.ReactNode;
  key?: React.Key;
};

// Expandable section: details.content-module + summary with title + badge.
export function CollapsibleSection({ title, badge, defaultOpen = false, variant = 'legacy', children }: CollapsibleSectionProps) {
  if (variant === 'v2') {
    return (
      <details className="v2-disclosure" open={defaultOpen || undefined}>
        <summary className="v2-disclosure__summary">
          <span className="v2-disclosure__title">{title}</span>
          {badge != null ? <span className="v2-disclosure__badge">{badge}</span> : null}
          <ChevronDown className="v2-disclosure__chevron" size={18} aria-hidden="true" />
        </summary>
        <div className="v2-disclosure__body">{children}</div>
      </details>
    );
  }
  return (
    <details className="content-module" open={defaultOpen || undefined}>
      <summary>
        <span>{title}</span>
        {badge != null ? <small>{badge}</small> : null}
      </summary>
      {children}
    </details>
  );
}
