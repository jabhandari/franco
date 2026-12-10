import React from 'react';
import { Check, Flame, Snowflake } from 'lucide-react';
import { Button } from './Button';

export type StreakCelebrationDay = { date: string; label: string; active: boolean; today: boolean; future: boolean };

export type StreakCelebrationProps = {
  title: string;
  french: string;
  streakLabel: string;
  week: StreakCelebrationDay[];
  /** Freeze bank line ("1 streak freeze banked"). */
  freezeLine: string;
  /** Milestone or freeze-used note, when there is one. */
  note?: string | null;
  /** Bigger confetti for milestones. */
  confetti: number;
  onClose: () => void;
};

// FRA-292 (from FRA-237): the Week Builder pop-up on the first whole finish
// of the day. The finish is the headline, the streak the supporting line;
// the Mon–Sun chain ticks off and today ignites; confetti behind it all
// (none under reduced motion). Modal: focus moves in, Tab stays inside,
// Escape or a backdrop click closes, focus returns to the opener.
export function StreakCelebration({ title, french, streakLabel, week, freezeLine, note, confetti, onClose }: StreakCelebrationProps) {
  const sheetRef = React.useRef<HTMLDivElement>(null);
  const pieces = Array.from({ length: confetti }, (_, index) => ({
    left: (index * 37 + 11) % 100,
    delay: (index % 8) * 0.35,
    duration: 2.6 + (index % 5) * 0.5,
    size: 6 + (index % 3) * 3,
  }));

  React.useEffect(() => {
    const sheet = sheetRef.current;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    sheet?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') { onClose(); return; }
      if (event.key !== 'Tab' || !sheet) return;
      const focusable: HTMLElement[] = Array.from(sheet.querySelectorAll<HTMLElement>('button:not(:disabled),[href],[tabindex]:not([tabindex="-1"])'));
      if (focusable.length === 0) { event.preventDefault(); return; }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === sheet)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || document.activeElement === sheet)) { event.preventDefault(); first.focus(); }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (previous?.isConnected) previous.focus();
    };
  }, [onClose]);

  return (
    <div className="streak-celebration" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="streak-celebration__sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={sheetRef}>
        <div className="streak-celebration__confetti" aria-hidden="true">
          {pieces.map((piece, index) => (
            <span
              key={index}
              className="streak-celebration__piece"
              style={{
                left: `${piece.left}%`,
                width: `${piece.size}px`,
                height: `${piece.size * 0.6}px`,
                animationDelay: `${piece.delay}s`,
                animationDuration: `${piece.duration}s`,
              }}
            />
          ))}
        </div>
        <span className="streak-celebration__flame" aria-hidden="true"><Flame size={56} /></span>
        <h2 className="streak-celebration__title">{title}</h2>
        <p className="streak-celebration__french" lang="fr">{french}</p>
        <p className="streak-celebration__streak">{streakLabel}</p>
        <ol className="streak-celebration__week" aria-label="This week">
          {week.map((day) => (
            <li
              key={day.date}
              className={`streak-celebration__day${day.active ? ' is-active' : ''}${day.today ? ' is-today' : ''}${day.future ? ' is-future' : ''}`}
              aria-label={`${day.label}${day.today ? ' (today)' : ''}${day.active ? ', studied' : ''}`}
            >
              <span className="streak-celebration__dot" aria-hidden="true">
                {day.today ? <Flame size={20} /> : day.active ? <Check size={16} /> : null}
              </span>
              <span className="streak-celebration__label" aria-hidden="true">{day.label}</span>
            </li>
          ))}
        </ol>
        {note ? <p className="streak-celebration__note">{note}</p> : null}
        <p className="streak-celebration__freeze"><Snowflake size={14} aria-hidden="true" />{freezeLine}</p>
        <Button variant="solid" onClick={onClose}>Continue</Button>
      </div>
    </div>
  );
}
