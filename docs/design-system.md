# Franco design system — catalog

This is the one reference for designing Franco screens. Every design composes
the components listed here, and every component here maps 1:1 to code in
`src/components/ui/`. Props and the code contract live in
`src/components/ui/README.md`. Designs live on the Claude Design canvas
("Franco redesign"); its **Component library** page renders the components
below under the same names, the tokens with their dark values, and a keep /
build / delete board generated from this file.

`npm run lint:ui` keeps this file honest: it fails when a barrel export has no
row here, or when a `live`/`deprecated` row names something the barrel no
longer exports (`scripts/check-ui-catalog.mjs`).

## How to use it

- **Designing.** Build every region of a board from a catalog component and
  tag it `data-component="Name"` so tickets can be read off the board. Need
  something the catalog lacks? Prefer a new prop or variant on an existing
  component. Otherwise propose a new component: add a `planned` row (name,
  purpose, the ticket that builds it).
- **Building.** A PR that adds a component adds or flips its row to `live`.
  A PR that leaves a component with no callers deletes the component, its CSS
  and its row. Never style from the caller (FRA-16).
- **Statuses.** `live` = exported and used. `deprecated` = exported but
  unused or superseded; delete in the ticket named. `planned` = designed, not
  built yet. `build-only` = rendered by the static public-site build, not
  exported from the barrel.

## Tokens

The v2 set below is live in `src/styles.css` `:root` (FRA-241). New and
migrated components use only these. Older rules still use the palette
tokens (`--palette-*`) and the ad hoc `--text-9` … `--text-50` sizes; the
`--legacy-color-*` tokens are gone (FRA-320). `scripts/test-design-tokens.mjs` checks
this table against the stylesheet. Dark theme overrides stay
paint-only: the Dark column changes colours only, and every text colour keeps
4.5:1 contrast on its dark surface.

| Token (v2) | Value | Dark | Use |
| --- | --- | --- | --- |
| `--color-primary` | `#2747D9` | `#8EA2FF` text; filled buttons keep `#2747D9` | Primary actions, links, selection |
| `--color-primary-strong` | `#1A33A8` | `#B4C2FF` | Hover/pressed primary |
| `--color-ink` | `#101828` | `#E7EBF3` | Body text |
| `--color-navy` | `#101B3D` | `#F3F5FA` text; navy surfaces `#050913` | Headings, dark surfaces, selected chips |
| `--color-slate` | `#475467` | `#A8B2C5` | Secondary text |
| `--color-muted` | `#667085` | `#8C96AB` | Tertiary text, captions |
| `--color-line` | `#E3E6EB` | `#26324A` | Card borders, dividers |
| `--color-line-strong` | `#D0D5DD` | `#3A4763` | Inputs, unselected chips |
| `--color-surface` | `#FFFFFF` | `#131C2E` | Cards |
| `--color-surface-subtle` | `#F5F6F8` | `#0B1220` | Page background, wells |
| `--color-tint` | `#EEF2FF` | `#1A2452` | Selected card fill, info wash |
| `--color-lime` | `#E4FF7A` | same | Highlight, streak, "new" accents |
| `--color-coral` | `#FF8A6B` | same | Games, warm accents |
| `--color-coral-soft` | `#FFF4F0` | `#2B1A15` | Coral wash |
| `--color-ember` | `#C2410C` | `#FF9466` | Warnings, "watch out" |
| `--color-primary-fill` | `#2747D9` | same | Filled primary buttons, selected fills that stay blue in dark |
| `--color-navy-surface` | `#101B3D` | `#050913` | Navy hero surfaces (countdown, up next, sidebar) |
| `--color-primary-fill-strong` | `#1A33A8` | same | Hover on filled primary buttons |
| `--color-on-fill` | `#FFFFFF` | same | Text and icons on primary fills and navy surfaces |
| `--shadow-raised` | soft 2-layer shadow | deeper, darker | `Panel elevation="raised"` |
| `--font-display` | Bricolage Grotesque (variable, 200–800) | same | Headings, numbers, hero type |
| `--font-body` | Inter (variable, 100–900) | same | Everything else |
| `--radius-sm` / `-md` / `-lg` / `-pill` | 10 / 12 / 14 / 999 px | same | Inputs / cards / hero cards / chips |
| `--text-xs` `-sm` `-md` `-base` `-lg` `-xl` `-2xl` `-3xl` | 12, 13, 14, 15, 18, 22, 28, 34 px | same | Type scale (no other sizes) |
| `--text-display` | `clamp(40px, 6vw, 76px)` | same | Public-page hero headlines only (landing hero and closing line). Never in the app |
| Gap scale | `xs` `sm` `md` `lg` `xl` | same | `Box` `gap` prop; never raw px |

Fonts are self-hosted in `src/assets/fonts/` (Latin and Latin Extended subsets, OFL licenses alongside). Public pages strip the `@font-face` rules from their inline CSS, so they make no font requests.

## Components

| Component | Status | Use for | Redesign plan |
| --- | --- | --- | --- |
| `Box` | live | Structural primitive; carries legacy CSS hooks via `className` | Keep. New screens use semantic components instead of `className` |
| `Text` | live | Typography variants | Keep; map variants to v2 type scale |
| `TextInput` | live | Bare input; `variant="outlined"` is the v2 bordered input; `ref` for bound controls such as `AccentKeys` | Keep |
| `Page` | live | Page container; `width` (`narrow` 720 px, `wide` 1000 px) caps the column and centres it (FRA-286) | Keep; `width` FRA-272 (Question types, Conversation) |
| `PageHeader` | live | Eyebrow + h1 + lede in a header element, with an `aside` (countdown, status pills) that wraps below on narrow screens; `avatar` shows the learner's initial (Profile); `titleLang` for a French title | Live (FRA-254; avatar FRA-268; titleLang FRA-271). The legacy look and `variant` prop are gone (FRA-320) |
| `Button` | live | All buttons: `solid` (primary, the default), `secondary`, `ghost`, `link`; sizes `sm`, `md`; `wide`, `active`, `loading`. With `href` it renders a link (`onNavigate` keeps plain clicks in the app); `ref` reaches the button (the lesson player focuses Continue) | Live (FRA-243). FRA-320 deleted the legacy variants; `primary` and `text` remain only as deprecated aliases of `solid` and `link` until the open branches that pass them land |
| `Panel` | live | Card surface: `tone` (plain by default, tinted, navy, lime, coral), `elevation` (flat, raised), `size` (default, hero), `compact` | Live (FRA-243). Decision: extend `Panel`, no separate `Surface`. The legacy look and `layout` are gone (FRA-320) |
| `Tabs` | live | Underlined tablist with its panel (`children`), arrow keys and Home/End, optional `count` per tab | Live (FRA-264, Library; question types). The section, library, roadmap and learnSkill rows are gone (FRA-320) |
| `AnswerModePicker` | live | Type vs speak answer mode | Rebuilt on `SegmentedControl` (FRA-244) |
| `Feedback` | live | Correct/incorrect feedback block; `action` puts a next step beside the message (a game's Next question). v2 paint inside every exercise card and the lesson player | Live (FRA-285); lesson steps and game screens (FRA-276) reuse |
| `FlamePop` | live | Small flame that pops in on the `StreakToast` when the day's first answer lights the streak; `size` sm/lg | FRA-292 (from FRA-238); static under reduced motion |
| `StreakToast` | live | Non-blocking "Day N" note when an answer lights the day; optional milestone/freeze `note` | FRA-292 |
| `StreakCelebration` | live | Week Builder pop-up on the first whole finish of the day: headline, Mon–Sun chain, freeze line, confetti | FRA-292 (from FRA-237); modal with focus trap |
| `ErrorMessage` | live | Inline error | Keep |
| `SuccessMessage` | live | Inline success | Keep |
| `Field` | live | Labelled input: label above a v2 input; `hint` under the input and an `action` at the end of the label row ("Forgot password?") | Live (FRA-268; hint and action FRA-271). The legacy icon field is gone (FRA-320) |
| `FieldRow` | live | v2 fields side by side, stacking below two 160 px columns (first and last name) | Live (FRA-271, Auth) |
| `Textarea` | live | Multi-line answer box in the v2 input look; `code` for monospace JSON | Live (FRA-273). The legacy `free-text-input` look is gone (FRA-320) |
| `RecordingPlayback` | live | Play back a recording | Keep |
| `EmptyState` | live | Empty lists | Restyle |
| `LoadingScreen` | live | Boot skeleton: the app shell's shape (nav, phone bars, a page of cards) while the session and profile load | Rebuilt as a shell skeleton (FRA-299) |
| `NavButton` | live | Nav link for the sidebar and phone tab bar (`variant`: sidebar, tab); real link with `aria-current` | Restyled v2 (FRA-245) |
| `UserMenu` | live | Profile row (avatar only on phones); real link | Restyled v2 (FRA-245) |
| `StreakHeatmap` | live | Activity heatmap. `from` blanks days before a range start and sizes the grid to reach it; `size="lg"` is the Progress card (16 px cells, neutral empty days) | Keep; Progress (FRA-266). Profile dropped it (FRA-268) |
| `Toolbar` | live | Meta line with trailing actions (the review session's count and Reset all) | Live; v2 look (FRA-320) |
| `CollapsibleSection` | live | Disclosure: a bordered `details` with a chevron, its body spaced below the summary | Live (FRA-273). The legacy `content-module` look is gone (FRA-320) |
| `AudioPlayer` | live | Audio with transcript; `compact` is one Play/Pause button with a `label` for a short clip inside another block (FRA-286: Listen to yourself in a chat bubble) | Keep |
| `ClipPlayer` | live | Short clip | Keep |
| `SpeakButton` | live | TTS for a phrase; `label` ("Listen") makes it a labelled button for a passage | Keep; lesson examples and `GlossedPassage` use it |
| `StoryPassage` | live | A story to read: the read-aloud control (play, pause, resume; "Sentence 2 of 9") over the French text, the sentence being read highlighted | Live (FRA-282, Library reader); replaces the bare `ReadAloud` export |
| `ReadingPassage` | live | Passage block | Lessons use `GlossedPassage` since FRA-255; exercises still use it |
| `QuestionSourceImage` | live | Question illustration | Keep |
| `RubricBox` | live | Writing rubric | Keep |
| `WordToken` | live | Word-order token; optional `label` and `lang` | Keep; `WordBank` composes it |
| `TokenTray` | live | Token drop zone, a labelled group | Keep; `WordBank` composes it |
| `ExerciseEyebrow` | live | Level · kind kicker | Keep |
| `ExerciseShell` | live | Exercise card. Every card has the v2 look (card, options, feedback, passages, word tiles, recorder) on every page; `variant="pronunciation"` adds the listen-and-repeat layout | Live (FRA-285); v2 variant FRA-282 |
| `OptionList` | live | Multiple-choice options: rows with letter keys and a right/wrong state; two columns on the Practice question and mistake cards | Keep (v2 paint FRA-285); Quick check step reuses |
| `AnswerForm` | live | Typed answer + submit | Keep; `TypedAnswer` adds accent keys |
| `ExerciseBody` | live | Inside of a speaking, read-aloud or listening card (`kind`: freeform, readAloud, pronunciation) | FRA-272; v2 paint from the card (FRA-285) |
| `TaskBrief` | live | "Your brief" label with the context and instructions | FRA-272 |
| `ExampleDisclosure` | live | Collapsed model answer (`summary`) | FRA-272 |
| `ResponsePanel` | live | Answer area: heading, hint, then picker, input and submit | FRA-272 |
| `AnswerModeRow` | live | Row holding the type-or-speak picker | FRA-272 |
| `AnswerSubmit` | live | Row holding an exercise's submit button | FRA-272 |
| `RecordingStage` | live | Recording controls: start, live timer, playback, retry | FRA-272 |
| `RecordingActions` | live | Buttons beside a finished recording | FRA-272 |
| `RecordingLive` | live | Running recording: elapsed time of `limit` seconds and a stop button | FRA-272 |
| `RecordingReview` | live | Player under a label; `action` sits beside it | FRA-272 |
| `RecordingReviewPanel` | live | Finished recording with heading, advice, retry `action`; `children` is the playback | FRA-272 |
| `SpeechResult` | live | What the speech service heard (polite live region) | FRA-272 |
| `AnswerComparison` | live | The words in the audio, after a listening answer | FRA-272 |
| `SpeakingFeedback` | live | AI feedback in two cards, What went well and Fix next time, each point with the learner's quote; `rewrites` (what was said, struck through, the better French and why) under Fix next time; optional `title` names the region | FRA-272; Free text and the conversation review (FRA-288); Conversation shows it as `TurnNote` (FRA-286). One look since FRA-320 |
| `ReportButton` | live | Report a problem | Keep |
| `LanguageTools` | live | Translator + notebook tools | Keep |
| `ExpeditionMap` | live | Expedition run map | Keep for the run screen; renders its encounter slot only when a child renders (FRA-276) |
| `ExpeditionFork` | live | The fork sheet under the expedition map: easy / hard / camp route cards (art, eyebrow, title, reward line) and the hard route's double-or-nothing toggle (`aria-pressed`) | Live (FRA-276) |
| `TrailProvisions` | live | An expedition run's provisions: Loupe (50/50) and Dico (hint) buttons with counts, Seconde chance as passive status; one labelled group | Live (FRA-276) |
| `CheckRow` | live | Checked row; also the lesson's realistic-use rubric (replaced `Checklist`, deleted in FRA-253) | Keep |
| `StoryCoverImage` | live | The story's illustrated cover in the reader header: the shared story cover at `art` size (`storyId` picks `public/stories/<id>.webp`; the level colour shows until the art loads, and stays when there is none) | Live (FRA-282, Library reader) |
| `RaceInviteCode` | live | Race invite QR code in the lobby on a light ground (both themes), with the private link under it, selectable | Keep for the race lobby (FRA-276); `RaceJoin` joins by typed code instead |
| `RaceLineup` | live | The race lobby's five seats: initial, role (You, Host, Player 3), name and a line; open seats dashed | Live (FRA-276) |
| `RaceStandings` | live | Race board, one row per player: initial (a trophy for winners), role, name, progress line and points; yours tinted. Live standings and final standings | Live (FRA-276) |
| `PronunciationSpikePanel` | live | Pronunciation spike | Keep (spike route) |
| `PronunciationComparison` | live | Pronunciation compare | Keep |
| `DialectPicker` | live | France / Québec / Both. `label` and `hint` rename it (My path: "Accent") | Rebuilt on `SegmentedControl` (FRA-244); label and hint props (FRA-252); `bare` hides both inside a `SettingRow` (FRA-268) |
| `PageSkeleton` | live | The one content loading state. `layout`: cards, list, topics, levels, skills, recommendations; `rows` (lists inside a panel), `chips` (chip wraps). v2 surfaces and a soft pulse | v2 paint, `rows` and `chips` layouts; replaces `LoadingSpinner`, deleted (FRA-299) |
| `RequestStatus` | live | Slow/error/retry status | Keep |
| `ActionStatus` | live | Short in-place action (saving, checking): small spinner and label | Own `action-status` class (FRA-299) |
| `GuidePage` | build-only | Public exam guide (static build): question h1, review line, short answer with key facts, sourced sections, FAQ, sidebar with contents, practice CTA and related guides | Template v2 (FRA-279); breadcrumb and `/guides` link from SEO Phase 1 (FRA-270) |
| `GuidesIndexPage` | build-only | The `/guides` hub (static build): short answer, then every guide with its description and check date | SEO Phase 1 (FRA-270); guide template v2 (FRA-279) |
| `LegalPage` | build-only | Public legal page (static build): `/privacy` and `/terms`: breadcrumb, h1, last-updated line, intro, plain sections with optional bullet lists; text in `src/content/legal.ts` | Added for Google OAuth app publishing |
| `PublicHeader` | build-only | Static public header: brand, nav (Exam guides; Grammar links to `/grammar` once reviewed grammar pages are published, else to the landing's path section; Stories points at the landing section), Log in, Start free | FRA-279; the landing uses it too (FRA-278); `current="grammar"` and the Grammar link FRA-280 |
| `PublicBreadcrumb` | build-only | Static breadcrumb trail; names match the page's BreadcrumbList JSON-LD | FRA-279 |
| `PublicFooter` | build-only | Static navy footer: brand line, optional `columns` of links (the landing's guide links) and the page family's independence disclaimer | FRA-279; `columns` FRA-278 |
| `ShortAnswer` | build-only | AEO answer-first block (static): "The short answer" panel, optional `facts` | Guides and hub (FRA-279); grammar pages (FRA-280/281) |
| `KeyFacts` | build-only | Fact strip (static): label and value tiles, each number restating sourced text | Guides (FRA-279) |
| `LandingPage` | build-only | Public landing (static build): hero, script-free "Try one now" question, two paths, What's inside, guide links, FAQ (FAQPage JSON-LD in `index.html`) | Redesigned in FRA-278 |
| `TryQuestion` | build-only | One script-free question for public pages: radio options, CSS `:has()` reveals the answer and right/wrong feedback. `headingStyle` `sticker` (raised card, lime label) or `inline` (bordered, heading row and note); optional `blank` gap that fills on answer; `columns` 1 or 2; `lang` / `optionsLang` | Landing "Try one now" (FRA-278); grammar "Try it" (FRA-280) |
| `GrammarTopicPage` | build-only | Public grammar topic (static build): breadcrumb, level/topic/lesson chips, h1, byline, short answer with an example, "When do you use it?" table, examples, `TryQuestion`, common mistakes, previous/next pager; aside with the topic's lessons (into `/app/path`) and the level's topics | FRA-280 (B1 pilot); all levels FRA-281 |
| `GrammarLevelPage` | build-only | `/grammar/<level>` hub (static build): short answer, then each published topic with its position, outcome and lesson count | FRA-280 |
| `GrammarHubPage` | build-only | `/grammar` hub (static build): short answer, then each level with published topics and every topic link | FRA-280 |
| `SectionHeader` | live | Section title, eyebrow, meta line, trailing action. `size="sm"`: quiet label-size heading. `titleLang` marks a French title | Live (FRA-243) |
| `Tag` | live | Small pill: level, status, exam, "new" (`tone`, `size`, `icon`). `tone="outline"` + `size="lg"`: the 40 px status pill (Today streak and minutes) | Live (FRA-243); replaces the deleted Badge and Chip. Outline and lg added in FRA-254 |
| `Callout` | live | Tinted message with icon, title and action (`tone`: info, warm, neutral) | Live (FRA-243); replaces the deleted Banner |
| `StatTile` | live | Label + big number + note. `tone="navy"` for the lead tile of a row; `tone="alert"` for a value running out (a game's last seconds) | Live (FRA-243; navy FRA-266) |
| `Meter` | live | Thin bar with label, value and optional target marker (`role="meter"`). `tone="inverse"` for navy surfaces, `tone="muted"` for nothing measured yet | Live (FRA-243; muted FRA-266). Standalone, not built on the legacy `ProgressBar` it replaces |
| `IconButton` | live | Icon-only button or link with a required label (`plain`, `outline`, `solid`) | Live (FRA-243) |
| `SegmentedControl` | live | 2–6 exclusive options (accent, theme, range, minutes, lives, answer mode, the CEFR level on a skill page). Native radios in a fieldset | Live (FRA-244); six levels on the Practice skill page (FRA-284) |
| `ChoiceCard` | live | Large selectable card: title, blurb, tag under the blurb, a check when selected; `aria-pressed` | Live (FRA-244); tag placement and check from the onboarding board (FRA-250) |
| `ChoiceCardGroup` | live | Single-select group of ChoiceCards; one Tab stop, arrows select. `showLabel` shows the label as a heading; `lang` marks French titles; `autoFocus` for the next quiz question. Follow-up content is the caller's layout | Live (FRA-244); onboarding goals and placement answers (FRA-250) |
| `ChipGroup` | live | Single- or multi-select chips, 44 px targets, `aria-pressed`. `showLabel` and `hint` for a labelled follow-up row | Live (FRA-244); onboarding timing and daily time (FRA-250) |
| `AccentKeys` | live | é è ê à ç ô û î ï ë œ « » insert keys; insert at the bound input's caret and keep its focus | Live (FRA-244) |
| `AppNav` | live | Sidebar (brand, nav, theme, log out, profile) + phone top bar and tab bar, from the nav config in `navigation.presenter` | Live (FRA-245); replaces `Brand` (deleted) |
| `AppShell` | live | The signed-in frame: nav, language tools and the page column; hides the nav in the lesson player | Live (FRA-282, app shell) |
| `AppMain` | live | The page column inside `AppShell`: the one `main`, broad layout width | Live (FRA-282, app shell) |
| `CardGrid` | live | Responsive grid of cards (`min` column width 2xs/xs/sm/md/lg; xs for stat tiles, 2xs for story covers, two a row on phones); `list` renders an ordered list; `stretch` (2xs) lets a short row share the full width | Live (FRA-254; xs FRA-266; 2xs FRA-264; stretch FRA-290) |
| `PlanStep` | live | Numbered plan step: why, minutes, title, line; the whole card links to the step. Inside `CardGrid list` | Live (FRA-254, Today exam); replaces `ActionTile` |
| `CountdownCard` | live | Days to the exam in a ring, exam, target, note | Live (FRA-254, Today exam) |
| `AgendaRow` | live | Date-style column + title, note, action: "Coming up this week" rows and the Today streak | Live (FRA-254); with `Tag` outline pills it replaces `StreakCard` |
| `ContinueLessonCard` | live | Navy hero: eyebrow, title, optional progress, optional main + secondary links, optional aside. Resumes the path; the Exam hub's next full mock | Live (FRA-254, Today everyday) |
| `PhraseCard` | live | French phrase + translation + listen button; `label` optional; `example` adds a sentence and its translation (words of the day); `layout="stacked"` puts the label and listen button on one row above a full-width phrase, for narrow cards | Live (FRA-254, Today everyday; Library words use `stacked`); lesson examples (FRA-253) |
| `StoryTeaser` | live | Story of the day: illustrated cover (`storyId`, `level`, French `title`, English `titleEn` under it), one line, link | Live (FRA-254, Today everyday) |
| `SpeakPrompt` | live | Say-it-out-loud prompt, hint, focus tag and a Record link | Live (FRA-254, Today everyday) |
| `GlossList` | live | French terms with English glosses, one per row. `listen` adds a listen button, `onRemove` a remove button (the notebook), an item's `result` a right/missed mark (a race's question review) | Live (FRA-254, words of the day); listen and remove for the Library notebook (FRA-264) |
| `ExamRecorder` | live | Record/stop button for a spoken mock-exam answer, with a status line | Live (FRA-188, mock exam oral tasks; PR #157) |
| `InlineLink` | live | Underlined text link inside a sentence | Live (FRA-192, exam reports; PR #160) |
| `OnboardingStep` | live | Full-page step: navy rail (brand, steps, French line, log out) beside eyebrow, question, body and footer. No steps for a single question | Live (FRA-250, onboarding and the one-time goal prompt) |
| `LevelRail` | live | CEFR levels A1–C2 as links: CLB label with an "approximate" note under the rail, state (done, You are here, ahead), a progress bar once progress is known. One swipeable row on phones | Live (FRA-252, My path); replaces `LearnLevelPills` |
| `TopicList` | live | Ordered list of `TopicRow`s joined by the path line | Live (FRA-252, My path) |
| `TopicRow` | live | Topic on the path: mark, title that expands it, exam badges (FRA-248 data), meta, then its subtopic lessons with state | Live (FRA-252, My path); replaces `LearnTopic` |
| `UpNextCard` | live | Navy side card: the next lesson, its topic, position and minutes, Start/Continue link | Live (FRA-252, My path); replaces `LearnJumpBack` |
| `SplitLayout` | live | Wide main column + narrow labelled aside. Optional `lead` tops the side column on desktop and comes first when stacked (phones) | Live (FRA-252, My path) |
| `SkillEstimate` | live | Per-skill NCLC estimate: a row of level cells (below 4, then 4–10) per skill with the estimated range filled, the learner's target outlined, and a note on sample size and confidence. Always prints "Practice-grade, not official" (and an optional `source` line) under the bars | Live (FRA-269): Today exam ("Where you stand") and the Exam hub. Today falls back to the accuracy-based focus copy when there is no estimate (DELF/DALF goals) |
| `LessonPlayer` | live | One lesson step per screen in a focus mode (no app nav): close and title, `LessonStepper`, step eyebrow and question dots, a focusable heading, Back and Continue (sticky on phones; a `retry` action shows Try again), optional side column; Esc exits. `result` replaces the step with the lesson's results. `progress` puts a `Meter` ("12 of 36") in place of the stepper, for the level checkpoint | Live (FRA-253; results FRA-256; checkpoint FRA-257) |
| `LessonStepper` | live | Learn · Quick check · Your turn · Read · Master it with done, current and to-do states. `bar` in the player header (labels hide on phones); `outline` lists them with details in the side column | Live (FRA-253); replaces `Checklist` |
| `TypedAnswer` | live | Typed French answer: input, Check, `AccentKeys` bound to the input; locks and colours once checked | Live (FRA-253) |
| `QuestionPrompt` | live | The sentence a lesson question asks about, large on a tint; French gets a listen button, an English meaning shows under it | Live (FRA-253) |
| `GlossedPassage` | live | A passage whose words are buttons: a tap shows the word's note (a lesson gloss, else a quick translation) in a live panel beside it; lesson glosses are highlighted and open on focus; arrow keys move between words; Listen and Translate | Live (FRA-255) |
| `WordBank` | live | Build a sentence from `WordToken`s in two `TokenTray`s; focus follows each move; optional Check for banks with extra words; locks and colours once checked | Live (FRA-255) |
| `WatchOut` | live | Common mistake: wrong → right + why, or the advice alone; `points` lists smaller traps (a textbook lesson's Common pitfall); a `wrong` alone is the learner's own answer, struck (the mistake review's "Last time") | Live (FRA-255); mistake review (FRA-51); grammar pages reuse it (M4) |
| `SourceCredit` | live | Credit line for adapted content: source, author, licence, then a Source link | Live (FRA-282, lesson attribution) |
| `LessonResult` | live | End of a lesson: navy hero (eyebrow, title, outcome), a `StatTile` per step with questions, a schedule slot, the topic's lessons with this one "Just now", then Next lesson, Back to My path and the next lesson's minutes. The level checkpoint's results reuse it with no schedule: its topics take the full width in two columns, `skipped` rows ticked like done ones | Live (FRA-256; checkpoint FRA-257), in `LessonPlayer`'s `result` |
| `ReviewTimeline` | live | A lesson's 1/3/7/14/30-day reviews as dots on a line (done ticked, the next with its date, later gaps); a column on phones; a status slot while it saves | Live (FRA-256, lesson results); Progress can reuse it |
| `SkillTile` | live | A skill as one link: exam badge (CO, CE, EE, EO), question count at a level, English and French names, a line on what it trains, an accuracy bar ("62% correct", "Not started") | Live (FRA-267, Practice); replaces `SkillCard` |
| `ScenarioRow` | live | Speaking scenario link with its level and time, on the navy card | Live (FRA-267, Practice); Conversation can reuse it (FRA-272) |
| `SpeakingPartnerCard` | live | Navy speaking partner card: eyebrow, title and line on the left, `ScenarioRow`s on the right; stacks on phones | Live (FRA-267, Practice) |
| `QuestionTypeChips` | live | Question formats as pill links with their counts; each opens practice filtered to that format | Live (FRA-267, Practice) |
| `ReviewCallout` | live | Due reviews: title, the count line and one button into them; no button when none are due | Live (FRA-267, Practice); opens the mistake review (FRA-51) |
| `Pagination` | live | Previous, five page numbers around the current one, Next, "Page 2 of 9"; 44 px targets; nothing for one page | Live (FRA-267, Practice questions) |
| `ContinueReadingCard` | live | Resume a story: illustrated cover (`storyId`), eyebrow, title, meta, questions meter, one button into the reader | Live (FRA-264, Library) |
| `StoryCard` | live | Story in the Library grid: illustrated cover from `storyId` over its level colour (level pill, French title, Done when finished), English title, questions line; one link | Live (FRA-264, Library) |
| `NotebookPreview` | live | The latest three notebook words on a tint, with a link to the whole notebook; says how to save words when empty | Live (FRA-264, Library) |
| `GameHero` | live | Featured game (Expedition): eyebrow, run-in-progress pill, title, line, a panel with the run (encounter and place, hearts, combo, points, 10-step meter) or the best, the rewards line, Continue / Start a new trail, and the trail map art with the learner's stop | Live (FRA-265, Play). A new run asks first (`confirm`) |
| `GameCard` | live | Game card (`art`: Rush on navy, Sprint on primary): decorative art, eyebrow, title, line, facts or settings (Rush: `SegmentedControl` lives and clock, a note), the best and the actions; `confirm` swaps the actions for "Start a new run?" | Live (FRA-265, Play); replaces `GameArtImage` (deleted) |
| `BestsStrip` | live | Personal bests as a `dl` of pills (icon, game, score), in the page header aside | Live (FRA-265, Play) |
| `RaceJoin` | live | Race a friend on coral: decorative runners, eyebrow, title, numbered steps, Create a race, a rooms link, and a join form (label, code input, Join) whose error is announced and tied to the input | Live (FRA-265, Play) |
| `GameRun` | live | A game screen: "All games" back, then the run. Exercise cards, options, word banks and feedback inside take the v2 practice look. `standalone` adds page padding outside the app shell (a race link) | Live (FRA-276): Verb Sprint, French Rush, Expedition, the race room |
| `GameIntro` | live | A game's start screen: eyebrow, title, line, fact `Tag`s, start actions; a `StatTile` best score or decorative `art` (`summit`, `race`) beside it | Live (FRA-276) |
| `GameResult` | live | End of a run: trophy, eyebrow, optional title, the score and its label, a best-score `Tag`, a `StatTile` per stat, extra content, actions | Live (FRA-276) |
| `LivesLeft` | live | A run's lives as hearts (filled while left), one `role="img"` label; the value of a "Lives left" `StatTile` | Live (FRA-276) |
| `MistakeCard` | live | One mistake in the review: position ("2 of 14 · Reading · Topic") and "Missed on", a `WatchOut` with the last wrong answer, the exercise to try again, then Next (quiet Skip until answered) and the topic's lesson link; focuses its position line when the learner moves on | Live (FRA-51, mistake review) |
| `ConversationThread` | live | The speaking partner as a chat: a header with the partner's avatar letter, name (the page's h1) and a role · situation · level line, header actions (Hide the partner's words, New scenario), the turns as an ordered list announced as they arrive, and a composer slot | Live (FRA-286, Conversation) |
| `ChatBubble` | live | One turn: the partner's on the left (Replay with the browser's French voice, Translate to English, words can be hidden for listening practice), yours on the right in the primary colour (a pending line while transcribing, Listen to yourself); a `TurnNote` sits under it. Partner replies (FRA-287) use the same bubble with a pending line while the partner is replying | Live (FRA-286, FRA-287) |
| `ChatTranscript` | live | A finished conversation's turns as `ChatBubble`s, outside the live thread: the same list without the header or composer (the conversation review's transcript) | Live (FRA-288) |
| `TurnNote` | live | Feedback under one of your turns: the goals it used, Went well and Try next time, each with your words quoted, and Say it like this (the partner's rewrite and why); a Getting feedback line while busy | Live (FRA-286); `better` added in FRA-287 |
| `VoiceComposer` | live | Your side of the chat: status line, a large tap-to-talk microphone (tap again to send), Need a phrase? and Type instead (a box and Send), a quiet note for the length cap. No timer | Live (FRA-286); replaces `TimerRing` (deleted) |
| `CountList` | live | Labels with a count on the right, one per row, in a `Panel` under a `SectionHeader` | Live (FRA-51, the review's Due today) |
| `ReviewPipeline` | live | The review stages in order (Incoming → AI reviewer 1 → AI reviewer 2 → Final verification → Live), the last one accented; scrolls on phones | Live (FRA-273, review studio) |
| `ReviewEntry` | live | One item in the review queue: kicker, title (an `article` named by it), a heading action (select for publication), its sections, then the version line and per-item actions | Live (FRA-273, review studio) |
| `ReviewQuestionList` | live | An item's questions as cards: prompt, context, choices and the keyed answer, in French | Live (FRA-273, review studio) |
| `ReviewReports` | live | The two AI reviewers' verdicts and findings side by side; one column on phones | Live (FRA-273, review studio) |
| `ReviewNoteList` | live | Accent-ruled notes: review history, and a proposed fix's answers to findings | Live (FRA-273, review studio) |
| `ReviewFixDiff` | live | A proposed fix field by field, before and after side by side; stacked on phones | Live (FRA-273, review studio) |
| `SkillAccuracyList` | live | Accuracy by skill: a `Meter` per skill, "No answers yet" when a skill has none | Live (FRA-266), Progress |
| `WeakConceptList` | live | Concepts to strengthen, weakest first: title and "5 of 12 right"; a row links to its lesson when it has one; `tone="warm"` tints the weakest | Live (FRA-266), Progress |
| `AuthLayout` | live | Sign up, log in and account recovery: brand, a 420 px form column, and a primary dotted aside with a `WordOfDayCard` and one line; the aside goes below the form on phones | Live (FRA-271); replaces the `auth-*` page CSS |
| `WordOfDayCard` | live | "Mot du jour": lime tag, French word, meta line (part of speech · level · gloss), French example | Live (FRA-271, Auth aside); the word comes from the published word bank |
| `Divider` | live | Horizontal rule; `label` puts words in the middle ("or with email") | Live (FRA-271, Auth) |
| `GoogleButton` | live | "Continue with Google": full-width outlined button with Google's mark; `loading` says "Connecting…" | Live (FRA-271, Auth) |
| `SettingsSection` | live | Settings group: titled card of `SettingRow`s | Built for Profile (FRA-268); also the race intro's hosted rooms (FRA-276) |
| `SettingRow` | live | Label, value, control; status and error lines; an editor below | Built for Profile (FRA-268) |
| `QuestionCard` | live | One practice question at a time: the position line ("Question 13 of 36 · Listening passage"), the exercise, then a quiet Skip that becomes Next once answered; focuses its position line when the learner moves on | Live (FRA-284, Practice skill page); replaces `ExerciseList` (deleted) |
| `ExamSwitcher` | live | TCF Canada / TEF Canada / DELF-DALF as a `SegmentedControl` (radio group: it switches data, not tab panels) | Live (FRA-277, Exam hub) |
| `SectionScoreCard` | live | Exam section: English and French names, estimate or score `Tag`, format and minutes, last mock, Timed section (disabled with a note when unavailable) and Drill by task | Live (FRA-277, Exam hub) |
| `MockHistoryTable` | live | Past mock sections: date, section, score, optional Est. NCLC column, review link; scrolls sideways on phones; empty text when none | Live (FRA-277, Exam hub) |
| `LinkList` | live | Plain links, one 44 px row each with an arrow, divided by lines | Live (FRA-277, Exam hub "Know the exam") |
| `RichText` | live | Authored lesson text with `**bold**` and `*italic*` only | Live (FRA-293, textbook lessons) |
| `LessonObjectives` | live | "By the end of this lesson, you will be able to:" on a tint, a tick per objective | Live (FRA-293, textbook Learn step) |
| `ConceptBlocks` | live | A textbook lesson's rules: paragraphs, lists and form tables (scroll sideways on phones) | Live (FRA-293, textbook Learn step) |
| `WorkedExample` | live | Task, numbered reasoning steps, the finished answer, an optional takeaway note | Live (FRA-293, textbook Learn step) |
| `ListeningScript` | live | Listen first: plays the script aloud, transcript hidden until asked, each line replayable; `transcriptOpen` for the review studio | Live (FRA-297, textbook Read step) |
| `SelfCheck` | live | Check yourself: numbered questions, each answer folded away until the learner opens it; not scored | Live (FRA-324, textbook Learn step) |
| `TryIt` | planned | One no-account question (static + tiny script) | Landing, grammar pages (M4) |
| `GrammarTopicPage` | planned | Public grammar topic template | Grammar pages (M4) |
