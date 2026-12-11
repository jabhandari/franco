import React from 'react';
import { ActionLink, type LinkAction } from './ActionLink';
import { GlossList, type GlossItem } from './GlossList';

export type NotebookPreviewProps = {
  // The latest saved words, newest first; the card shows the first three.
  items: GlossItem[];
  // Opens the whole notebook ("Open notebook (23) →").
  action: LinkAction;
  key?: React.Key;
};

const SHOWN = 3;

// The learner's notebook in the Library's side column (FRA-264): the latest
// saved words and a link to the rest. Empty, it says how to fill it.
export function NotebookPreview({ items, action }: NotebookPreviewProps) {
  const headingId = React.useId();
  return (
    <section className="v2-notebook-preview" aria-labelledby={headingId}>
      <h2 id={headingId} className="v2-notebook-preview__title">My notebook</h2>
      <p className="v2-notebook-preview__text">
        {items.length
          ? 'Words you saved with the translator, on every device.'
          : 'Nothing saved yet. Turn on "Add to notebook" in the language tools, then select any French to save it here.'}
      </p>
      {items.length ? <GlossList items={items.slice(0, SHOWN)} /> : null}
      <ActionLink action={action} />
    </section>
  );
}
