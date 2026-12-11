import type React from 'react';
import { nextChoiceIndex } from '../../presenters/choice-input.presenter';

// Shared keyboard handling for the button-based choice groups (ChoiceCardGroup,
// ChipGroup): one Tab stop per group, arrows move between enabled options.
// Returns the index focused, or null when the key isn't ours (so Space and
// Enter keep their native button behaviour). Internal: not in the barrel.
export function moveChoiceFocus(event: React.KeyboardEvent<HTMLElement>): number | null {
  const buttons: HTMLButtonElement[] = [];
  event.currentTarget.querySelectorAll('button[data-choice]:not(:disabled)').forEach(node => {
    if (node instanceof HTMLButtonElement) buttons.push(node);
  });
  const current = buttons.findIndex(button => button === document.activeElement);
  const next = nextChoiceIndex(event.key, current, buttons.length);
  if (next === null) return null;
  event.preventDefault();
  buttons[next].focus();
  return Number(buttons[next].dataset.choice);
}

// The option that owns the group's single Tab stop: the first selected one,
// else the first option.
export function tabStopIndex(selected: readonly boolean[]): number {
  const first = selected.indexOf(true);
  return first === -1 ? 0 : first;
}
