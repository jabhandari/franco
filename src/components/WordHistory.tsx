import React from 'react';
import { useApiResource } from '../hooks/useApi.js';
import type { WordHistoryResponse } from '../api/client.js';
import { browserTimeZone } from '../presenters/streak.presenter.js';
import { historyDayLabel, wordsHistoryPath } from '../presenters/daily-words.presenter.js';
import { Box, GlossList, Panel, SectionHeader } from './ui';

// FRA-155: review list under today's words — the sets from the last 7 days
// before today, one listenable word list per day (on library v2 in FRA-282).
// Read-only. Renders nothing for a learner with no past sets yet.
export function WordHistory({ token }: { token?: string | null }) {
  const { data } = useApiResource<WordHistoryResponse>(wordsHistoryPath(), token);
  const headingId = React.useId();
  if (!token || !data || !Array.isArray(data.days) || !data.days.length) return null;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: browserTimeZone() }).format(new Date());
  return (
    <Panel tone="plain" aria-labelledby={headingId}>
      <SectionHeader id={headingId} eyebrow="Review" title="Your last 7 days" />
      {data.days.map((day) => {
        const label = historyDayLabel(day.date, today);
        return (
          <Box key={day.date} direction="column" gap="xs">
            <SectionHeader level={3} size="sm" title={label} meta={day.level} />
            <GlossList items={day.words.map((word) => ({ id: word.id, term: word.word, gloss: word.gloss }))} listen aria-label={`Words from ${label}`} />
          </Box>
        );
      })}
    </Panel>
  );
}
