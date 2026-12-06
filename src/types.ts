/** Public auth screen modes shared by routing and the auth view. */
export type AuthMode = 'login' | 'signup' | 'forgot' | 'reset' | 'verify' | 'check-email' | 'unverified';

/** Messages exchanged with the browser-side pronunciation worker. */
export type PronunciationWorkerRequest = { id: number; samples: Float32Array; reference?: boolean };
export type PronunciationWorkerReply =
  | { id: number; kind: 'progress'; progress: number; file: string }
  | { id: number; kind: 'result'; phones: string[]; loadMs: number; inferenceMs: number; sampleCount: number }
  | { id: number; kind: 'error'; message: string };

// Shared TypeScript types for the franco SPA — the single home for
// cross-cutting domain types. Import from here instead of redefining a
// shape locally; a type used by only one module lives in that module.
// Mirrors the server contract in `server/content-contract.js`
// (CONTENT_TYPES, CEFR_LEVELS, EVALUATORS) — if the server changes those,
// update here too.
//
// Clean-code rules (enforced in code review):
// - Prefer `type` over `interface`; avoid `interface`.
// - No `as` assertions. Ever, unless explicitly justified with a comment
//   at the usage site explaining why proper typing is impossible.
// - Never `any` or `unknown` — not as annotations, generic defaults, or
//   index-signature values. Investigate the server response and call sites
//   and define the real type instead.

/** CEFR levels, ascending. Matches `CEFR_LEVELS` in server/content-contract.js. */
export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
export type SkillId = 'ecouter' | 'lire' | 'ecrire' | 'parler';
/** Practice chip IDs come directly from the shared skill taxonomy. */
export type PracticeFilterId = (typeof import('../shared/learning-skills.js').LEARNING_SKILL_ITEM_TYPES)[SkillId][number];

export type LessonSection = 'overview' | 'theory' | 'vocabulary' | 'examples';
export type LessonPosition = {
  slug: string;
  title: string;
  level_code: CefrLevel;
  position: number;
  total: number;
  section: LessonSection;
  updated_at: string;
};

export type ConceptProgress = {
  concept_id: string;
  slug: string;
  title: string;
  level_code: CefrLevel | null;
  mastery: number;
  total_attempts: number;
  last_practiced_at: string | null;
  state: 'not_started' | 'in_progress' | 'completed';
};

export type SkillProgress = {
  skill: SkillId;
  level: CefrLevel;
  exercises_total: number;
  exercises_done: number;
  exercises_correct: number;
  percent: number;
};

export type PuzzleRun = {
  id: string;
  game: 'french_rush' | 'verb_sprint' | 'french_expedition';
  combo: number;
  best_combo: number;
  expedition: ExpeditionProgress | null;
  lives: 1 | 3 | 5;
  lives_left: number;
  minutes: 3 | 5 | null;
  score: number;
  answered: number;
  started_at: string;
  server_now: string;
  expires_at: string | null;
  ended_at: string | null;
  status: 'active' | 'finished' | 'abandoned';
  end_reason: 'time' | 'lives' | 'questions_exhausted' | 'summit' | 'left' | 'restarted' | null;
};

export type ProvisionKind = 'loupe' | 'second_chance' | 'dictionary';
export type ExpeditionProvisions = Record<ProvisionKind, number>;
export type ExpeditionBounty = { item_id: string; revision: number; prompt: string; reveal: string };
export type ExpeditionMiss = { prompt: string; reveal: string };
export type ExpeditionProgress = {
  step: number; phase: 'question' | 'fork'; route: 'start' | 'easy' | 'hard' | 'camp';
  reward: number; combo: number; wager: boolean; questionBonus?: number;
  provisions: ExpeditionProvisions; removedChoices?: string[];
  bounties: ExpeditionBounty[]; misses: ExpeditionMiss[];
  activeBounty?: string | null; bossEncounter?: boolean;
  bountiesCleared: number; bossesBeaten: number;
  trail: { kind: 'easy' | 'hard' | 'camp' | 'success' | 'miss'; step: number; level?: string; points?: number; combo?: number }[];
};

export type PuzzleQuestionBase = {
  id: string;
  level: string;
  type: string;
  prompt: string;
  context: string | null;
  instructions: string | null;
  audio_url: string | null;
};

export type PuzzleQuestion = PuzzleQuestionBase & (
  { kind: 'choice'; choices: { id: string; text: string }[]; bounty?: boolean; boss?: boolean } |
  { kind: 'word_order'; tokens: { id: string; text: string }[]; bounty?: boolean; boss?: boolean }
);

export type PuzzleState = { run: PuzzleRun; question: PuzzleQuestion | null };
export type PuzzleAnswer = PuzzleState & { correct?: boolean; reveal?: string; timed_out?: boolean; retry?: boolean; points?: number; livesLost?: number };
export type ExpeditionProvisionResult = { run: PuzzleRun; question: PuzzleQuestion | null; provisions: ExpeditionProvisions; hint?: string };
export type PuzzleSummary = {
  best: number;
  active: PuzzleRun | null;
  records: { lives: number; minutes: number | null; best: number }[];
  verb_best: number;
  verb_active: PuzzleRun | null;
  expedition_best: number;
  expedition_active: PuzzleRun | null;
};

/** Content item types. Matches `CONTENT_TYPES` in server/content-contract.js. */
export type ContentItemType =
  | 'multiple_choice'
  | 'cloze'
  | 'free_text'
  | 'listen_repeat'
  | 'speaking_prompt'
  | 'word_order'
  | 'reading'
  | 'listening'
  | 'speaking'
  | 'vocabulary';

/** Grading modes. Matches `EVALUATORS` in server/content-contract.js. */
export type EvaluationMode =
  | 'exact'
  | 'choice'
  | 'normalized_text'
  | 'token_order'
  | 'rubric'
  | 'external';

/** Lifecycle status of a content item in the content bank. */
export type ContentItemStatus = 'pending_review' | 'approved' | 'published' | 'rejected';

/** Public user shape returned by signup/login, /api/me, and /api/me/profile. */
export type UserPayload = {
  id: string;
  email: string;
  name: string;
  first_name: string | null;
  last_name: string | null;
};

/** POST /api/auth/signup and POST /api/auth/login. */
export type AuthResponse = {
  token: string;
  user: UserPayload;
};

/** Shape of `{ error: string }` failure responses across the API. */
export type ApiError = {
  error: string;
};

/** CEFR metadata block on content items. */
export type CefrMeta = {
  level: CefrLevel;
  method: 'source' | 'human_review' | 'heuristic' | 'model' | 'mixed';
  confidence?: number | null;
};

/** Minimal content-item shape shared by the review queue and exercises. */
export type ContentItemSummary = {
  id: string;
  external_id: string;
  item_type: ContentItemType;
  status: ContentItemStatus;
  cefr_level: CefrLevel;
  prompt: string;
};

export type TranslationResult = { text:string;translation:string;source:'fr'|'en';target:'fr'|'en' };
export type DiaryEntry = TranslationResult & { id:string;saved_at:string };

export type CurriculumProvenance = {
  kind: 'original' | 'adapted' | 'source_derived' | 'link_only';
  source_url: string | null;
  source_author: string;
  license_id: string;
  attribution_text: string;
  reviewer_approval?: string;
};
export type CurriculumQuestion = {
  id: string;
  prompt: string;
  choices?: { id: string; text: string }[];
  correct_answers: string[];
  feedback: { rule: string; error: string; remediation: string };
  provenance: CurriculumProvenance;
};
export type CurriculumLesson = {
  subtopic_id?: string;
  subtopic_lessons?: Record<string, CurriculumLesson>;
  topic_id: string;
  level: CefrLevel;
  outcome: string;
  explanation: string;
  example_items: { french: string; english: string; provenance: CurriculumProvenance }[];
  recognition: CurriculumQuestion[];
  guided_production: CurriculumQuestion[];
  reading: { french: string; english: string; prompt: string; provenance: CurriculumProvenance };
  realistic_use: { prompt: string; rubric: string[]; model: string; model_translation: string };
  feedback: { rule: string; error: string; remediation: string };
  mastery: CurriculumQuestion[];
  review_status: string;
  version: number;
  review_due_policy: { initial_days: number; subsequent_days: number[] };
};
export type StoryState = 'current' | 'completed' | 'skipped';
export type StoryStop = {id:string;title:string;title_en:string;level:CefrLevel;order_index:number;state:StoryState;answered:number};
export type StoryQuestion = {id:string;prompt:string;options:{id:string;text:string}[]};
export type ReadingStory = {id:string;title:string;title_en:string;level:CefrLevel;text:string;glossary:{french:string;english:string}[];version:number;questions:StoryQuestion[];answered_question_ids:string[]};
export type StoryActionResult = {story_id:string;state:StoryState;correct:boolean|null;explanation:string|null;correct_answer:string|null;answered_question_ids:string[]};

export type LearnStatus = 'not_started' | 'in_progress' | 'completed';
export type LearnProgressRow = { topic_id:string; subtopic_id:string; status:'in_progress'|'completed'; updated_at:string };
export type LearnProgressResponse = { level:CefrLevel; subtopics:LearnProgressRow[] };
export type LearnProgressInput = Pick<LearnProgressRow,'topic_id'|'subtopic_id'|'status'>;
export type LearnSubtopic = { subtopicId:string; title:string; state:LearnStatus };
export type LearnTopicCard = { slug:string; topicId:string; title:string; description:string; subtopicCount:number; doneCount:number; state:LearnStatus; colour:string; icon:string; subtopics:LearnSubtopic[] };
export type LearnJump = { topicTitle:string; subtopicTitle:string; slug:string; subtopicId:string };
export type LearnRoute = { level:CefrLevel; topic?:string; subtopic?:string };

export type ViewId = 'practice' | 'home' | 'learn' | 'placement' | 'session' | 'progress' | 'conversation' | 'review' | 'profile' | 'question-types' | 'puzzles' | 'stories' | 'race' | 'pronunciation-spike' | 'words';
export type DialectVariant = 'france' | 'quebec' | 'both';

/** Agent proposals are read-only until a human accepts or rejects them. */
export type ReviewFinding = { question_id: string; issue: string; reason: string };
export type FixProposal = {
  id: string;
  type: 'revision' | 'assessment';
  fixed_by: 'muse' | 'codex';
  findings: { finding: ReviewFinding; verdict: 'addressed' | 'disputed'; reason: string }[];
  created_at: string;
};
export type FixDiffValue = string | number | boolean | null | FixDiffValue[] | { [key: string]: FixDiffValue };
export type FixDiff = { field: string; before: FixDiffValue; after: FixDiffValue };

/** Shared request lifecycle. Refresh failures keep the last accepted data. */
export type ApiResourceState<T> = {
  data: T | null;
  status: 'idle' | 'loading' | 'success-empty' | 'success-data' | 'refreshing' | 'error';
  loading: boolean;
  refreshing: boolean;
  error: string;
  slow: boolean;
  retry: () => void;
  refetch: () => void;
};
// Static, source-linked public guides; rendered at build time.
export type GuideSource = { label: string; href: string };
export type GuideParagraph = { text: string; sources: GuideSource[] };
export type GuideTable = {
  caption: string;
  headers: string[];
  rows: string[][];
  sources: GuideSource[];
};
/** BCP 47 tag for French sample text: France or Canadian (incl. Québec) French. */
export type GuideDialect = 'fr-FR' | 'fr-CA';
/** An original practice task modelled on an official format, never an official item. */
export type GuideSample = {
  title: string;
  lang: GuideDialect;
  basis: GuideParagraph;
  prompt: string[];
  answerLabel: string;
  answer: string[];
  notes: string[];
};
export type GuideSection = {
  id: string;
  question: string;
  paragraphs: GuideParagraph[];
  list?: GuideParagraph[];
  table?: GuideTable;
  sample?: GuideSample;
};
export type PublicGuide = {
  path: string;
  title: string;
  description: string;
  heading: string;
  region: string;
  reviewed: string;
  answer: GuideParagraph;
  practice: { href: string; label: string; text: string };
  sections: GuideSection[];
  faq: { question: string; answer: GuideParagraph }[];
};
