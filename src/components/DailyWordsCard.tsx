import React from 'react';
import type { TodayWords } from '../types';

// What the card needs: Today's payload has it, and so has the Library's
// words of the day with a link to its Words tab.
type WordsCardData = Pick<TodayWords, 'answered_count' | 'total_questions' | 'completed' | 'link'> & {
  words: { id: string; word: string; gloss: string }[];
};
import { wordsCardAction } from '../presenters/daily-words.presenter.js';
import { Button, GlossList, Panel, SectionHeader } from './ui';

// Words of the day on Today (FRA-155, restyled for FRA-254) and beside the
// Library's stories (FRA-264): the five words with their glosses and a link
// to the quiz on the Library's Words tab. Renders nothing when the bank is
// empty.
export function DailyWordsCard({ words, meta, onNavigate }: { words: WordsCardData | null; meta: string; onNavigate: (href: string) => void }) {
  const headingId = React.useId();
  if (!words?.words.length) return null;
  return (
    <Panel tone="plain" aria-labelledby={headingId}>
      <SectionHeader id={headingId} title="Words of the day" meta={meta} />
      <GlossList items={words.words.map(word => ({ id: word.id, term: word.word, gloss: word.gloss }))} />
      <Button variant="link" href={words.link} onNavigate={onNavigate}>{wordsCardAction(words)}</Button>
    </Panel>
  );
}
