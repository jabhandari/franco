import React from 'react';
import type { LucideIcon } from 'lucide-react';

// Content review studio (FRA-273): the pieces of the admin review screen in
// library v2. They take display-ready strings; the review screen owns the
// data, the requests and the content:review key.

export type ReviewPipelineStep = { label: string; icon?: LucideIcon | null };

export type ReviewPipelineProps = {
  // Names the list ("Review stages").
  label: string;
  // In order; the last step is where content goes live.
  steps: ReviewPipelineStep[];
  key?: React.Key;
};

// The stages a question passes through, left to right; scrolls on phones.
export function ReviewPipeline({ label, steps }: ReviewPipelineProps) {
  return (
    <ol className="v2-review-pipeline" aria-label={label}>
      {steps.map(({ label: stepLabel, icon: Icon }) => (
        <li key={stepLabel} className="v2-review-pipeline__step">
          {Icon ? <Icon size={18} aria-hidden="true" /> : null}
          {stepLabel}
        </li>
      ))}
    </ol>
  );
}

export type ReviewEntryProps = {
  // "Practice question · A1 · 2 learner reports".
  kicker: string;
  title: string;
  // Language of the title ("fr" for a French prompt).
  titleLang?: string;
  // Trailing control in the heading row (select for publication).
  action?: React.ReactNode;
  // Footer line ("Version 1:0:9be2 · pending review").
  meta: string;
  // Footer buttons (return for revision, take offline).
  actions?: React.ReactNode;
  children?: React.ReactNode;
  key?: React.Key;
};

// One item in the review queue: an article named by its title, the
// sections in between, then its version line and per-item actions.
export function ReviewEntry({ kicker, title, titleLang, action, meta, actions, children }: ReviewEntryProps) {
  const id = React.useId();
  return (
    <article className="v2-review-entry" aria-labelledby={id}>
      <div className="v2-review-entry__head">
        <div className="v2-review-entry__heading">
          <p className="v2-eyebrow">{kicker}</p>
          <h2 id={id} className="v2-review-entry__title" lang={titleLang}>{title}</h2>
        </div>
        {action}
      </div>
      {children}
      <div className="v2-review-entry__footer">
        <p className="v2-review-entry__meta">{meta}</p>
        {actions ? <div className="v2-review-entry__actions">{actions}</div> : null}
      </div>
    </article>
  );
}

export type ReviewQuestion = {
  id: string;
  prompt: string;
  context?: string;
  // Display-ready ("a. Bonjour !").
  choices: string[];
  // Empty when the item has no keyed answer.
  answer: string;
};

export type ReviewQuestionListProps = {
  heading: string;
  questions: ReviewQuestion[];
  // Language of the question text; French by default.
  lang?: string;
  key?: React.Key;
};

// The questions of an item with their choices and keyed answer.
export function ReviewQuestionList({ heading, questions, lang = 'fr' }: ReviewQuestionListProps) {
  return (
    <section className="v2-review-section">
      <h3 className="v2-review-section__title">{heading}</h3>
      <ul className="v2-review-questions">
        {questions.map(question => (
          <li key={question.id} className="v2-review-card">
            <p className="v2-review-card__title" lang={lang}>{question.prompt}</p>
            {question.context ? <p className="v2-review-card__muted" lang={lang}>{question.context}</p> : null}
            {question.choices.length ? (
              <ul className="v2-review-questions__choices" lang={lang}>
                {question.choices.map((choice, index) => <li key={`${question.id}:${index}`}>{choice}</li>)}
              </ul>
            ) : null}
            <p className="v2-review-questions__answer">
              Answer: {question.answer ? <strong lang={lang}>{question.answer}</strong> : <strong>No keyed answer</strong>}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export type ReviewReport = {
  id: string;
  // "AI reviewer 1 · approve".
  title: string;
  // One finding per line; empty when there is nothing to report.
  lines: string[];
  // Shown when lines is empty ("No issues reported.").
  empty: string;
};

export type ReviewReportsProps = {
  reports: ReviewReport[];
  key?: React.Key;
};

// The AI reviewers' verdicts side by side; one column on phones.
export function ReviewReports({ reports }: ReviewReportsProps) {
  return (
    <div className="v2-review-reports">
      {reports.map(report => (
        <div key={report.id} className="v2-review-card">
          <p className="v2-review-card__title">{report.title}</p>
          {report.lines.length
            ? report.lines.map((line, index) => <p key={index}>{line}</p>)
            : <p className="v2-review-card__muted">{report.empty}</p>}
        </div>
      ))}
    </div>
  );
}

export type ReviewNote = {
  id: string;
  title: string;
  // Date and version, or a finding's reason.
  meta?: string;
  lines: string[];
};

export type ReviewNoteListProps = {
  // Omit inside a section that already has a heading.
  heading?: string;
  notes: ReviewNote[];
  key?: React.Key;
};

// Accent-ruled notes: the review history and a fix's answers to findings.
export function ReviewNoteList({ heading, notes }: ReviewNoteListProps) {
  const list = (
    <ul className="v2-review-notes">
      {notes.map(note => (
        <li key={note.id} className="v2-review-notes__note">
          <p className="v2-review-card__title">{note.title}</p>
          {note.meta ? <p className="v2-review-card__muted">{note.meta}</p> : null}
          {note.lines.map((line, index) => <p key={index}>{line}</p>)}
        </li>
      ))}
    </ul>
  );
  if (!heading) return list;
  return (
    <section className="v2-review-section">
      <h3 className="v2-review-section__title">{heading}</h3>
      {list}
    </section>
  );
}

export type ReviewFieldChange = {
  field: string;
  // Display-ready; JSON is pretty-printed by the caller.
  before: string;
  after: string;
};

export type ReviewFixDiffProps = {
  changes: ReviewFieldChange[];
  key?: React.Key;
};

// A proposed fix, field by field: before and after side by side, stacked on
// phones. Values keep their line breaks.
export function ReviewFixDiff({ changes }: ReviewFixDiffProps) {
  return (
    <dl className="v2-review-diff">
      {changes.map(change => (
        <div key={change.field} className="v2-review-diff__field">
          <dt className="v2-review-card__title">{change.field}</dt>
          <dd className="v2-review-diff__sides">
            <div className="v2-review-diff__side">
              <p className="v2-review-card__muted">Before</p>
              <pre className="v2-review-diff__value">{change.before}</pre>
            </div>
            <div className="v2-review-diff__side">
              <p className="v2-review-card__muted">After</p>
              <pre className="v2-review-diff__value">{change.after}</pre>
            </div>
          </dd>
        </div>
      ))}
    </dl>
  );
}
