import React from 'react';

export type WordOfDay = {
  // The French word, e.g. "la flânerie".
  word: string;
  // "noun · B2 · strolling with no destination".
  meta: string;
  // A French example sentence using the word.
  example?: string;
};

export type AuthLayoutProps = {
  // Where the brand links (the public home page).
  homeHref?: string;
  // The "Mot du jour" card in the aside. Omit to show the line alone.
  word?: WordOfDay | null;
  // The line under the card.
  line: string;
  // The form column: mode switch, heading, form.
  children: React.ReactNode;
};

// FRA-271: sign up, log in and the account-recovery screens. The brand and a
// 420 px form column on the left; a primary aside with the "Mot du jour" card
// and one line on the right. The aside is decorative, so it drops out of the
// accessibility tree and goes below the form on phones.
export function AuthLayout({ homeHref = '/', word, line, children }: AuthLayoutProps) {
  return (
    <div className="v2-auth">
      <main className="v2-auth__main">
        <a className="v2-auth__brand" href={homeHref}>
          <span className="v2-auth__mark" aria-hidden="true">fr</span>
          franco
        </a>
        <div className="v2-auth__body">
          <div className="v2-auth__column">{children}</div>
        </div>
      </main>
      <aside className="v2-auth__aside" aria-hidden="true">
        <div className="v2-auth__aside-inner">
          {word ? <WordOfDayCard {...word} /> : null}
          <p className="v2-auth__line">{line}</p>
        </div>
      </aside>
    </div>
  );
}

export type WordOfDayCardProps = WordOfDay;

// The "Mot du jour" card: a lime tag, the word, its meta line and a French
// example. Lives in AuthLayout's aside; it can sit on any primary surface.
export function WordOfDayCard({ word, meta, example }: WordOfDayCardProps) {
  return (
    <figure className="v2-word-of-day">
      <span className="v2-word-of-day__tag">Mot du jour</span>
      <span className="v2-word-of-day__word" lang="fr">{word}</span>
      <span className="v2-word-of-day__meta">{meta}</span>
      {example ? <blockquote className="v2-word-of-day__example" lang="fr">{example}</blockquote> : null}
    </figure>
  );
}
