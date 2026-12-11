import React from 'react';
import type { AttemptItemKind, AttemptResponse } from '../../api/client';
import { MultipleChoice } from './MultipleChoice';
import { WordOrder } from './WordOrder';
import { Spelling } from './Spelling';
import { FreeText } from './FreeText';
import { ListenRepeat } from './Listening';
import { WritingPrompt, ReadAloud } from './WritingSpeaking';
import type { MediaAsset } from './Listening';
import * as UIRaw from '../ui/index.js';

type BoxProps = {
  className?: string;
  children?: React.ReactNode;
};

type ReportButtonProps = {
  itemId?: string | number | null;
  token?: string | null;
};

// Interim ui/ bridge (deleted once FRA-63 lands): src/components/ui is still
// .jsx, so its exports resolve as `any` under allowJs and precise prop types
// are unknowable from this file. Justification for each `as` below: the
// assertion restores a minimal typed surface — only the props this file
// passes — until the library converts to TSX, when this block is removed.
const Box = UIRaw.Box as React.ComponentType<BoxProps>;
const ReportButton = UIRaw.ReportButton as React.ComponentType<ReportButtonProps>;
import { sanitizeEntry } from '../../presenters/entry.presenter.js';

// Minimal local content-item shapes (FRA-64). The canonical API types are
// owned by FRA-61 — see "Notes for FRA-68" in the PR description.
//
// Entry shape after sanitizeEntry() (src/presenters/entry.presenter.js):
// server snake_case fields normalized to camelCase where the renderers need
// them. MediaAsset is defined in ./Listening (FRA-68 moves it to
// src/types.ts with the other shared content shapes).
//
// `level`/`prompt` are read by every renderer below, so they live here too:
// the per-renderer item types share these props with ExerciseItem, which is
// what makes the ExerciseCard -> renderer handoff typecheck.
export type ExerciseItem = {
  id: string;
  item_kind: AttemptItemKind;
  type?: string;
  level?: string;
  prompt?: string;
  context?: string;
  instructions?: string;
  example?: string;
  media?: MediaAsset[];
  expectedPoints?: string[];
  expected_points?: string[];
  followUpQuestions?: string[];
  follow_up_questions?: string[];
};

// Attempt rows returned by POST /api/me/attempts (server/index.js):
// { attempt, correct, score, reveal, next_due_at }. Renderers only read
// correct/reveal; error is set locally when reportAttempt throws. score is
// null for an ungraded completion (free text, spoken repeats, speaking
// prompts), whose correct=true records completion, not accuracy.
export type AttemptResult = {
  correct?: boolean;
  score?: number | null;
  reveal?: string | null;
  error?: string;
};

// Drop-in stand-in for reportAttempt, used by the internal /question-types
// showcase: grades the response locally and returns the same AttemptResult
// shape the server would, so renderers show their real post-submit states
// without any network traffic and without recording an attempt.
export type SimulateSubmit = (
  entry: { id: string; type?: string },
  response: AttemptResponse,
) => AttemptResult | Promise<AttemptResult>;

type ExerciseCardProps = {
  key?: React.Key;
  entry: ExerciseItem | null | undefined;
  token?: string | null;
  onResult?: (result: AttemptResult) => void;
  compactListening?: boolean;
  sequence?: number;
  simulateSubmit?: SimulateSubmit;
};

// One renderer per item type. Every answered item reports an attempt with
// response + duration to the server's adaptive engine — unless simulateSubmit
// is provided, in which case the response is graded locally and no attempt
// is recorded.
export function ExerciseCard({ entry, token, onResult, compactListening = false, sequence, simulateSubmit }: ExerciseCardProps) {
  // Normalize server snake_case fields for the renderers, then sanitize so
  // object-shaped API values can never crash a renderer or print raw JSON.
  const raw: Partial<ExerciseItem> = entry && typeof entry === 'object' ? entry : {};
  const rawType = raw.type;
  // Justification for the `as`: sanitizeEntry is an untyped JS boundary
  // (entry.presenter.js is still JS) returning a sanitized copy of the same
  // object — the shape is unchanged, so the assertion restores the known
  // ExerciseItem type. Proper typing is impossible until the presenter
  // converts to TS.
  const item = sanitizeEntry({
    ...raw,
    expectedPoints: raw.expectedPoints ?? raw.expected_points,
    followUpQuestions: raw.followUpQuestions ?? raw.follow_up_questions,
  }) as ExerciseItem;
  let rendered: React.ReactNode;
  switch (rawType) {
    case 'word_order':
      rendered = <WordOrder entry={item} token={token} onResult={onResult} simulateSubmit={simulateSubmit} />;
      break;
    case 'spelling':
    case 'cloze':
      rendered = <Spelling entry={item} token={token} onResult={onResult} simulateSubmit={simulateSubmit} />;
      break;
    case 'free_text':
      rendered = <FreeText entry={item} token={token} onResult={onResult} simulateSubmit={simulateSubmit} />;
      break;
    // Legacy labels use the same renderer until the startup migration maps
    // their content items to listen_repeat. This is one shared switch arm.
    case 'listen_repeat':
    case 'dictation':
    case 'pronunciation_drill':
      rendered = <ListenRepeat entry={item} token={token} onResult={onResult} compact={compactListening} sequence={sequence} simulateSubmit={simulateSubmit} />;
      break;
    case 'writing_prompt':
      rendered = <WritingPrompt entry={item} token={token} onResult={onResult} simulateSubmit={simulateSubmit} />;
      break;
    case 'speaking_prompt':
      rendered = <ReadAloud entry={item} token={token} onResult={onResult} simulateSubmit={simulateSubmit} />;
      break;
    case 'multiple_choice':
    case 'reading':
    case 'grammar_focus':
    case 'listening':
    default:
      rendered = <MultipleChoice entry={item} token={token} onResult={onResult} simulateSubmit={simulateSubmit} />;
  }
  return <ReportableExercise item={item} token={token}>{rendered}</ReportableExercise>;
}

function ReportableExercise({ item, token, children }: { item: ExerciseItem; token?: string | null; children: React.ReactNode }) {
  const reportable = item.item_kind === 'content_item' && item.id && token;
  return (
    <Box direction="column">
      {children}
      {reportable && <ReportButton itemId={item.id} token={token} />}
    </Box>
  );
}
