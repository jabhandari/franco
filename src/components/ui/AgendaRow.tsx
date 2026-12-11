import React from 'react';
import { ActionLink, type Action } from './ActionLink';

export type AgendaRowTone = 'plain' | 'coral';

export type AgendaRowProps = {
  // Small label above the value: "Mock", "Daily".
  kicker: string;
  // Big value in the date column: a section code, a streak count.
  value: React.ReactNode;
  title: React.ReactNode;
  note?: React.ReactNode;
  tone?: AgendaRowTone;
  action?: Action;
  key?: React.Key;
};

// A row of "Coming up this week" (FRA-254): a date-style column, a title
// and note, and an optional action. Also carries the Today streak.
export function AgendaRow({ kicker, value, title, note, tone = 'plain', action }: AgendaRowProps) {
  return (
    <div className={`v2-agenda-row v2-agenda-row--${tone}`}>
      <span className="v2-agenda-row__date">
        <span className="v2-agenda-row__kicker">{kicker}</span>
        <strong className="v2-agenda-row__value">{value}</strong>
      </span>
      <span className="v2-agenda-row__body">
        <strong className="v2-agenda-row__title">{title}</strong>
        {note ? <span className="v2-agenda-row__note">{note}</span> : null}
      </span>
      {action ? <ActionLink action={action} /> : null}
    </div>
  );
}
