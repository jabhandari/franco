import React from 'react';
import { Box } from './Box';
import { buildHeatmap, heatmapWeeks, HEATMAP_DAY_LABELS } from '../../presenters/streak.presenter.js';

// FRA-44 activity heatmap. Profile passes GET /api/me/streak days; Progress
// (FRA-266) passes the summary's range days with `from`.

export type StreakDay = {
  date: string;
  attempts: number;
};

export type StreakHeatmapProps = {
  days?: StreakDay[];
  today?: string;
  // First day of the range shown (YYYY-MM-DD); earlier days stay blank and
  // the grid has just enough week columns to reach it (else 53).
  from?: string;
  // lg: the Progress card (16 px cells, neutral empty days).
  size?: 'md' | 'lg';
  key?: React.Key;
};

// GitHub-style activity heatmap: week columns, Sunday..Saturday rows,
// intensity buckets from the streak presenter.
export function StreakHeatmap({ days, today, from, size = 'md' }: StreakHeatmapProps) {
  // FRA-81: buildHeatmap requires a real YYYY-MM-DD string (an invalid date
  // throws, same as before); the optional prop stays for API-shape honesty.
  const columnCount = from && today ? heatmapWeeks(from, today) : 53;
  const { columns, months } = buildHeatmap(days || [], today ?? '', columnCount, from ?? null);
  const shown = columns.flat().filter(cell => !cell.isFuture && !cell.isBefore);
  const activeDays = shown.filter(cell => cell.count > 0).length;
  const attempts = shown.reduce((sum, cell) => sum + cell.count, 0);
  const period = from ? `${shown.length} day${shown.length === 1 ? '' : 's'}` : `${columnCount} weeks`;
  const monthByColumn = new Map(months.filter((month, index) => !months[index + 1] || months[index + 1].column - month.column >= 3).map(month => [month.column, month.label]));
  return (
    <Box className={size === 'lg' ? 'heat-wrap heat-wrap--lg' : 'heat-wrap'} role="img" aria-label={`Active on ${activeDays} of the last ${period}, ${attempts} answer${attempts === 1 ? '' : 's'}.`}>
      <Box className="heat-months" aria-hidden="true">
        {columns.map((_, column) => (
          <Box as="span" key={column}>{monthByColumn.get(column) || ''}</Box>
        ))}
      </Box>
      <Box className="heat-body">
        <Box className="heat-days" aria-hidden="true">
          {HEATMAP_DAY_LABELS.map((label, row) => (
            <Box as="span" key={row}>{label}</Box>
          ))}
        </Box>
        <Box className="heat-grid">
          {columns.flatMap((column) =>
            column.map((cell) => {
              const blank = cell.isFuture || cell.isBefore;
              return (
                <Box
                  as="span"
                  key={cell.date}
                  className={`heat-cell l${cell.level}${cell.isToday ? ' today' : ''}${blank ? ' future' : ''}`}
                  title={blank ? undefined : `${cell.count} attempt${cell.count === 1 ? '' : 's'} · ${cell.date}`}
                />
              );
            })
          )}
        </Box>
      </Box>
      <Box className="heat-legend" aria-hidden="true">
        <Box as="span">Less</Box>
        {[0, 1, 2, 3, 4].map((level) => (
          <Box as="span" key={level} className={`heat-cell l${level}`} />
        ))}
        <Box as="span">More</Box>
      </Box>
    </Box>
  );
}
