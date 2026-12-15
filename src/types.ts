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
  // Right and graded count graded answers only; done also counts ungraded
  // completions (spoken repeats, free text, speaking and writing prompts).
  exercises_correct: number;
  exercises_graded: number;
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
  /** FRA-268: false for a Google-created account (no password to change). */
  has_password: boolean;
};

/** FRA-246: why someone is learning, the exam or reason, exam timing and the
 *  daily plan (learner_profiles; server/learner-goals.js). */
export type LearningGoal = 'exam' | 'everyday';
export type ExamGoalDetail = 'tcf_canada' | 'tef_canada' | 'delf_dalf';
export type EverydayGoalDetail = 'travel' | 'move' | 'fun';
export type GoalDetail = ExamGoalDetail | EverydayGoalDetail;
export type ExamWindow = 'lt_1m' | '1_3m' | '3_6m' | 'none';
/** 30 reads "30+" in the UI. */
export type DailyMinutes = 5 | 10 | 20 | 30;
export type LearnerGoals = {
  learning_goal: LearningGoal | null;
  goal_detail: GoalDetail | null;
  exam_window: ExamWindow | null;
  /** YYYY-MM-DD. */
  exam_date: string | null;
  /** NCLC 1-12 for TCF/TEF Canada; CEFR index 1-6 (A1-C2) for DELF/DALF. */
  target_score: number | null;
  daily_minutes: DailyMinutes | null;
  /** ISO timestamp of the first completed onboarding. */
  onboarding_completed_at: string | null;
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
/** FRA-249: a word or phrase of a reading passage with its English gloss. */
export type CurriculumGloss = { text: string; lemma: string; gloss: string };
/** FRA-249: a topic's common mistake, wrong → right + why (plain text). */
export type CurriculumMistake = { wrong: string; right: string; why: string };
export type CurriculumQuestion = {
  id: string;
  prompt: string;
  choices?: { id: string; text: string }[];
  /** FRA-249: mastery tokens, distractors included. Before it, the bank sits in the prompt. */
  word_bank?: string[];
  correct_answers: string[];
  feedback: { rule: string; error: string; remediation: string };
  provenance: CurriculumProvenance;
};
/** Optional textbook teaching block on a lesson (FRA-294). Inline text may use **bold** and *italic*. */
export type TextbookConceptBlock =
  | { kind: 'paragraph'; text: string }
  | { kind: 'table'; columns: string[]; rows: string[][] }
  | { kind: 'list'; ordered?: boolean; items: string[] };
export type TextbookListeningLine = { speaker?: string; text: string };
export type TextbookSelfCheckItem = { prompt: string; answer: string };
export type CurriculumTextbook = {
  objectives: string[];
  big_picture: string;
  core_concepts: TextbookConceptBlock[];
  /** `note`: an optional takeaway after the steps, such as why the method works (FRA-324). */
  worked_example: { task: string; steps: string[]; result?: string; note?: string };
  pitfalls: { headline: string; points: string[] };
  tef_link: string;
  canadian_note: string;
  listening_script: { lines: TextbookListeningLine[] };
  /** Optional self-check (FRA-324): the learner reveals each answer after trying. */
  self_check?: { instructions?: string; items: TextbookSelfCheckItem[] };
};
export type CurriculumLesson = {
  subtopic_id?: string;
  subtopic_lessons?: Record<string, CurriculumLesson>;
  topic_id: string;
  level: CefrLevel;
  outcome: string;
  explanation: string;
  textbook?: CurriculumTextbook;
  example_items: { french: string; english: string; provenance: CurriculumProvenance }[];
  recognition: CurriculumQuestion[];
  guided_production: CurriculumQuestion[];
  /** FRA-249 adds passage (2–4 sentences, english translates it) and glosses. */
  reading: { french: string; english: string; prompt: string; provenance: CurriculumProvenance; passage?: string; glosses?: CurriculumGloss[] };
  realistic_use: { prompt: string; rubric: string[]; model: string; model_translation: string };
  feedback: { rule: string; error: string; remediation: string };
  mastery: CurriculumQuestion[];
  /** FRA-249, on the topic pack: the mistakes "Watch out" draws from. */
  common_mistakes?: CurriculumMistake[];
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
/** FRA-247: one lesson step's result; step ids are lowercase (quick_check). */
export type LessonStepScore = { correct:number; total:number };
export type LessonStepScores = Record<string, LessonStepScore>;
export type LearnProgressRow = {
  topic_id:string; subtopic_id:string; status:'in_progress'|'completed'; updated_at:string;
  /** Latest attempt's per-step scores. */
  step_scores:LessonStepScores;
  /** Best share correct across completed attempts (0-1). */
  best_score:number|null;
  /** Completed attempts, reviews included. */
  attempts:number;
  completed_at:string|null;
  /** Reviews done (shared/review-schedule.js). */
  review_step:number;
  /** Null before the first completion and after the last review. */
  next_review_at:string|null;
};
/** level=all (FRA-252) returns every level's rows and echoes 'all'. */
export type LearnProgressResponse = { level:CefrLevel|'all'; subtopics:LearnProgressRow[] };
/** step_scores, when sent, replace the stored ones: send every step so far. */
/** time_zone: the learner's IANA zone, so a review due later today counts when completed today. */
export type LearnProgressInput = Pick<LearnProgressRow,'topic_id'|'subtopic_id'|'status'> & { step_scores?:LessonStepScores; time_zone?:string };
/** FRA-256: the topic's completed subtopic ids, in lesson order, and its lesson count. */
export type LearnTopicProgress = { completed:string[]; total:number };
/** POST /api/me/learn/progress. review_days are the gaps in days (1, 3, 7, 14, 30). */
export type LearnProgressSaveResponse = { saved:true; progress:LearnProgressRow; reviewed:boolean; review_days:number[]; topic_progress:LearnTopicProgress };
/** GET /api/me/learn/reviews?due=today. */
export type DueLessonReview = { topic_id:string; subtopic_id:string; level:CefrLevel; topic_title:string; title:string; due_at:string; review_number:number; reviews_total:number };
export type DueLessonReviewsResponse = { due:'today'; time_zone:string; reviews:DueLessonReview[] };

// FRA-257: the level checkpoint (server/checkpoints.js). Answer keys stay on
// the server; choices arrive shuffled under opaque ids.
export type CheckpointStatus = 'active' | 'finished' | 'abandoned';
export type Checkpoint = { id:string; level:CefrLevel; status:CheckpointStatus; started_at:string; finished_at:string|null; minutes:number; total:number; answered:number };
/** checking: asked now; already_done: every lesson done before; not_checked: no published lesson pack. */
export type CheckpointTopicState = 'checking' | 'already_done' | 'not_checked';
export type CheckpointTopic = { topic_id:string; title:string; state:CheckpointTopicState; questions:number };
export type CheckpointChoice = { id:string; text:string };
export type CheckpointItem = { id:string; topic_id:string; kind:'choice'|'typed'; prompt:string; choices?:CheckpointChoice[] };
/** POST /api/me/checkpoints {level} */
export type CheckpointStart = { checkpoint:Checkpoint; topics:CheckpointTopic[]; items:CheckpointItem[] };
/** POST /api/me/checkpoints/:id/answer. accents_missed: the right spelling when only accents were off (still correct). */
export type CheckpointAnswer = { item_id:string; correct:boolean; accents_missed:string|null; answer:string; rule:string; answered:number; total:number };
/** skipped: mastered now (all right), so its lessons are marked done; not_yet: some answer wrong or missing. */
export type CheckpointOutcome = 'skipped' | 'not_yet' | 'already_done' | 'not_checked';
export type CheckpointResultTopic = { topic_id:string; title:string; state:CheckpointOutcome; asked:number; right:number };
export type CheckpointNextLesson = { level:CefrLevel; topic_id:string; topic_title:string; subtopic_id:string; title:string };
export type CheckpointResult = {
  level:CefrLevel; asked:number; right:number;
  /** Topics mastered in this checkpoint. */
  skipped:number;
  /** Mastered now or done before. */
  topics_done:number; topics_total:number; minutes:number;
  topics:CheckpointResultTopic[];
  /** The level's next playable lesson, or null when none is left. */
  next:CheckpointNextLesson|null;
};
/** POST /api/me/checkpoints/:id/finish */
export type CheckpointFinish = { checkpoint:Checkpoint; result:CheckpointResult };

// FRA-251: GET /api/me/today[?tz=Area/City], everything the Today page shows.
// A block is null when it has no data or its source failed; failed blocks
// are named in `unavailable`.
export type TodayMode = 'exam' | 'everyday';
export type TodayStepKind = 'drill' | 'lesson' | 'review' | 'words' | 'story' | 'speak';
/** One plan step; `link` is an app path such as /app/practice?skill=lire. */
export type TodayStep = { kind:TodayStepKind; title:string; minutes:number; link:string };
export type TodayGreeting = { first_name:string|null; local_date:string; time_zone:string; part_of_day:'morning'|'afternoon'|'evening' };
export type TodayStreak = { current:number; best:number; studied_today:boolean };

// FRA-292: the `streak` reward on a counted completion's response
// (server/activity.js), read by src/api/streak-events.ts and rendered by
// StreakRewards, the answer flame and StreakCelebration.
export type StreakSource = 'practice' | 'race' | 'lesson' | 'story' | 'game' | 'mock_exam' | 'placement' | 'conversation' | 'checkpoint';

/** One cell of the Mon–Sun week chain. */
export type StreakWeekCell = { date: string; label: string; active: boolean; today: boolean; future: boolean };

/** The `streak` field of a counted completion's response. */
export type StreakReward = {
  current: number;
  best: number;
  studied_today: boolean;
  /** This write lit today (the first counted thing of the day). */
  extended_today: boolean;
  /** The streak length when this write reached a milestone, else null. */
  milestone: number | null;
  /** A banked freeze covered yesterday. */
  freeze_used: boolean;
  freezes: number;
  source: StreakSource;
  /** A whole finish (lesson, story, game run, placement), not one answer. */
  finish: boolean;
  today: string;
  week: StreakWeekCell[];
};
/** `done` counts practice attempts' duration_ms only; word answers carry no duration. */
export type TodayMinutes = {
  done:number;
  goal:number;
  goal_source:'profile'|'default';
  sources:{ practice:{ counted:true; attempts:number; minutes:number }; words_of_day:{ counted:false; answers:number } };
};
export type TodayContinue = {
  /** in_progress: resume it; next: the next unfinished lesson. */
  state:'in_progress'|'next';
  topic_id:string; subtopic_id:string; level:CefrLevel; topic_title:string; title:string;
  /** Lesson n of total in the topic. */
  position:{ index:number; total:number };
  remaining_minutes:number;
  phrase:{ french:string; english:string|null }|null;
  link:string;
};
export type TodayWord = { id:string; word:string; gloss:string; part_of_speech:string; example_fr:string; example_en:string };
export type TodayWords = { date:string; level:CefrLevel; words:TodayWord[]; answered_count:number; total_questions:number; completed:boolean; link:string };
export type TodayStory = { id:string; title:string; title_en:string; level:CefrLevel; answered:number; link:string };
export type TodaySpeak = { prompt:string; personalized:boolean; target:{ title:string; sentence:string|null; pointer:string }|null; link:string };
/** due = SM-2 items due now + lesson reviews due by the end of the local day. */
export type TodayReviews = { due:number; items:number; lessons:number; next_lesson:DueLessonReview|null; link:string };
export type TodayWeakestSkill = { skill:SkillId; label:string; accuracy:number; attempts:number };
/** A suggested mock section from history; nothing is scheduled. */
export type TodayComingUp = { kind:'mock_section'; skill:SkillId; label:string; last_practiced_at:string|null; link:string };
/** An NCLC level IRCC's chart prints, or a valid score under its NCLC 4 row. */
export type NclcBand = 4|5|6|7|8|9|10|'below_4';
/** `low` = under 40 first tries in the skill. */
export type NclcConfidence = 'low'|'fair';
/** low/high/point are null until a CEFR level has enough first tries (shared/practice-estimate.js). */
export type NclcSkillEstimate = { skill:SkillId; label:string; low:NclcBand|null; high:NclcBand|null; point:NclcBand|null; confidence:NclcConfidence; attempts:number };
/** Where the NCLC tables come from and when they were last checked (shared/nclc.js NCLC_SOURCE). */
export type NclcSource = { label:string; url:string; checked:string };
/** Practice-grade, never an official score. Always on the TCF Canada scale, whatever the exam goal. */
export type NclcEstimates = { basis:'tcf_canada'; source:NclcSource; window_days:number; skills:NclcSkillEstimate[] };
export type TodayExam = {
  kind:ExamGoalDetail|null;
  date:string|null;
  /** Null with no date, or once the date has passed. */
  days_left:number|null;
  passed:boolean;
  window:ExamWindow|null;
  target_score:number|null;
  target_scale:'nclc'|'cefr'|null;
  /** FRA-269: practice-grade NCLC estimates; null unless the goal is TCF or TEF Canada. */
  estimates:NclcEstimates|null;
  coming_up:TodayComingUp|null;
};
export type TodayBlock = 'profile'|'streak'|'minutes'|'skills'|'levels'|'continue'|'reviews'|'words'|'story'|'speak';
export type TodayResponse = {
  mode:TodayMode;
  level:CefrLevel;
  greeting:TodayGreeting;
  streak:TodayStreak|null;
  minutes:TodayMinutes|null;
  plan:TodayStep[];
  /** "Got more time?": steps that didn't make the plan. */
  more:TodayStep[];
  continue:TodayContinue|null;
  words:TodayWords|null;
  story:TodayStory|null;
  speak:TodaySpeak|null;
  reviews:TodayReviews|null;
  weakest_skill:TodayWeakestSkill|null;
  /** Exam mode only. */
  exam:TodayExam|null;
  unavailable:TodayBlock[];
};
// FRA-258: GET /api/me/progress/summary?range=7d|12w|all[&tz=Area/City].
// Range-bound: answers, first tries, skills, weak concepts and the heatmap
// (at most 12 weeks). Snapshots: level, topics mastered, streak, reviews.
export type ProgressRange = '7d' | '12w' | 'all';
/** One local day of the heatmap, oldest first, zero when the learner was away. */
export type ProgressHeatmapDay = { date:string; attempts:number };
/** First tries per skill, in exam section order; accuracy is null with no first tries. */
export type ProgressSkill = { skill:SkillId; label:string; answered:number; correct:number; accuracy:number|null };
/** A concept to strengthen; `link` opens its My path topic (curriculum topics only). */
export type ProgressWeakConcept = { slug:string; title:string; level:CefrLevel|null; right:number; total:number; accuracy:number; link:string|null };
export type ProgressSummary = {
  range:ProgressRange;
  /** First local day in the range; null for all time. */
  since:string|null;
  today:string;
  time_zone:string;
  level:CefrLevel;
  topics_mastered:number;
  topics_total:number;
  streak:TodayStreak;
  answers:number;
  first_tries:number;
  first_try_correct:number;
  first_try_accuracy:number|null;
  reviews_due:{ total:number; items:number; lessons:number };
  items_learned:number;
  heatmap:ProgressHeatmapDay[];
  skills:ProgressSkill[];
  weak_concepts:ProgressWeakConcept[];
};
/** Playable means LearnLesson can open it: the topic and this subtopic's lesson are both published. Unplayable lessons still list (they open "In preparation") but are never recommended as Up next / Next lesson. */
export type LearnSubtopic = { subtopicId:string; title:string; state:LearnStatus; playable:boolean };
/** examTags: FRA-248 exam relevance tags ("tcf_writing_t2"), published ones only (shared/exam-tags.js). */
export type LearnTopicCard = { slug:string; topicId:string; title:string; description:string; examTags:string[]; subtopicCount:number; doneCount:number; state:LearnStatus; subtopics:LearnSubtopic[] };
/** checkpoint: the level checkpoint (FRA-257), ?level=B1&checkpoint=1. */
export type LearnRoute = { level:CefrLevel; topic?:string; subtopic?:string; checkpoint?:boolean };

// App views (FRA-245 information architecture). Old ids learn, puzzles,
// stories and words are paths now, redirected in src/routing.ts.
export type ViewId = 'mock-exam' | 'exam-reports' | 'home' | 'path' | 'practice' | 'library' | 'play' | 'exam' | 'progress' | 'profile' | 'placement' | 'session' | 'conversation' | 'review' | 'question-types' | 'race' | 'pronunciation-spike';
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
/** One fact in a guide's key-facts strip; every number must appear in the guide's sourced text. */
export type GuideFact = { label: string; value: string };
/** A named person who checked the guide. Leave unset rather than invent one: no reviewer, no "Reviewed by" line. */
export type GuideReviewer = { name: string; credential: string };
export type PublicGuide = {
  path: string;
  title: string;
  description: string;
  /** The h1, phrased as the question the short answer answers. */
  heading: string;
  region: string;
  reviewed: string;
  reviewer?: GuideReviewer;
  answer: GuideParagraph;
  facts: GuideFact[];
  practice: { href: string; label: string; text: string };
  sections: GuideSection[];
  faq: { question: string; answer: GuideParagraph }[];
};
/** FRA-188 persisted mock exam contract. No grades or official scores. */
export type ExamVariant = 'france' | 'quebec' | 'mixed';
export type ExamSectionKey = 'CO' | 'CE' | 'PE' | 'PREP' | 'PO';
export type ExamTask = { id:string; prompt:string; context:string|null; instructions:string|null; audioUrl:string|null; order:number; count:number; task?:string; choices:{key:string;label:string}[] };
export type ExamSession = {
  id:string; paper:string; level:CefrLevel; variant:ExamVariant; identity:'DELF'|'DALF';
  sections:{key:ExamSectionKey;label:string;seconds:number}[];
  sectionIndex:number; oralTaskIndex:number; oralTaskCount:number; status:'ready'|'active'|'between_sections'|'completed';
  deadline:number|null; serverNow:number;
  tasks:Partial<Record<ExamSectionKey,ExamTask[]>>; answers:Record<string,string>;
};
/** One recorded oral segment. recordingId groups the segments of one take (decodable only together, in sequence order); capturedAt (client ms) orders takes. */
export type ExamRecordingChunk = {audio:string;mimeType:string;chunkId:string;recordingId:string;sequence:number;capturedAt:number};
/** A segment kept until the server has it: in memory and, when available, IndexedDB. */
export type PendingExamRecording = ExamRecordingChunk & {id:string;examId:string;taskId:string};
// FRA-192 report DTO. No inferred learner level: upstream rubrics are uncalibrated.
export type ReportCriterion = {
  id: string; label: string; status: 'graded' | 'missing' | 'pending' | 'low_confidence';
  score: number | null; max: number | null; weak: boolean; feedback: string;
  quote?: string; taskLabel?: string; rubricVersion?: string; calibration?: string;
};
export type ReportSection = {
  key: 'CO' | 'CE' | 'PE' | 'PO'; label: string; skill: SkillId;
  status: 'graded' | 'partial' | 'ungraded'; score: number | null; max: number | null;
  criteria: ReportCriterion[];
};
export type ExamReport = {
  sessionId: string; version: number; createdAt: string; identity: string;
  variant: string; targetLevel: CefrLevel; assessedLevel: null; mapping: 'CEFR' | 'CLB';
  disclaimer: string; sections: ReportSection[];
};
export type ExamReportHistory = { reports: ExamReport[] };

// FRA-287: the speaking partner's replies (POST /api/me/conversation/turn).
/** The partner's rewrite of a learner turn that had a clear mistake: the better French and why. */
export type TurnRewrite = { better: string; why: string };
/** One line of the speaking partner's thread, oldest first. */
export type ConversationLine = { role: 'partner' | 'you'; text: string };
/** The partner's reply to one learner turn. */
export type ConversationTurnResponse = {
  reply: string;
  // A natural rewrite of the learner's turn when it had a clear mistake.
  note: TurnRewrite | null;
  // Ids of the scenario's targets the turn used.
  goals_used: string[];
  // Partner replies left today (the daily cap).
  turns_left: number;
  model: string;
};
