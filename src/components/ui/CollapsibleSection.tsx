import React from 'react';
import { ChevronDown } from 'lucide-react';

export type CollapsibleSectionProps = {
  title?: React.ReactNode;
  badge?: React.ReactNode;
  defaultOpen?: boolean;
  children?: React.ReactNode;
  key?: React.Key;
  /** Deprecated no-op (FRA-320): every section is v2. Kept only until #236 lands. */
  variant?: 'v2';
};

// Expandable section (FRA-273): a bordered disclosure with a title, an
// optional badge and a chevron; its body is spaced below the summary.
// FRA-320: `variant="v2"` is accepted and ignored, as Button keeps its old
// names, so open branches that still pass it keep compiling. New code omits it.
export function CollapsibleSection({ title, badge, defaultOpen = false, children }: CollapsibleSectionProps) {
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
