import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { nextChoiceIndex } from '../../presenters/choice-input.presenter';

export type TabsVariant = 'section' | 'library' | 'roadmap' | 'learnSkill' | 'v2';

export type TabOption = {
  id: string;
  label: React.ReactNode;
  icon?: LucideIcon | null;
  // v2: a muted count after the label ("Stories 50").
  count?: number;
};

export type TabsProps = {
  variant?: TabsVariant;
  options?: TabOption[];
  value?: string;
  onChange: (id: string) => void;
  compact?: boolean;
  strongLabels?: boolean;
  ariaLabel?: string;
  // v2: the selected tab's panel.
  children?: React.ReactNode;
  key?: React.Key;
};

// v2 underlined tabs (FRA-264, Library): a real tablist. One Tab stop, the
// arrow keys and Home/End select and focus a tab, and the panel below is
// labelled by the selected tab.
function V2Tabs({ options, value, onChange, ariaLabel, children }: { options: TabOption[]; value?: string; onChange: (id: string) => void; ariaLabel?: string; children?: React.ReactNode }) {
  const base = React.useId();
  const tabId = (id: string) => `${base}tab-${id}`;
  const panelId = `${base}panel`;
  const selected = options.findIndex(option => option.id === value);
  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const next = nextChoiceIndex(event.key, selected, options.length);
    if (next === null) return;
    event.preventDefault();
    onChange(options[next].id);
    const tab = event.currentTarget.querySelectorAll('[role="tab"]')[next];
    if (tab instanceof HTMLElement) tab.focus();
  }
  return (
    <div className="v2-tabs">
      <div className="v2-tabs__list" role="tablist" aria-label={ariaLabel} onKeyDown={onKeyDown}>
        {options.map(({ id, label, count }, index) => (
          <button
            key={id}
            id={tabId(id)}
            type="button"
            role="tab"
            className="v2-tabs__tab"
            aria-selected={value === id}
            aria-controls={panelId}
            tabIndex={index === (selected === -1 ? 0 : selected) ? 0 : -1}
            onClick={() => onChange(id)}
          >
            {label}
            {count === undefined ? null : <span className="v2-tabs__count">{count}</span>}
          </button>
        ))}
      </div>
      <div className="v2-tabs__panel" id={panelId} role="tabpanel" aria-labelledby={value ? tabId(value) : undefined}>
        {children}
      </div>
    </div>
  );
}

// Unified tab rows. variant picks the existing CSS pattern:
//   section -> .section-tabs (+ .compact), active class 'selected', <strong> labels
//   library -> .tab-row > button.section-tab, active class 'active', optional icons
//   roadmap -> .roadmap-levels, active class 'selected', plain labels
//   v2      -> .v2-tabs, a tablist with its tabpanel (children)
export function Tabs({
  variant = 'section',
  options = [],
  value,
  onChange,
  compact = false,
  strongLabels = true,
  ariaLabel,
  children,
}: TabsProps) {
  if (variant === 'v2') return <V2Tabs options={options} value={value} onChange={onChange} ariaLabel={ariaLabel}>{children}</V2Tabs>;
  if (variant === 'learnSkill') {
    // Group-of-buttons semantics (not the ARIA tab pattern): the options below
    // filter the skill list and there is no associated tabpanel, so declaring
    // tablist/tab roles would promise keyboard and panel behavior this control
    // does not implement. aria-pressed carries the selected state instead.
    return (
      <div className="learn-skill-tabs" role="group" aria-label={ariaLabel}>
        {options.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" aria-pressed={value === id} className={value === id ? 'selected' : ''} onClick={() => onChange(id)}>
            {Icon ? <Icon size={22} strokeWidth={1.8} aria-hidden="true" /> : null}
            <span>{label}</span>
          </button>
        ))}
      </div>
    );
  }
  if (variant === 'library') {
    return (
      <div className="tab-row" role="group" aria-label={ariaLabel}>
        {options.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={`section-tab${value === id ? ' active' : ''}`}
            onClick={() => onChange(id)}
          >
            {Icon ? <Icon size={14} aria-hidden="true" /> : null} {label}
          </button>
        ))}
      </div>
    );
  }
  if (variant === 'roadmap') {
    return (
      <div className="roadmap-levels" role="group" aria-label={ariaLabel}>
        {options.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            className={value === id ? 'selected' : ''}
            onClick={() => onChange(id)}
          >
            {label}
          </button>
        ))}
      </div>
    );
  }
  return (
    <div
      className={`section-tabs${compact ? ' compact' : ''}`}
      role="group"
      aria-label={ariaLabel}
    >
      {options.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          className={value === id ? 'selected' : ''}
          onClick={() => onChange(id)}
        >
          {strongLabels ? <strong>{label}</strong> : label}
        </button>
      ))}
    </div>
  );
}
