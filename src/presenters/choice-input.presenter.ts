// Pure logic for the v2 choice and input controls (FRA-244).

// Keyboard movement inside a choice group (ChoiceCardGroup, ChipGroup).
// Arrows move by one and wrap; Home and End jump to the ends. Returns null
// for keys the group doesn't handle, so the browser keeps its default.
export function nextChoiceIndex(key: string, current: number, count: number): number | null {
  if (count <= 0) return null;
  const from = current < 0 ? 0 : current;
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return current < 0 ? 0 : (from + 1) % count;
    case 'ArrowLeft':
    case 'ArrowUp':
      return current < 0 ? count - 1 : (from - 1 + count) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}

export type CaretEdit = { value: string; caret: number };

// Insert text at the caret, replacing any selected range (AccentKeys).
// Out-of-range or reversed selections are clamped and ordered, so a stale
// selection never drops characters.
export function insertAtCaret(value: string, selectionStart: number | null, selectionEnd: number | null, text: string): CaretEdit {
  const clamp = (n: number) => Math.max(0, Math.min(value.length, n));
  const a = clamp(selectionStart ?? value.length);
  const b = clamp(selectionEnd ?? a);
  const [start, end] = a <= b ? [a, b] : [b, a];
  return { value: value.slice(0, start) + text + value.slice(end), caret: start + text.length };
}

// Toggle one value in a multi-select list, keeping option order stable.
export function toggleChoice<V extends string>(selected: readonly V[], value: V, order: readonly V[]): V[] {
  const next = selected.includes(value) ? selected.filter(item => item !== value) : [...selected, value];
  return order.filter(item => next.includes(item));
}
