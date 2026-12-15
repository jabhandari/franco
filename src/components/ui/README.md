# Franco UI — component library

Single source of truth for shared UI. Everything in this folder is a
reusable, prop-driven component. The design-facing catalog (tokens, status of
every component, planned components) is `docs/design-system.md`; add or remove
its row in the same PR as the component (`npm run lint:ui` checks). Rules:

- **Strict boundary (FRA-21).** Only files inside `src/components/ui/`
  may render native/intrinsic JSX elements (`div`, `span`, `button`, …)
  or use `style={}` props. Everything else in `src/` composes this
  library. Enforced by `npm run lint:ui`
  (`scripts/lint-ui-boundary.mjs`), which parses every
  `src/**/*.{js,jsx,ts,tsx}` file's AST outside `src/components/ui/` and fails
  on any intrinsic element or `style={` prop. (`index.html` is out of
  scope; `React.Fragment` is fine.)
- **No `className` or `style` props on semantic components.**
  Components expose explicit semantic/layout props instead
  (`direction`, `gap`, `variant`, `tone`, `size`, `nowrap`,
  `layout`, …) and own their visual mapping internally. If a treatment
  has no prop yet, add one — do not reach for className. The one
  exception is data-driven values that cannot be expressed as classes
  (e.g. `Meter`'s fill width) — those live *inside* the
  component, never as a caller-supplied style.
- **Primitives may take `className`.** `Box`, `Text`, and `TextInput`
  — and only these three — accept a `className` prop so they can carry
  the app's existing `styles.css` hooks 1:1 when replacing an intrinsic
  element (`<div className="stack">` → `<Box className="stack">`).
  Everything else is passed via props (`as`, `href`, `onClick`,
  `aria-*`, layout props, …). Semantic components keep their fixed
  internal classes.
- **className is ratcheted (FRA-240).** `npm run lint:ui` counts
  `className` attributes per file outside this folder and fails when a
  file goes above `scripts/ui-classname-baseline.json` (new files start
  at 0). When a migration removes some, run
  `npm run lint:ui -- --update-baseline` to lower the baseline; it never
  raises a count.
- **Visual contract = `src/styles.css`.** Components render the same
  classNames the app already used, so adopting them causes no visual
  regressions. Do not invent new visual variants here without a
  matching CSS class.

Import from the barrel:

```jsx
import { Box, Button, Panel, Text } from '../components/ui';
```

## Presenters

Reusable helper logic lives in `src/presenters/` as pure functions (no JSX):

- File naming: `<name>.presenter.js`, with colocated tests in
  `<name>.presenter.test.js` (e.g. `format.presenter.js` +
  `format.presenter.test.js`).
- Only logic used **more than once** goes here. Single-use logic stays in
  its component.
- Every presenter module has test coverage; the `*.presenter.test.js`
  files run as part of `npm test`.
- Presenters never render JSX and never touch the DOM — they compute
  values (labels, states, formatted text, sanitized entries) that
  components consume via props.

## Components

| Component | Props | Renders |
|---|---|---|
| `Box` | `as` (default `div`), `className`, `display`, `direction` (`row`\|`column`), `gap` (`xs`\|`sm`\|`md`\|`lg`\|`xl`, the one shared gap scale), `align`, `justify`, `wrap`, `id`, `role`, `title`, `type`, `disabled`, `onClick`, `onSubmit`, `href`, `target`, `rel`, `viewBox`, `preserveAspectRatio`, `d`, `aria-*` | Structural primitive: the tag given by `as` with the caller's `className`. Layout props map to an inline style owned by the component, computed only when at least one is set — otherwise no `style` attribute renders. No `style` prop, no other arbitrary props (non-`aria-*` extras are dropped). |
| `Page` | `width` (`narrow`\|`wide`), `children` | `section.page-stack` page container; `width` caps the column at the left edge (720 / 1000 px) |
| `SpeakingAnswer` parts | `ExerciseBody` (`kind`), `TaskBrief` (`label`), `ExampleDisclosure` (`summary`), `ResponsePanel` (`title`, `hint`), `AnswerModeRow`, `AnswerSubmit`, `RecordingStage`, `RecordingActions`, `RecordingLive` (`elapsed`, `limit`, `onStop`), `RecordingReview` (`label`, `src`, `action`), `RecordingReviewPanel` (`title`, `text`, `action`), `SpeechResult`, `AnswerComparison` (`label`, `text`), `SpeakingFeedback` (`title`, `wentWell`, `needsWork`, `rewrites`: two cards, What went well and Fix next time) | Speaking, read-aloud and listening exercise blocks; each owns its existing `styles.css` hooks (FRA-272). `Text` gained matching variants: `taskNote`, `quote`, `phrase`, `trayLabel`, `drillTitle`, `drillHint`, `comparisonLabel` |
| `Text` | `variant` (`body`\|`muted`\|`lede`\|`note`), `size` (`sm`), `nowrap`, `as` (default `p`), `className` | Typography. `className` is appended after the variant/size classes so it can carry an existing `styles.css` hook (e.g. `concept-subtitle`, `reveal-word`, `lede-sub`). |
| `TextInput` | `type`, `name`, `value`, `onChange`, `onKeyDown`, `placeholder`, `autoComplete`, `autoFocus`, `required`, `className`, `variant` (`bare`\|`outlined`), `ref`, `aria-*` | Bare `<input>` (no wrapper class) for the places that render an input directly instead of inside `Field`. |
| `PageHeader` | `eyebrow`, `title`, `lede`, `aside`, `avatar` (a name; its initial shows in a lime circle), `titleLang` | `header.v2-page-header` with the text, an optional avatar and an optional aside |
| `Button` | `variant` (`solid` (default)\|`secondary`\|`ghost`\|`link`; deprecated aliases `primary` → `solid` and `text` → `link`, removed once #240 and #241 land), `size` (`sm`\|`md`), `wide`, `active`, `type`, `disabled`, `loading`, `icon`, `iconSize`, `iconPosition`, `onClick`, `href`, `onNavigate`, `ref` | App buttons: `button.v2-button`; `loading` sets `aria-busy`. With `href` it renders `a.v2-button`; with `onNavigate`, plain clicks stay in the app |
| `Panel` | `tone` (`plain` (default)\|`tinted`\|`navy`\|`lime`\|`coral`), `elevation` (`flat`\|`raised`), `size` (`default`\|`hero`), `compact`, `as` | `section.v2-surface` card |
| `SectionHeader` | `title`, `eyebrow`, `meta`, `action` (`{label, href?, onClick?, onNavigate?}`), `level` (2\|3), `size` (`md`\|`sm`), `titleLang`, `id` | v2 section heading row |
| `Tag` | `tone` (`neutral`\|`primary`\|`lime`\|`coral`\|`navy`\|`ember`\|`outline`), `size` (`sm`\|`md`\|`lg`), `icon`, `children` | v2 pill |
| `Callout` | `tone` (`info`\|`warm`\|`neutral`), `icon`, `title`, `children`, `action` | v2 tinted message; static (not a live region) |
| `StatTile` | `label`, `value`, `note`, `size` (`md`\|`lg`), `tone` (`plain`\|`navy`) | v2 stat: label, big display-font number, note |
| `Meter` | `label` (accessible name), `value` (0–100), `valueLabel`, `target`, `targetLabel`, `tone` (`primary`\|`ember`\|`lime`\|`inverse`\|`muted`), `size`, `hideLabel` | v2 bar, `role="meter"`; fill and target positions are owned by the component |
| `SkillEstimate` | `items` (`{id, label, low, high, point?, valueLabel, note?}[]`, low/high/point on the scale or null), `min`/`max` (default 3 = below NCLC 4, to 10), `target`, `targetLabel`, `source` | Per-skill NCLC estimate cells; the "Practice-grade, not official" caption is built in and cannot be removed (FRA-269) |
| `SkillAccuracyList` | `skills` (`{id, label, accuracy}[]`, accuracy 0–1 or null), `emptyLabel` | Accuracy by skill, a `Meter` per skill (FRA-266) |
| `SettingsSection` | `title`, `description`, `children` (`SettingRow`s) | v2 settings group: a section named by its `h2` (FRA-268) |
| `SettingRow` | `label`, `value`, `control`, `status`, `error`, `children` | One setting: label and current value, a control on the right, a polite status line, an error, and an editor below (`children`) (FRA-268) |
| `WeakConceptList` | `concepts` (`{id, title, right, total, tone, href}[]`; tone `warm`\|`neutral`), `onNavigate` | Concepts to strengthen; rows link to their lesson when `href` is set (FRA-266) |
| `IconButton` | `icon`, `label` (required), `variant` (`plain`\|`outline`\|`solid`), `size` (`sm`\|`md`), `href`, `onClick`, `disabled`, `type`, `pressed` | v2 icon-only button (or link with `href`); 44 px at `md` |
| `SegmentedControl` | `label` (group name), `showLabel`, `hint`, `options` (`{value,label,icon?}[]`, 2–4), `value`, `onChange`, `name`, `disabled`, `size` (`sm`\|`md`) | v2 `fieldset` of native radios; arrows move, Space or Enter selects |
| `ChoiceCard` | `title`, `blurb`, `tag` (`{label, tone?}`), `pressed`, `onPress`, `disabled` | v2 selectable card, `aria-pressed` |
| `ChoiceCardGroup` | `label`, `options` (`{value,title,blurb?,tag?}[]`), `value`, `onChange`, `columns` (1\|2\|3), `disabled`, `showLabel`, `lang`, `autoFocus` | Single-select card grid; one Tab stop, arrows select; `showLabel` adds an `h2` that names the group |
| `ChipGroup` | `label`, `options` (`{value,label,icon?}[]`), `multiple`, `value` (one, or a list when `multiple`), `onChange`, `disabled`, `showLabel`, `hint` | v2 chips, `aria-pressed`, 44 px targets; `hint` describes the group |
| `AccentKeys` | `target` (input or textarea ref), `keys`, `disabled` | Insert keys for French characters at the bound input's caret |
| `Tabs` | `options` (`{id,label,count}[]`), `value`, `onChange`, `ariaLabel`, `children` (the panel) | v2 tablist with its tabpanel (FRA-264) |
| `Feedback` | `tone` (`correct`\|`incorrect`\|`info`), `title`, `message`, `revealLabel`, `reveal`, `onRetry`, `retryLabel`, `children` | `div.mcq-feedback` |
| `QuestionSourceImage` | `src` | Source illustration or document for a question |
| `ErrorMessage` | `message` | `p.error-message` |
| `Field` | `label`, `hint`, `action`, + input props | `label.v2-field`, the label above a `v2-input` |
| `Textarea` | `rows`, `code`, + textarea props | `textarea.v2-input.v2-textarea` (`code`: monospace) |
| `EmptyState` | `icon`, `title`, `text`, `action` | `div.empty-state` |
| `LoadingScreen` | `label` | App-shell skeleton for boot (nav, phone bars, a page of cards) |
| `AppNav` | `items` (`{id,label,icon,href,phone}[]`), `activeId`, `onNavigate`, `homeHref`, `user`, `profileHref`, `profileActive`, `theme`, `onToggleTheme`, `onLogout` | v2 sidebar + phone top bar and tab bar |
| `CardGrid` | `min` (`2xs`\|`xs`\|`sm`\|`md`\|`lg`), `list`, `aria-label`, `children` | v2 auto-fit card grid; `list` renders `ol`; 2xs keeps two story covers a row on phones |
| `PlanStep` | `number`, `kicker`, `minutes`, `title`, `description`, `href`, `onNavigate`, `current` | Plan step `li` whose card links to the step |
| `CountdownCard` | `days` (null: no date), `exam`, `target`, `note`, `action` | Navy exam countdown |
| `AgendaRow` | `kicker`, `value`, `title`, `note`, `tone` (`plain`\|`coral`), `action` | Coming-up row; also the Today streak |
| `ContinueLessonCard` | `eyebrow`, `title`, `description`, `progress` (0–100), `progressLabel`, `action`, `secondaryAction` (`{label, href, onNavigate?}`), `aside` | Navy resume-your-path hero |
| `PhraseCard` | `label` (optional), `french`, `english`, `tilted` | Phrase, translation, `SpeakButton` |
| `StoryTeaser` | `heading`, `meta`, `title`, `text`, `action` | Story-of-the-day card |
| `SpeakPrompt` | `heading`, `meta`, `prompt`, `hint`, `focus`, `action` (`{label, href, onNavigate?}`) | Speaking prompt card with a Record link |
| `GlossList` | `items` (`{id, term, gloss}[]`), `listen`, `onRemove`, `aria-label` | Term and gloss rows; listen and remove for the notebook |
| `StoryCard` | `level`, `title`, `titleEn`, `meta`, `done`, `href`, `onNavigate` | Library story: level cover and one link (FRA-264) |
| `ContinueReadingCard` | `eyebrow`, `level`, `title`, `titleEn`, `meta`, `progress` (`{value,label}`), `action` | Resume a story (FRA-264) |
| `NotebookPreview` | `items` (`GlossItem[]`), `action` | Latest three notebook words and a link to the rest (FRA-264) |
| `SkillTile` | `abbr`, `name`, `nameFr`, `blurb`, `count`, `accuracy` (0–100 or null), `accuracyLabel`, `tone` (`listening`\|`reading`\|`writing`\|`speaking`), `href`, `onNavigate` | Practice skill: one link with an accuracy bar (FRA-267) |
| `ScenarioRow` | `title`, `meta`, `href`, `onNavigate` | Speaking scenario link (FRA-267) |
| `SpeakingPartnerCard` | `eyebrow`, `title`, `text`, `scenarios` (`{title, meta, href}[]`), `onNavigate` | Navy card; scenarios in a `ul` (FRA-267) |
| `QuestionTypeChips` | `label`, `items` (`{id, label, count?, href}[]`), `onNavigate` | Pill links in a labelled `ul` (FRA-267) |
| `ReviewCallout` | `title`, `text`, `action` (`{label, href, onNavigate?}` or null) | Due reviews card; no button without `action` (FRA-267) |
| `Pagination` | `page` (zero-based), `pageCount`, `onChange`, `disabled`, `label` | `nav` landmark; `aria-current="page"` on the current page (FRA-267) |
| `GameHero` | `eyebrow`, `status`, `title`, `text`, `run` (`{heading, livesLeft, lives, combo, points, done, total}` or null), `idle`, `rewardsLabel`, `rewards` (`{label, value}[]`), `map` (`{step, label}` or null), `primary`, `secondary`, `confirm` | Expedition hero with the trail map; `section` labelled by its `h2` (FRA-265) |
| `GameCard` | `art` (`{kind:'rush', lives, clock}` or `{kind:'sprint'}`), `eyebrow`, `title`, `text`, `facts`, `children` (settings), `note`, `best` (`{label, value}`), `primary`, `secondary`, `confirm` | Game `article`; actions are `GameAction`s (`{label, onClick, icon?, disabled?}`); `confirm` (`GameConfirm`) replaces them with a prompt that focuses "keep" and hands focus back on close (FRA-265) |
| `BestsStrip` | `label`, `items` (`{label, value, icon}[]`) | Personal bests `dl` (FRA-265) |
| `RaceJoin` | `eyebrow`, `title`, `steps`, `caption`, `create`, `rooms`, `createError`, `code`, `onCodeChange`, `onJoin`, `joining`, `error`, `codeLabel`, `placeholder` | Race card; the join form submits on Enter and ties its `role="alert"` error to the input (FRA-265) |
| `MistakeCard` | `position`, `missedOn`, `note` (`{title, wrong, why}`), `children` (the exercise), `answered`, `nextLabel`, `onNext`, `lesson` (`{label, href, onNavigate?}` or null), `autoFocus` | One mistake in the review; Next is solid once answered, ghost before (FRA-51) |
| `CountList` | `label`, `items` (`{label, count}[]`) | Label and count rows (FRA-51) |
| `ReviewPipeline` | `label`, `steps` (`{label, icon?}[]`) | Review stages as a named `ol`; the last step is accented (FRA-273) |
| `ReviewEntry` | `kicker`, `title`, `titleLang`, `action`, `meta`, `actions`, `children` | Review queue item: an `article` labelled by its `h2`, sections, then the version line and actions (FRA-273) |
| `ReviewQuestionList` | `heading`, `questions` (`{id, prompt, context?, choices, answer}[]`), `lang` (default `fr`) | Question cards with choices and the keyed answer (FRA-273) |
| `ReviewReports` | `reports` (`{id, title, lines, empty}[]`) | AI reviewer verdicts side by side (FRA-273) |
| `ReviewNoteList` | `heading`, `notes` (`{id, title, meta?, lines}[]`) | Accent-ruled notes; with `heading`, a section under an `h3` (FRA-273) |
| `ReviewFixDiff` | `changes` (`{field, before, after}[]`) | `dl` of fields, before and after in `pre` (FRA-273) |
| `OnboardingStep` | `steps` (`{title, hint}[]`), `current`, `eyebrow`, `title`, `lede`, `quote` (`{french, english}`), `exit` (`{label, onClick}`), `children`, `footer` | Full-page onboarding step; focus moves to the question when the step changes |
| `LevelRail` | `levels` (`{level, clb, state, stateLabel, percent, href}[]`), `selected`, `onNavigate`, `note` | Level links; `percent: null` draws no bar; `note` is a caption under the rail (the CLB disclaimer) |
| `TopicList` | `aria-label`, `children` | `ol` of `TopicRow`s |
| `TopicRow` | `slug`, `number`, `title`, `mark` (`done`\|`current`\|`todo`), `tags`, `meta`, `expanded`, `onToggle`, `lessons` (`{id, title, stateLabel, tone, href}[]`), `onNavigate` | Topic `li`; ids `topic-<slug>` and `toggle-<slug>` |
| `UpNextCard` | `title`, `line`, `action` (`{label, href, onNavigate?}`), `eyebrow` | Navy next-lesson card |
| `SplitLayout` | `main`, `aside`, `asideLabel`, `lead` | Main column + labelled aside; `lead` first when stacked |
| `LessonPlayer` | `meta`, `title`, `steps` (`LessonStepperItem[]`, optional), `progress` (`{label, done, total}`: a `Meter` in place of the stepper, for the level checkpoint), `eyebrow`, `heading`, `focusKey`, `count` (`{index, total, noun?}`), `onExit`, `exitLabel`, `onBack`, `backLabel`, `next` (`{label, onClick, kind?}` or null; kind `retry` shows Try again), `nextNote`, `nextFocusKey`, `aside`, `asideLabel`, `result`, `children` | Lesson focus mode. The heading takes focus when `focusKey` changes; Continue takes focus when `nextFocusKey` changes (Enter checks, Enter continues); Esc calls `onExit`. `result` (a `LessonResult`) replaces the step, its actions and side column |
| `LessonStepper` | `steps` (`{id, label, state, detail?}[]`), `variant` (`bar`\|`outline`), `heading` | `ol` with `aria-current="step"`; outline is a headed numbered list |
| `TypedAnswer` | `label`, `value`, `onChange`, `onCheck`, `state` (`idle`\|`correct`\|`incorrect`), `placeholder`, `checkLabel`, `hint` | `form.v2-typed-answer`; `AccentKeys` with the lesson letter set (no guillemets) |
| `QuestionPrompt` | `text`, `lang` (`fr`\|`en`\|null), `meaning` | Tinted prompt; `SpeakButton` for French, blanks read as a pause |
| `GlossedPassage` | `text`, `translation`, `glosses` (`{text, lemma, gloss}[]`), `lookup` (`word => Promise<string>`) | Words are buttons (one tab stop, arrow keys between them); a tap shows the note in a polite live panel; lesson glosses highlight and open on focus; `lookup` runs on a tap only; Listen and Translate |
| `WordBank` | `tokens`, `placed` (indexes in sentence order), `onPlace`, `onRemove`, `onCheck?`, `state` (`idle`\|`correct`\|`incorrect`), `hint` | Composes `WordToken` and `TokenTray`; focus follows each move and returns to the bank after Try again |
| `WatchOut` | `wrong`, `right`, `why`, `title` | Common mistake card; without a pair, the advice alone; `wrong` alone is the learner's struck answer (FRA-51) |
| `LessonResult` | `eyebrow`, `title`, `line`, `scores` (`{label, value, note?}[]`), `schedule` (node, optional: without it the list takes the full width, in columns), `topic` (`{title, count, lessons: {id, title, state, stateLabel?}[]}`; state `done`, `current`, `skipped` (marked done by a checkpoint), `next`, `todo`), `next` (`{label, onClick}` or null), `back`, `note` | Lesson results; the heading takes focus on open. Without `next`, Back is the primary action |
| `ReviewTimeline` | `title`, `lede`, `items` (`{label, detail, state}[]`; state `done`, `next`, `later`), `children` | Review schedule; the next review is `aria-current`. `children` (a status) shows in place of the dots while `items` is empty |
| `NavButton` | `icon`, `label`, `href`, `active`, `onNavigate`, `variant` (`sidebar`\|`tab`) | v2 nav link; plain clicks navigate in-app, modified clicks open normally |
| `UserMenu` | `name`, `level`, `href`, `active`, `onOpen` | v2 profile row link |
| `StreakHeatmap` | `days`, `today`, `from`, `size` (`md`\|`lg`) | GitHub-style activity heatmap (FRA-44). `from` blanks days before a range start and sizes the grid to reach it (Progress, FRA-266); `lg` is the Progress card (16 px cells) |
| `Toolbar` | `meta`, `actions` | `div.v2-toolbar`: meta text, then the actions |
| `CollapsibleSection` | `title`, `badge`, `defaultOpen`, `children`; deprecated no-op `variant="v2"`, removed once #236 lands | `details.v2-disclosure` |
| `AudioPlayer` | `src`, `transcript` | `div.audio-player` |
| `ReadingPassage` | `title`, `text` | `div.reading-passage` |
| `RubricBox` | `title`, `items` (nodes) | `div.rubric-box` |
| `WordToken` | `placed`, `disabled`, `label`, `lang`, `onClick`, `onSwipe` | `button.word-token` |
| `TokenTray` | `variant` (`answer`\|`bank`), `label`, `emptyHint` | Token drop zones (`role="group"`, named by `label`) |
| `ExerciseShell` | `eyebrow`, `answered` (`correct`\|`wrong`\|null), `variant` (`default`\|`pronunciation`) | `article.exercise-preview.mcq-card.v2-exercise`; `pronunciation` adds the listen-and-repeat layout |
| `ExerciseEyebrow` | `level`, `kind` | `level · kind` kicker |
| `OptionList` | `options` (`{key,label}[]`), `selectedKey`, `answered`, `correct`, `disabled`, `onSelect` | `div.mcq-options` |
| `AnswerForm` | `rows`, `value`, `onChange`, `placeholder`, `disabled`, `submitDisabled`, `hideSubmit`, `submitLabel`, `submitting`, `submittingLabel`, `onSubmit` | `form` + `Textarea` + submit `Button` |
| `ReportButton` | `itemId`, `token` | Report-a-problem toggle + form |
| `RichText` | `text`, `as` (`p`\|`span`\|`strong`) | Authored lesson text with `**bold**` and `*italic*` only; unbalanced markers render as plain text |
| `LessonObjectives` | `items` | `section.v2-objectives`: "By the end of this lesson…" on a tint, a tick per objective |
| `ConceptBlocks` | `blocks` (`TextbookConceptBlock[]`) | `div.v2-concepts`: paragraphs, lists and scrollable `table.v2-concepts__table` in order |
| `WorkedExample` | `task`, `steps`, `result`, `note` | `div.v2-worked-example`: task, numbered steps, result, optional takeaway note |
| `SelfCheck` | `items` (`{prompt,answer}[]`), `instructions` | `div.v2-self-check`: numbered questions, each answer in a closed `details` the learner opens; not scored |
| `ListeningScript` | `lines` (`{speaker?,text}[]`), `transcriptOpen` | `div.v2-listening-script`: plays the whole script with browser speech (`ReadAloud`), transcript hidden until asked (open from the start in the review studio), each line replayable (`SpeakButton`) |

A textbook lesson's notes use `Callout` (`info` for the TEF Canada link, `neutral` for the Canadian note) and its pitfalls use `WatchOut` (`why` takes rich text, `points` lists the smaller traps).

`InlineLink` takes `href` and `children`; it renders an underlined navigation link with theme-aware text contrast.

## Request and loading states

Use `PageSkeleton` for every content load (FRA-299): `layout` is
cards/list/topics/levels/skills/recommendations for panels, `rows` for a list
inside a panel, `chips` for a chip wrap; `count` sets how many. It takes a
loading `label`, reserves space, hides decorative shapes, and exposes
`aria-busy`. There is no spinner for content: boot uses `LoadingScreen`, the
shell-shaped skeleton. A list that loads after its panel (notebook, hosted
rooms) keeps a loaded flag, so an empty list is never shown as "nothing yet"
before the first answer.

`useApiResource` exposes idle/loading/success-empty/success-data/refreshing/error,
`retry`/`refetch`, optional initial data for cached parent snapshots, and `slow` after ten seconds. Requests time out after thirty
seconds; stale responses are ignored. Data survives refresh failure; changing
credentials clears it. `RequestStatus` announces updating, slow requests or
errors and offers keyboard-focusable Retry. Keep existing content mounted
during refresh. Use `ActionStatus` for short saving actions and disable only
the affected controls. Skeleton bars pulse softly; reduced motion stops the pulse
and removes transitions and smooth scrolling.

My path (`path.presenter`) hides completion counters, level bars and lesson
states while progress is pending or unavailable; an unverified progress
request must never read as zero completed.
