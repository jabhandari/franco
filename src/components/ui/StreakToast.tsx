import React from 'react';
import { X } from 'lucide-react';
import { FlamePop } from './FlamePop';

export type StreakToastProps = {
  title: string;
  note?: string | null;
  onClose: () => void;
};

// FRA-292: the small, non-blocking note when an answer lights the day
// ("Day 4 — streak lit"). Sits bottom-centre, clear of the language-tools button, never takes
// focus, and is announced politely. The host decides when it goes away.
export function StreakToast({ title, note, onClose }: StreakToastProps) {
  return (
    <div className="streak-toast" role="status" aria-live="polite">
      <FlamePop size="lg" />
      <div className="streak-toast__copy">
        <strong>{title}</strong>
        {note ? <span>{note}</span> : null}
      </div>
      <button type="button" className="streak-toast__close" aria-label="Dismiss" onClick={onClose}>
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
