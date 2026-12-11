import React from 'react';

// Typography. variant maps to the app's existing text classes.
export type TextVariant =
  | 'body' | 'muted' | 'eyebrow' | 'lede' | 'note'
  // Speaking and listening exercises (FRA-272): a task aside, a quoted
  // learner phrase in feedback, the phrase to read aloud, a token-tray
  // label, and the listening drill's title, hint and comparison label.
  | 'taskNote' | 'quote' | 'phrase' | 'trayLabel' | 'drillTitle' | 'drillHint' | 'comparisonLabel';

// Aria attribute values are caller-provided primitives by definition.
type AriaValue = string | number | boolean | undefined;

const VARIANT_CLASS: Record<TextVariant, string> = {
  body: '',
  muted: 'muted',
  eyebrow: 'eyebrow',
  lede: 'lede',
  note: 'form-note',
  taskNote: 'speaking-task-note',
  quote: 'speaking-feedback-note',
  phrase: 'read-aloud-phrase',
  trayLabel: 'practice-tray-label',
  drillTitle: 'pronunciation-title',
  drillHint: 'pronunciation-hint',
  comparisonLabel: 'answer-comparison-label',
};

export type TextProps = {
  variant?: TextVariant;
  size?: string;
  nowrap?: boolean;
  as?: React.ElementType;
  className?: string;
  role?: string;
  children?: React.ReactNode;
  key?: React.Key;
  // Extra props pass through to the tag (this component spreads ...rest),
  // but only aria-* attributes are part of the contract.
  [ariaProp: `aria-${string}`]: AriaValue;
};

export function Text({ variant = 'body', size, nowrap = false, as: Tag = 'p', className, children, ...rest }: TextProps) {
  const classes = [VARIANT_CLASS[variant] || '', size === 'sm' ? 'small' : '', nowrap ? 'nowrap' : '', className || '']
    .filter(Boolean)
    .join(' ');
  return <Tag className={classes || undefined} {...rest}>{children}</Tag>;
}

export type PageHeaderProps = {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  lede?: React.ReactNode;
  // v2 (FRA-254): a header element with the v2 type and an optional aside
  // (a countdown, status pills) that wraps below the text on narrow screens.
  variant?: 'legacy' | 'v2';
  aside?: React.ReactNode;
  // v2 (FRA-268): the person's name; shows their initial in a round badge
  // before the text (Profile).
  avatar?: string;
  // v2 (FRA-271): the title's language when it is French ("Bon retour !").
  titleLang?: string;
  key?: React.Key;
};

// Standard page header: kicker + title + intro paragraph.
export function PageHeader({ eyebrow, title, lede, variant = 'legacy', aside, avatar, titleLang }: PageHeaderProps) {
  if (variant === 'v2') {
    const initial = avatar === undefined ? null : (Array.from(avatar.trim())[0] ?? '?').toUpperCase();
    return (
      <header className="v2-page-header">
        {initial ? <span className="v2-page-header__avatar" aria-hidden="true">{initial}</span> : null}
        <div className="v2-page-header__text">
          {eyebrow ? <p className="v2-page-header__eyebrow">{eyebrow}</p> : null}
          <h1 className="v2-page-header__title" lang={titleLang}>{title}</h1>
          {lede ? <p className="v2-page-header__lede">{lede}</p> : null}
        </div>
        {aside ? <div className="v2-page-header__aside">{aside}</div> : null}
      </header>
    );
  }
  return (
    <>
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <h1 className="page-title">{title}</h1>
      {lede ? <p className="lede">{lede}</p> : null}
    </>
  );
}
