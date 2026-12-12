import React from 'react';
import { nextChoiceIndex } from '../../presenters/choice-input.presenter';

export type TabOption = {
  id: string;
  label: React.ReactNode;
  // A muted count after the label ("Stories 50").
  count?: number;
};

export type TabsProps = {
  options?: TabOption[];
  value?: string;
  onChange: (id: string) => void;
  ariaLabel?: string;
  // The selected tab's panel.
  children?: React.ReactNode;
  key?: React.Key;
};

// Underlined tabs (FRA-264, Library): a real tablist. One Tab stop, the
// arrow keys and Home/End select and focus a tab, and the panel below is
// labelled by the selected tab.
export function Tabs({ options = [], value, onChange, ariaLabel, children }: TabsProps) {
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
