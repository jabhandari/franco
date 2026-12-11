import React from 'react';
import { AppLink, type NavigateHandler } from './AppLink';

export type MockHistoryRow = {
  id: string;
  date: string;
  section: string;
  score: string;
  // "NCLC 7" or "—". Shown only when the table has an estimate column.
  estimate?: string;
  href: string;
};

export type MockHistoryTableProps = {
  // Names the table for screen readers ("Your mock history").
  caption: string;
  rows: MockHistoryRow[];
  // TCF and TEF Canada show "Est. NCLC"; DELF/DALF report CEFR, so no column.
  showEstimate?: boolean;
  // Shown in place of the table when there are no rows.
  emptyText: string;
  onNavigate?: NavigateHandler;
  key?: React.Key;
};

// Past mock sections on the Exam hub (FRA-277): date, section, score, the
// estimated NCLC and a review link. Scrolls sideways on narrow screens
// instead of squeezing columns.
export function MockHistoryTable({ caption, rows, showEstimate = false, emptyText, onNavigate }: MockHistoryTableProps) {
  if (!rows.length) return <p className="v2-mock-history__empty">{emptyText}</p>;
  return (
    <div className="v2-mock-history" role="region" aria-label={caption} tabIndex={0}>
      <table className="v2-mock-history__table">
        <caption className="v2-visually-hidden">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Section</th>
            <th scope="col">Score</th>
            {showEstimate ? <th scope="col">Est. NCLC</th> : null}
            <th scope="col"><span className="v2-visually-hidden">Review</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr key={row.id}>
              <td className="v2-mock-history__date">{row.date}</td>
              <th scope="row" className="v2-mock-history__section">{row.section}</th>
              <td>{row.score}</td>
              {showEstimate ? <td className="v2-mock-history__estimate">{row.estimate ?? '—'}</td> : null}
              <td className="v2-mock-history__review">
                <AppLink className="v2-link" href={row.href} onNavigate={onNavigate} aria-label={`Review answers: ${row.section}, ${row.date}`}>Review answers</AppLink>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
