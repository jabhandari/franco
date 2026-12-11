import React from 'react';
import { Square } from 'lucide-react';
import { AudioPlayer } from './AudioPlayer';
import { Button } from './Button';
import { Text } from './Text';
import type { TurnRewrite } from '../../types';

// Building blocks for the speaking, read-aloud and listening exercises
// (FRA-272). They own the existing styles.css hooks, so the exercises that
// compose them pass no className.

export type ExerciseBodyKind = 'freeform' | 'readAloud' | 'pronunciation';

const BODY_CLASS: Record<ExerciseBodyKind, string> = {
  freeform: 'freeform-exercise',
  readAloud: 'read-aloud-exercise',
  pronunciation: 'pronunciation-drill',
};

export type ExerciseBodyProps = { kind: ExerciseBodyKind; children?: React.ReactNode; key?: React.Key };

// The inside of an exercise card: one column of prompt, task and answer.
export function ExerciseBody({ kind, children }: ExerciseBodyProps) {
  return <div className={BODY_CLASS[kind]}>{children}</div>;
}

export type TaskBriefProps = { label: string; children?: React.ReactNode; key?: React.Key };

// "Your brief": the label, then the context and instructions.
export function TaskBrief({ label, children }: TaskBriefProps) {
  return (
    <div className="practice-task-note">
      <strong>{label}</strong>
      {children}
    </div>
  );
}

export type ExampleDisclosureProps = { summary: string; children?: React.ReactNode; key?: React.Key };

// A collapsed model answer the learner can open.
export function ExampleDisclosure({ summary, children }: ExampleDisclosureProps) {
  return (
    <details className="speaking-followups">
      <summary>{summary}</summary>
      {children}
    </details>
  );
}

export type ResponsePanelProps = { title: string; hint?: string; children?: React.ReactNode; key?: React.Key };

// The answer area of a free-response exercise: a heading and hint, then the
// mode picker, input and submit.
export function ResponsePanel({ title, hint, children }: ResponsePanelProps) {
  return (
    <div className="practice-response-panel">
      <div className="practice-response-heading">
        <h3>{title}</h3>
        {hint ? <p>{hint}</p> : null}
      </div>
      {children}
    </div>
  );
}

export type SlotProps = { children?: React.ReactNode; key?: React.Key };

// The row that holds the type-or-speak picker.
export function AnswerModeRow({ children }: SlotProps) {
  return <div className="answer-mode-row">{children}</div>;
}

// The row that holds an exercise's submit button.
export function AnswerSubmit({ children }: SlotProps) {
  return <div className="answer-submit">{children}</div>;
}

// The recording controls: start, live timer, playback, retry.
export function RecordingStage({ children }: SlotProps) {
  return <div className="practice-recording-stage">{children}</div>;
}

// Buttons beside a finished recording (check it, record again).
export function RecordingActions({ children }: SlotProps) {
  return <div className="practice-recording-actions">{children}</div>;
}

export type RecordingLiveProps = {
  elapsed: number;
  // Longest recording in seconds.
  limit?: number;
  onStop: () => void;
  key?: React.Key;
};

// The running recording: elapsed time and the stop button.
export function RecordingLive({ elapsed, limit = 60, onStop }: RecordingLiveProps) {
  return (
    <div className="practice-recording-live">
      <p role="status">Recording <span>{elapsed}s / {limit}s</span></p>
      <Button variant="primary" icon={Square} onClick={onStop}>Finish recording</Button>
    </div>
  );
}

export type RecordingReviewProps = {
  label: string;
  src: string | null | undefined;
  // A button beside the recording (Record again).
  action?: React.ReactNode;
  key?: React.Key;
};

// "Listen to your recording": the player under a label, with an optional action beside it.
export function RecordingReview({ label, src, action }: RecordingReviewProps) {
  const review = (
    <div className="answer-recording">
      <strong>{label}</strong>
      <AudioPlayer src={src ?? undefined} />
    </div>
  );
  return action ? <div className="answer-recording-row">{review}{action}</div> : review;
}

export type RecordingReviewPanelProps = {
  title: string;
  text: string;
  action?: React.ReactNode;
  children?: React.ReactNode;
  key?: React.Key;
};

// A finished recording with a heading, a line of advice and a retry action;
// `children` is the playback.
export function RecordingReviewPanel({ title, text, action, children }: RecordingReviewPanelProps) {
  return (
    <div className="practice-recording-review">
      <div className="practice-recording-review-heading">
        <div><strong>{title}</strong><p>{text}</p></div>
        {action}
      </div>
      {children}
    </div>
  );
}

// What the speech service heard, announced politely.
export function SpeechResult({ children }: SlotProps) {
  return <div className="speech-feedback" aria-live="polite">{children}</div>;
}

export type AnswerComparisonProps = { label: string; text: string; key?: React.Key };

// The words in the audio, shown after a listening answer.
export function AnswerComparison({ label, text }: AnswerComparisonProps) {
  return (
    <div className="answer-comparison" aria-live="polite">
      <div><Text as="span" variant="comparisonLabel">{label}</Text><strong>{text}</strong></div>
    </div>
  );
}

export type FeedbackPoint = { point: string; quote: string };

export type SpeakingFeedbackProps = {
  title?: string;
  wentWell: FeedbackPoint[];
  needsWork: FeedbackPoint[];
  // v2 (FRA-288): two cards, What went well and Fix next time, side by side.
  variant?: 'legacy' | 'v2';
  // v2: rewrites to show under Fix next time: what was said, struck through,
  // then the better French and why.
  rewrites?: readonly FeedbackRewrite[];
  key?: React.Key;
};

export type FeedbackRewrite = TurnRewrite & { said: string };

type FeedbackPointsProps = { heading: string; points: FeedbackPoint[] };

function FeedbackPoints({ heading, points }: FeedbackPointsProps) {
  return (
    <>
      <h3>{heading}</h3>
      {points.map((item, index) => <div key={index}><p>{item.point}</p><Text variant="quote">“{item.quote}”</Text></div>)}
    </>
  );
}

// AI feedback on a spoken or written answer: what went well, what to work on,
// each point with the learner's own words quoted. Announced politely.
export function SpeakingFeedback({ title, wentWell, needsWork, variant = 'legacy', rewrites = [] }: SpeakingFeedbackProps) {
  if (variant === 'v2') {
    if (!wentWell.length && !needsWork.length && !rewrites.length) return null;
    return (
      <section className="v2-speaking-feedback" aria-label={title ?? 'Feedback'} aria-live="polite">
        {wentWell.length ? (
          <div className="v2-speaking-feedback__card v2-speaking-feedback__card--well">
            <h2 className="v2-speaking-feedback__title">What went well</h2>
            <ul className="v2-speaking-feedback__points">
              {wentWell.map((item, index) => (
                <li key={`${index}:${item.point}`} className="v2-speaking-feedback__point">
                  {item.quote ? <q className="v2-speaking-feedback__quote" lang="fr">{item.quote}</q> : null}
                  <span className="v2-speaking-feedback__why">{item.point}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {needsWork.length || rewrites.length ? (
          <div className="v2-speaking-feedback__card v2-speaking-feedback__card--fix">
            <h2 className="v2-speaking-feedback__title">Fix next time</h2>
            <ul className="v2-speaking-feedback__points">
              {needsWork.map((item, index) => (
                <li key={`${index}:${item.point}`} className="v2-speaking-feedback__point">
                  {item.quote ? <q className="v2-speaking-feedback__quote" lang="fr">{item.quote}</q> : null}
                  <span className="v2-speaking-feedback__why">{item.point}</span>
                </li>
              ))}
              {rewrites.map((item, index) => (
                <li key={`rewrite:${index}:${item.better}`} className="v2-speaking-feedback__point">
                  <span className="v2-speaking-feedback__rewrite">
                    <span className="v2-visually-hidden">You said: </span>
                    <s className="v2-speaking-feedback__said" lang="fr">{item.said}</s>
                    <span aria-hidden="true"> → </span>
                    <span className="v2-visually-hidden">Better: </span>
                    <strong className="v2-speaking-feedback__better" lang="fr">{item.better}</strong>
                  </span>
                  <span className="v2-speaking-feedback__why">{item.why}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
    );
  }
  return (
    <div className="content-feedback" aria-live="polite">
      {title ? <h2>{title}</h2> : null}
      <FeedbackPoints heading="What went well" points={wentWell} />
      <FeedbackPoints heading="What to work on" points={needsWork} />
    </div>
  );
}
