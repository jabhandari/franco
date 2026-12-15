// Franco UI component library — single source of truth for shared UI.
// Import from here, not from individual files:
//
//   import { Box, Button, Panel, Text } from '../components/ui';
//
// Prop types ship alongside each component (`export type XProps`);
// import types with `import type { ButtonProps } from '../components/ui'`.

export { Page } from './Page';
export type { PageProps } from './Page';
export { Box } from './Box';
export type { BoxProps, BoxGap } from './Box';
export { Text, PageHeader } from './Text';
export type { TextProps, PageHeaderProps, TextVariant } from './Text';
export { TextInput } from './TextInput';
export type { TextInputProps } from './TextInput';
export { Button } from './Button';
export type { ButtonProps, ButtonVariant, ButtonSize, DeprecatedButtonVariant } from './Button';
export { Panel } from './Panel';
export type { PanelProps, PanelTone, PanelElevation, PanelSize } from './Panel';
export { SectionHeader } from './SectionHeader';
export type { SectionHeaderProps } from './SectionHeader';
export type { Action, LinkAction } from './ActionLink';
export { Tag } from './Tag';
export type { TagProps, TagTone, TagSize } from './Tag';
export { Callout } from './Callout';
export type { CalloutProps, CalloutTone } from './Callout';
export { StatTile } from './StatTile';
export type { StatTileProps, StatTileTone } from './StatTile';
export { Meter } from './Meter';
export type { MeterProps, MeterTone } from './Meter';
export { SkillEstimate } from './SkillEstimate';
export type { SkillEstimateItem, SkillEstimateProps } from './SkillEstimate';
export { SkillAccuracyList } from './SkillAccuracyList';
export type { SkillAccuracy, SkillAccuracyListProps } from './SkillAccuracyList';
export { WeakConceptList } from './WeakConceptList';
export type { WeakConcept, WeakConceptListProps, WeakConceptTone } from './WeakConceptList';
export { IconButton } from './IconButton';
export type { IconButtonProps, IconButtonVariant } from './IconButton';
export { Tabs } from './Tabs';
export { AnswerModePicker } from './AnswerModePicker';
export type { AnswerMode } from './AnswerModePicker';
export type { TabsProps, TabOption } from './Tabs';
export { Feedback, ErrorMessage, SuccessMessage } from './Feedback';
export type { FeedbackProps, FeedbackTone, ErrorMessageProps, SuccessMessageProps } from './Feedback';
export { FlamePop } from './FlamePop';
export type { FlamePopProps } from './FlamePop';
export { StreakToast } from './StreakToast';
export type { StreakToastProps } from './StreakToast';
export { StreakCelebration } from './StreakCelebration';
export type { StreakCelebrationProps } from './StreakCelebration';
export { Field, FieldRow, Textarea } from './Field';
export type { FieldProps, FieldRowProps, TextareaProps } from './Field';
export { RecordingPlayback } from './RecordingPlayback';
export type { RecordingPlaybackProps } from './RecordingPlayback';
export { EmptyState } from './EmptyState';
export type { EmptyStateProps } from './EmptyState';
export { NavButton, UserMenu } from './Nav';
export { AppNav } from './AppNav';
export type { AppNavProps, AppNavItem } from './AppNav';
export { AppShell, AppMain } from './AppShell';
export type { NavButtonProps, NavButtonVariant, UserMenuProps } from './Nav';
export { StreakHeatmap } from './Streak';
export type { StreakHeatmapProps, StreakDay } from './Streak';
export { Toolbar } from './Toolbar';
export type { ToolbarProps } from './Toolbar';
export { CollapsibleSection } from './CollapsibleSection';
export type { CollapsibleSectionProps } from './CollapsibleSection';
export { AudioPlayer, ClipPlayer } from './AudioPlayer';
export type { AudioPlayerProps } from './AudioPlayer';
export { SpeakButton } from './SpeakButton';
export type { SpeakButtonProps } from './SpeakButton';export { StoryPassage } from './StoryPassage';
export type { StoryPassageProps } from './StoryPassage';export { ReadingPassage } from './ReadingPassage';
export type { ReadingPassageProps } from './ReadingPassage';
export { QuestionSourceImage } from './QuestionSourceImage';
export type { QuestionSourceImageProps } from './QuestionSourceImage';
export { RubricBox } from './RubricBox';
export type { RubricBoxProps } from './RubricBox';
export { WordToken, TokenTray } from './Token';
export type { WordTokenProps, TokenTrayProps, TokenTrayVariant } from './Token';
export { ExerciseEyebrow, ExerciseShell, OptionList, AnswerForm } from './Exercise';
export type {
  ExerciseEyebrowProps, ExerciseShellProps, AnsweredState,
  OptionListProps, ExerciseOption, AnswerFormProps,
} from './Exercise';
export { ReportButton } from './Report';
export type { ReportButtonProps, ReportState } from './Report';


export { LanguageTools } from './LanguageTools';

export { ExpeditionMap } from './ExpeditionMap';
export { ExpeditionFork, TrailProvisions } from './ExpeditionRun';
export type { ExpeditionForkProps, ExpeditionRoute, ExpeditionRouteKind, ExpeditionWager, TrailProvisionsProps } from './ExpeditionRun';
export { CheckRow } from './CheckRow';


export { StoryCoverImage } from './StoryCoverImage';
export type { StoryCoverImageProps } from './StoryCoverImage';
export { StoryCard } from './StoryCard';
export type { StoryCardProps } from './StoryCard';
export { ContinueReadingCard } from './ContinueReadingCard';
export type { ContinueReadingCardProps } from './ContinueReadingCard';
export { NotebookPreview } from './NotebookPreview';
export type { NotebookPreviewProps } from './NotebookPreview';
export { SkillTile } from './SkillTile';
export type { SkillTileProps, SkillTileTone } from './SkillTile';
export { ScenarioRow, SpeakingPartnerCard } from './ScenarioRow';
export type { ScenarioRowProps, SpeakingPartnerCardProps } from './ScenarioRow';
export { QuestionTypeChips } from './QuestionTypeChips';
export type { QuestionTypeChip, QuestionTypeChipsProps } from './QuestionTypeChips';
export { ReviewCallout } from './ReviewCallout';
export type { ReviewCalloutProps } from './ReviewCallout';
export { Pagination } from './Pagination';
export type { PaginationProps } from './Pagination';
export { RaceInviteCode } from './RaceInviteCode';
export { RaceLineup, RaceStandings } from './RaceRun';
export type { RaceLineupProps, RaceSeat, RaceStanding, RaceStandingsProps } from './RaceRun';
export { PronunciationSpikePanel } from './PronunciationSpikePanel';
export { PronunciationComparison } from './PronunciationComparison';
export { BestsStrip, GameCard, GameHero } from './Games';
export { GameIntro, GameResult, GameRun, LivesLeft } from './GameRun';
export type { GameFact, GameIntroArt, GameIntroProps, GameResultProps, GameRunProps, GameStat, LivesLeftProps } from './GameRun';
export type { BestsStripItem, BestsStripProps, GameAction, GameCardArt, GameCardProps, GameConfirm, GameHeroProps, GameHeroRun } from './Games';
export { MistakeCard } from './MistakeCard';
export type { MistakeCardProps } from './MistakeCard';
export { CountList } from './CountList';
export type { CountListItem, CountListProps } from './CountList';
export { RaceJoin } from './RaceJoin';
export type { RaceJoinProps } from './RaceJoin';
export { DialectPicker } from './DialectPicker';
export { PageSkeleton, LoadingScreen, RequestStatus, ActionStatus } from './LoadingState';
export type { SkeletonLayout } from './LoadingState';
export { SegmentedControl } from './SegmentedControl';
export { SettingsSection, SettingRow } from './Settings';
export type { SettingsSectionProps, SettingRowProps } from './Settings';
export type { SegmentedControlProps, SegmentOption, SegmentedControlSize } from './SegmentedControl';
export { ChoiceCard, ChoiceCardGroup } from './ChoiceCard';
export type { ChoiceCardProps, ChoiceCardGroupProps, ChoiceCardOption, ChoiceCardTag } from './ChoiceCard';
export { ChipGroup } from './ChipGroup';
export type { ChipGroupProps, ChipOption } from './ChipGroup';
export { OnboardingStep } from './OnboardingStep';
export type { OnboardingStepProps, OnboardingRailStep, OnboardingQuote } from './OnboardingStep';
export { AccentKeys } from './AccentKeys';
export type { AccentKeysProps } from './AccentKeys';
// Today (FRA-254)
export { CardGrid } from './CardGrid';
export type { CardGridProps, CardGridMin } from './CardGrid';
export { PlanStep } from './PlanStep';
export type { PlanStepProps } from './PlanStep';
export { CountdownCard } from './CountdownCard';
export type { CountdownCardProps } from './CountdownCard';
export { AgendaRow } from './AgendaRow';
export type { AgendaRowProps, AgendaRowTone } from './AgendaRow';
export { ContinueLessonCard } from './ContinueLessonCard';
export type { ContinueLessonCardProps } from './ContinueLessonCard';
export { QuestionCard } from './QuestionCard';
export type { QuestionCardProps } from './QuestionCard';
export { ExamSwitcher } from './ExamSwitcher';
export type { ExamSwitcherProps } from './ExamSwitcher';
export { SectionScoreCard } from './SectionScoreCard';
export type { SectionScoreCardProps } from './SectionScoreCard';
export { MockHistoryTable } from './MockHistoryTable';
export type { MockHistoryTableProps, MockHistoryRow } from './MockHistoryTable';
export { LinkList } from './LinkList';
export type { LinkListProps, LinkListItem } from './LinkList';
export { LevelRail } from './LevelRail';
export type { LevelRailItem, LevelRailProps, LevelRailState } from './LevelRail';
export { TopicList, TopicRow } from './TopicRow';
export type { TopicRowLesson, TopicRowLessonTone, TopicRowMark, TopicRowProps } from './TopicRow';
export { UpNextCard } from './UpNextCard';
export type { UpNextCardProps } from './UpNextCard';
export { SplitLayout } from './SplitLayout';
export type { SplitLayoutProps } from './SplitLayout';
export { LessonPlayer } from './LessonPlayer';
export type { LessonPlayerProps, LessonPlayerAction } from './LessonPlayer';
export { LessonStepper } from './LessonStepper';
export type { LessonStepperProps, LessonStepperItem, LessonStepperState } from './LessonStepper';
export { TypedAnswer } from './TypedAnswer';
export type { TypedAnswerProps, TypedAnswerState } from './TypedAnswer';
export { QuestionPrompt } from './QuestionPrompt';
export type { QuestionPromptProps } from './QuestionPrompt';
export { GlossedPassage } from './GlossedPassage';
export type { GlossedPassageProps } from './GlossedPassage';
export { WordBank } from './WordBank';
export type { WordBankProps, WordBankState } from './WordBank';
export { WatchOut } from './WatchOut';
export type { WatchOutProps } from './WatchOut';
export { SourceCredit } from './SourceCredit';
export type { SourceCreditProps } from './SourceCredit';
export { LessonResult } from './LessonResult';
export type { LessonResultProps, LessonResultScore, LessonResultLesson, LessonResultLessonState, LessonResultAction } from './LessonResult';
export { ReviewTimeline } from './ReviewTimeline';
export type { ReviewTimelineProps, ReviewTimelineItem, ReviewTimelineState } from './ReviewTimeline';
export { PhraseCard } from './PhraseCard';
export type { PhraseCardProps } from './PhraseCard';
export { StoryTeaser } from './StoryTeaser';
export type { StoryTeaserProps } from './StoryTeaser';
export { SpeakPrompt } from './SpeakPrompt';
export type { SpeakPromptProps } from './SpeakPrompt';
export {
  ExerciseBody, TaskBrief, ExampleDisclosure, ResponsePanel, AnswerModeRow, AnswerSubmit, RecordingStage, RecordingActions,
  RecordingLive, RecordingReview, RecordingReviewPanel, SpeechResult, AnswerComparison, SpeakingFeedback,
} from './SpeakingAnswer';
export type {
  ExerciseBodyProps, ExerciseBodyKind, TaskBriefProps, ExampleDisclosureProps, ResponsePanelProps, SlotProps, RecordingLiveProps,
  RecordingReviewProps, RecordingReviewPanelProps, AnswerComparisonProps, FeedbackPoint, SpeakingFeedbackProps, FeedbackRewrite,
} from './SpeakingAnswer';
export { GlossList } from './GlossList';
export type { GlossListProps, GlossItem } from './GlossList';
export { ExamRecorder } from './ExamRecorder';
export { InlineLink } from './InlineLink';
export { AuthLayout, WordOfDayCard } from './AuthLayout';
export type { AuthLayoutProps, WordOfDayCardProps, WordOfDay } from './AuthLayout';
export { Divider } from './Divider';
export type { DividerProps } from './Divider';
export { GoogleButton } from './GoogleButton';
export type { GoogleButtonProps } from './GoogleButton';
export { ReviewPipeline, ReviewEntry, ReviewQuestionList, ReviewReports, ReviewNoteList, ReviewFixDiff } from './ReviewStudio';
export type { ReviewPipelineProps, ReviewPipelineStep, ReviewEntryProps, ReviewQuestion, ReviewQuestionListProps, ReviewReport, ReviewReportsProps, ReviewNote, ReviewNoteListProps, ReviewFieldChange, ReviewFixDiffProps } from './ReviewStudio';
export { ConversationThread, ChatTranscript, ChatBubble, TurnNote } from './ConversationThread';
export type { ConversationThreadProps, ChatTranscriptProps, ChatBubbleProps, TurnNoteProps } from './ConversationThread';
export { VoiceComposer } from './VoiceComposer';
export type { VoiceComposerProps } from './VoiceComposer';
// Textbook lessons (Content Redesign, FRA-293)
export { RichText, LessonObjectives, ConceptBlocks, WorkedExample, SelfCheck } from './Textbook';
export type { RichTextProps, LessonObjectivesProps, ConceptBlocksProps, WorkedExampleProps, SelfCheckProps } from './Textbook';
export { ListeningScript } from './ListeningScript';
export type { ListeningScriptProps } from './ListeningScript';
