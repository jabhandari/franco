import React from 'react';
import { insertAtCaret } from '../../presenters/choice-input.presenter';

export const ACCENT_KEYS: readonly string[] = ['é', 'è', 'ê', 'à', 'ç', 'ô', 'û', 'î', 'ï', 'ë', 'œ', '«', '»'];

type AccentTarget = HTMLInputElement | HTMLTextAreaElement;

export type AccentKeysProps = {
  // The input the keys type into (TextInput's ref, or a textarea's).
  target: React.RefObject<AccentTarget | null>;
  keys?: readonly string[];
  disabled?: boolean;
  key?: React.Key;
};

// Writes through the element's native value setter, then fires `input`, so a
// controlled React input sees an ordinary change event.
function writeValue(element: AccentTarget, value: string) {
  const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(element, value);
  element.dispatchEvent(new Event('input', { bubbles: true }));
}

// Row of insert keys for French characters. Inserts at the caret of the
// bound input (replacing a selection) and keeps focus and caret there:
// pointer presses never take focus, and keyboard presses hand it back.
export function AccentKeys({ target, keys = ACCENT_KEYS, disabled = false }: AccentKeysProps) {
  const insert = (text: string) => {
    const element = target.current;
    if (!element || element.disabled || element.readOnly) return;
    const hasCaret = element.selectionStart !== null;
    const edit = insertAtCaret(element.value, element.selectionStart, element.selectionEnd, text);
    writeValue(element, edit.value);
    element.focus();
    if (hasCaret) element.setSelectionRange(edit.caret, edit.caret);
  };
  return (
    <div className="v2-accent-keys" role="group" aria-label="Insert a French character">
      {keys.map(key => (
        <button
          key={key}
          type="button"
          className="v2-accent-key"
          aria-label={`Insert ${key}`}
          disabled={disabled}
          onMouseDown={event => event.preventDefault()}
          onClick={() => insert(key)}
        >
          {key}
        </button>
      ))}
    </div>
  );
}
