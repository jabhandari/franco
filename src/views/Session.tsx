import React from 'react';
import { BookOpen, Database } from 'lucide-react';
import { useApiResource } from '../hooks/useApi.js';
import { ExerciseCard as ExerciseCardJsx } from '../components/exercises/ExerciseCard.jsx';
import { CEFR_LEVELS } from '../presenters/levels.presenter.js';
import { Box, Button, EmptyState, Page, PageHeader, PageSkeleton, SegmentedControl, Toolbar } from '../components/ui';

// FRA-66 interim bridge: ExerciseCard's entry type is the shared ExerciseItem,
// which the session-plan entries below don't match field for field (nullable
// prompt/instructions). Pinned to the prop subset this view passes via an
// explicit annotation (no `as`); FRA-68 centralizes the entry types.
type ExerciseCardProps = {
  entry: SessionQueueEntry;
  token?: string | null;
};
const ExerciseCard: React.ComponentType<ExerciseCardProps> = ExerciseCardJsx;

// --- Local types (FRA-66; for FRA-68: centralize into shared API types) ---

/** Grading rubric from evaluation_json: criterion name → description (WritingPrompt renders each entry). */
type EvaluationRubric = Record<string, string>;

/** Expected key points from evaluation_json (SpeakingPrompt "Ideas to include" list). */
type ExpectedPoints = string[];

/** Follow-up questions from evaluation_json (SpeakingPrompt "Try a follow-up" list). */
type FollowUpQuestions = string[];

/** One media attachment on a queue entry (media_assets). */
type SessionQueueMedia = {
  kind: string;
  url: string;
  duration_seconds?: number | null;
  transcript?: string | null;
};

/** One normalized MCQ choice (server normalizeChoices) — drill entries only. */
type SessionChoice = {
  key: string;
  text: string;
};

/**
 * One MCQ choice on a content-track entry: shapeContentItem passes
 * resp.choices through raw, and the content contract stores choices as
 * {id, text} (schemas/content.v1.schema.json; content-contract.js).
 */
type SessionContentChoice = {
  id: string;
  text: string;
};

/**
 * Adaptive content entry from the server's shapeContentItem: due SM-2
 * reviews, new items at level, and weak-concept items.
 */
type SessionContentEntry = {
  external_id: string;
  queue_kind: 'review' | 'new' | 'weak';
  item_kind: 'content_item';
  id: string;
  level: string;
  type: string;
  title?: string | null;
  prompt?: string | null;
  instructions?: string | null;
  context?: string | null;
  media: SessionQueueMedia[];
  evaluation_mode?: string | null;
  choices?: SessionContentChoice[];
  tokens?: string[];
  rubric?: EvaluationRubric;
  expected_points?: ExpectedPoints;
  follow_up_questions?: FollowUpQuestions;
  expected?: string;
};

/** Extra legacy drill entry (UD-generated exercise_items). */
type SessionDrillEntry = {
  queue_kind: 'drill';
  item_kind: 'exercise';
  id: string;
  level: string;
  type: string;
  prompt: string;
  media: SessionQueueMedia[];
  choices?: SessionChoice[];
  tokens?: string[];
};

/** One queued exercise from GET /api/me/session-plan (buildSessionPlan). */
type SessionQueueEntry = SessionContentEntry | SessionDrillEntry;

/** GET /api/me/session-plan response. */
type SessionPlanResponse = {
  section?: string;
  reviewsDue?: number;
  queue?: SessionQueueEntry[];
  estimatedMinutes?: number;
  message?: string;
};

type SessionProps = {
  token?: string | null;
  /** Level preselected by the Learn view's quiz entry point (FRA-47). */
  initialLevel?: string | null;
  /** Remount key: the shell re-keys the session when the Learn quiz picks a level. */
  key?: React.Key;
};

// Restored original session display: the full question list under the level
// tabs, instead of the one-at-a-time stepper. The queue itself is still the
// adaptive server-ordered one (due reviews, new items, weak concepts — never
// client-side random), and every card reports its answer to /api/me/attempts.
// FRA-47: initialLevel preselects the level when the Learn view's quiz entry
// point navigates here.
export function Session({ token, initialLevel }: SessionProps) {
  const [selectedSection, setSelectedSection] = React.useState(initialLevel || 'A1');
  const [resetKey, setResetKey] = React.useState(0);
  const { data, loading, error } = useApiResource(`/api/me/session-plan?section=${selectedSection}`, token);
  // useApiResource is still untyped .js (typed by FRA-65); the response
  // shape is captured by annotation (no `as`) at the boundary.
  const plan: SessionPlanResponse | null = data;
  const queue: SessionQueueEntry[] = plan?.queue || [];

  return (
    <Page>
      <PageHeader
        eyebrow="Daily session"
        title={`${selectedSection} session queue`}
        lede="Work through the list in order — reviews first, then new material at your level."
      />
      <SegmentedControl
        label="Choose session level"
        size="sm"
        options={CEFR_LEVELS.map((section: string) => ({ value: section, label: section }))}
        value={selectedSection}
        onChange={setSelectedSection}
      />
      {loading && <PageSkeleton label="Preparing your session — loading questions for this level." layout="list" count={2} />}
      {error && <EmptyState icon={Database} title="Couldn't load this session" text={error} />}
      {!loading && !error && !queue.length && (
        <EmptyState icon={BookOpen} title="No exercises yet" text="Nothing is queued for this level yet. Try another level or check back after your next review window." />
      )}
      {!loading && !error && queue.length > 0 && (
        <>
          <Toolbar
            meta={<>{queue.length} questions{(plan?.reviewsDue ?? 0) > 0 && ` · ${plan?.reviewsDue} reviews due`}</>}
            actions={<Button variant="secondary" size="sm" onClick={() => setResetKey((value) => value + 1)}>Reset all</Button>}
          />
          <Box display="grid" gap="md">
            {queue.map((entry) => (
              <ExerciseCard key={`${resetKey}-${entry.item_kind}-${entry.id}`} entry={entry} token={token} />
            ))}
          </Box>
        </>
      )}
    </Page>
  );
}
