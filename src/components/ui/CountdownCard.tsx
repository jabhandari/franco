import React from 'react';
import { ActionLink, type Action } from './ActionLink';

export type CountdownCardProps = {
  // Days to the exam; null when no date is set (or it has passed).
  days: number | null;
  exam: string;
  target?: React.ReactNode;
  note?: React.ReactNode;
  action?: Action;
  key?: React.Key;
};

// Navy exam countdown: days in a coral ring, exam name, target and a note
// (FRA-254, Today exam).
export function CountdownCard({ days, exam, target, note, action }: CountdownCardProps) {
  return (
    <section className="v2-countdown" aria-label={`${exam} countdown`}>
      <span className="v2-countdown__ring">
        <strong className="v2-countdown__days">{days ?? '–'}</strong>
        <span className="v2-countdown__unit">{days === null ? 'no date' : days === 1 ? 'day' : 'days'}</span>
      </span>
      <span className="v2-countdown__text">
        <span className="v2-countdown__exam">{exam}</span>
        {target ? <strong className="v2-countdown__target">{target}</strong> : null}
        {note ? <span className="v2-countdown__note">{note}</span> : null}
        {action ? <ActionLink action={action} /> : null}
      </span>
    </section>
  );
}
