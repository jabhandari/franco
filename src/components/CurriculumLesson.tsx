import React from 'react';
import { Target } from 'lucide-react';
import type { CurriculumLesson as Lesson, CurriculumQuestion, CurriculumProvenance, LessonStepScores } from '../types';
import { TYPED_ANSWER_HINT, curriculumAnswer, curriculumCorrectAnswerText, masteryBank, questionParts, typedAnswerMatch } from '../presenters/curriculum.presenter';
import { shuffle } from '../presenters/collections.presenter';
import { continueLabel, finishedStepScores, lessonWatchOut, playerSteps, stepEyebrow, stepStartNote, stepStates } from '../presenters/lesson-player.presenter';
import type { PlayerStep, WatchOutNote } from '../presenters/lesson-player.presenter';
import {
  Box, Button, Callout, CheckRow, CollapsibleSection, ExerciseShell, Feedback, GlossedPassage, LessonPlayer, LessonStepper, OptionList,
  PhraseCard, QuestionPrompt, SectionHeader, SourceCredit, Text, Textarea, TypedAnswer, WatchOut, WordBank,
} from './ui';
import type { LessonPlayerAction } from './ui';
import { featureFlags } from '../feature-flags';
import { TextbookListening, TextbookTeaching } from './TextbookLesson';

function Attribution({ provenance }: { provenance: CurriculumProvenance }) {
  if (provenance.kind === 'original') return null;
  return <SourceCredit parts={[provenance.attribution_text, provenance.source_author, provenance.license_id]} href={provenance.source_url} />;
}

function RealisticUse({ lesson }: { lesson: Lesson }) {
  const [checked, setChecked] = React.useState<Record<number, boolean>>({});
  const [draft, setDraft] = React.useState('');
  return <ExerciseShell>
    <Text as="h2">{lesson.realistic_use.prompt}</Text>
    <Box direction="column" gap="xs">
      {lesson.realistic_use.rubric.map((line, index) => <CheckRow key={index} label={line} checked={Boolean(checked[index])} onChange={() => setChecked(current => ({ ...current, [index]: !current[index] }))} />)}
    </Box>
    <Textarea rows={3} value={draft} onChange={event => setDraft(event.target.value)} placeholder="Write your version here…" aria-label="Your version" />
    <CollapsibleSection title="Compare with a model after you try">
      <Text as="strong">{lesson.realistic_use.model}</Text>
      <Text variant="muted">{lesson.realistic_use.model_translation}</Text>
    </CollapsibleSection>
  </ExerciseShell>;
}

// The answer on screen for a question: cleared by Retry. First tries are
// kept apart (firstTries), so a retry fixes the answer, not the score.
type Answer = { response: string; correct: boolean; accentsMissed: string | null; attempt: number };

// Master it answers have no inline Retry: Try again is the step's action.
function QuestionFeedback({ question, answer, onRetry, mastery }: { question: CurriculumQuestion; answer: Answer; onRetry?: () => void; mastery: boolean }) {
  if (answer.correct) {
    const title = mastery ? 'Correct! You’ve mastered this one.' : 'Correct!';
    return answer.accentsMissed
      ? <Feedback tone="correct" title={title} message={question.feedback.rule} revealLabel="Watch the accents:" reveal={answer.accentsMissed} />
      : <Feedback tone="correct" title={title} message={question.feedback.rule} />;
  }
  return <Feedback tone="incorrect" title="Not quite." revealLabel="Correct answer:" reveal={curriculumCorrectAnswerText(question)} message={question.feedback.rule} onRetry={onRetry} retryLabel="Retry" />;
}

function Examples({ lesson }: { lesson: Lesson }) {
  const examplesId = React.useId();
  if (!lesson.example_items.length) return null;
  return <Box as="section" direction="column" gap="sm" aria-labelledby={examplesId}>
    <SectionHeader id={examplesId} title="See it in French" />
    <Box direction="column" gap="sm">
      {lesson.example_items.map((example, index) => <Box key={index} direction="column" gap="xs">
        <PhraseCard french={example.french} english={example.english} />
        <Attribution provenance={example.provenance} />
      </Box>)}
    </Box>
  </Box>;
}

function LearnStep({ lesson }: { lesson: Lesson }) {
  const ideaId = React.useId();
  // A textbook lesson (FRA-293) teaches from its block instead.
  if (lesson.textbook) return <TextbookTeaching textbook={lesson.textbook} examples={<Examples lesson={lesson} />} />;
  return <>
    <Callout tone="info" icon={Target} title="By the end of this lesson">{lesson.outcome}</Callout>
    <Box as="section" direction="column" gap="sm" aria-labelledby={ideaId}>
      <SectionHeader id={ideaId} title="The idea" />
      <Text>{lesson.explanation}</Text>
    </Box>
    <Examples lesson={lesson} />
  </>;
}

// Read (FRA-255): the passage with word notes. FRA-249 adds a longer passage
// and lesson glosses; until then, the lesson's sentence and the translator.
function ReadStep({ lesson, lookup }: { lesson: Lesson; lookup?: (word: string) => Promise<string> }) {
  return <>
    <Text variant="muted">Try to understand it first. Tap a word for its meaning, or use Translate for the whole passage.</Text>
    <GlossedPassage text={lesson.reading.passage ?? lesson.reading.french} translation={lesson.reading.english} glosses={lesson.reading.glosses} lookup={lookup} />
    <Attribution provenance={lesson.reading.provenance} />
    {lesson.textbook ? <TextbookListening textbook={lesson.textbook} /> : null}
    {featureFlags.realLifeCoach && <Box direction="column" gap="sm">
      <SectionHeader title="Use it in real life" />
      <RealisticUse lesson={lesson} />
    </Box>}
  </>;
}

// The idea again, beside a question.
function Reminder({ lesson, onReview }: { lesson: Lesson; onReview: () => void }) {
  const example = lesson.example_items[0];
  return <Box direction="column" gap="md">
    <SectionHeader title="The idea" size="sm" />
    <Text>{lesson.explanation}</Text>
    {example ? <PhraseCard french={example.french} english={example.english} /> : null}
    <Button variant="link" onClick={onReview}>Back to the explanation</Button>
  </Box>;
}


type LessonProps = {
  key?: React.Key;
  lesson: Lesson;
  // "B1 · Introduction to Subjunctive · Lesson 2 of 5" and the lesson's title.
  meta: string;
  title: string;
  // The step to open on (resume) and the scores saved before it.
  initialStep: number;
  savedScores: LessonStepScores;
  // Master it's Watch out (a topic mistake); the lesson's own feedback by default.
  watchOut?: WatchOutNote;
  // Looks up a reading word that has no lesson gloss.
  glossLookup?: (word: string) => Promise<string>;
  onExit: () => void;
  // After each step: every step score so far, saved ones included.
  onStepDone: (scores: LessonStepScores) => void;
  // The last step is done (Master it all correct): the lesson's scores.
  onComplete: (scores: LessonStepScores) => void;
  // The results screen (FRA-256), shown once the learner moves on from the
  // last step.
  result: React.ReactNode;
};

// The lesson player (FRA-253, FRA-255): one step per screen — Learn, Quick
// check, Your turn, Read, then Watch out and Master it. Quick check and Your
// turn move on after any answer; Master it needs every answer right.
export function CurriculumLesson({ lesson, meta, title, initialStep, savedScores, watchOut, glossLookup, onExit, onStepDone, onComplete, result }: LessonProps) {
  const steps = React.useMemo(() => playerSteps(lesson), [lesson]);
  const [stepIndex, setStepIndex] = React.useState(() => Math.min(Math.max(0, initialStep), steps.length - 1));
  const [questionIndex, setQuestionIndex] = React.useState(0);
  const [answers, setAnswers] = React.useState<Record<string, Answer>>({});
  const [drafts, setDrafts] = React.useState<Record<string, string>>({});
  const [placements, setPlacements] = React.useState<Record<string, number[]>>({});
  const [firstTries, setFirstTries] = React.useState<Record<string, boolean>>({});
  const [scores, setScores] = React.useState<LessonStepScores>(savedScores);
  const [complete, setComplete] = React.useState(false);
  const [showResult, setShowResult] = React.useState(false);
  // Each bank's display order, shuffled once per question.
  const bankOrders = React.useRef<Record<string, string[]>>({});
  const step = steps[stepIndex];
  const following = steps[stepIndex + 1];
  const mastery = step.id === 'master_it';
  const questions = step.id === 'quick_check' ? lesson.recognition : step.id === 'your_turn' ? lesson.guided_production : mastery ? lesson.mastery : [];
  const question = questions[questionIndex];
  const answer = question ? answers[question.id] : undefined;

  function goTo(index: number, at = 0) {
    setStepIndex(index);
    setQuestionIndex(at);
    window.scrollTo(0, 0);
  }
  // reveal: open the results now (a Finish click). Master it's last right
  // answer completes the lesson but stays on its feedback first.
  function finishStep(done: PlayerStep, tries: Record<string, boolean> = firstTries, reveal = true) {
    const merged = { ...scores, ...finishedStepScores(done, tries, scores) };
    setScores(merged);
    if (following) {
      onStepDone(merged);
      goTo(stepIndex + 1);
      return;
    }
    if (!complete) {
      setComplete(true);
      onComplete(merged);
    }
    if (reveal) {
      setShowResult(true);
      window.scrollTo(0, 0);
    }
  }
  function openResult() {
    setShowResult(true);
    window.scrollTo(0, 0);
  }
  // Records an answer. In Master it, the last right answer completes the
  // lesson at once (the save starts), and See your results takes focus.
  function answerQuestion(item: CurriculumQuestion, response: string, correct: boolean, accentsMissed: string | null) {
    const tries = item.id in firstTries ? firstTries : { ...firstTries, [item.id]: correct };
    setFirstTries(tries);
    setAnswers(current => ({ ...current, [item.id]: { response, correct, accentsMissed, attempt: (current[item.id]?.attempt ?? 0) + 1 } }));
    if (mastery && correct && !following && lesson.mastery.every(other => other.id === item.id || answers[other.id]?.correct)) finishStep(step, tries, false);
  }
  function retry(item: CurriculumQuestion) {
    setAnswers(current => { const next = { ...current }; delete next[item.id]; return next; });
    setDrafts(current => ({ ...current, [item.id]: '' }));
    setPlacements(current => ({ ...current, [item.id]: [] }));
  }
  function back() {
    if (questionIndex > 0) { setQuestionIndex(questionIndex - 1); return; }
    const previous = steps[stepIndex - 1];
    if (!previous) return;
    goTo(stepIndex - 1, Math.max(0, previous.questionIds.length - 1));
  }

  const items = stepStates(steps, stepIndex);
  const canGoBack = stepIndex > 0 || questionIndex > 0;
  let heading: React.ReactNode = title;
  let body: React.ReactNode = null;
  let next: LessonPlayerAction | null = { label: continueLabel(following), onClick: () => finishStep(step) };
  let nextNote = '';
  let aside: React.ReactNode = <LessonStepper variant="outline" steps={items} />;
  let asideLabel = 'In this lesson';
  if (step.id === 'learn') {
    body = <LearnStep lesson={lesson} />;
    nextNote = stepStartNote(following);
  } else if (question) {
    const bank = mastery ? masteryBank(question) : null;
    const parts = questionParts(bank ? bank.prompt : question.prompt);
    const last = questionIndex === questions.length - 1;
    const forward: LessonPlayerAction = last ? { label: continueLabel(following), onClick: () => finishStep(step) } : { label: 'Next question', onClick: () => setQuestionIndex(questionIndex + 1) };
    heading = parts.ask;
    if (mastery) {
      // Master it moves on only after a right answer; a wrong one offers Try again.
      aside = null;
      next = !answer ? null
        : !answer.correct ? { label: 'Try again', kind: 'retry', onClick: () => retry(question) }
          : !last ? forward
            : complete ? { label: 'See your results', onClick: openResult } : null;
    } else {
      aside = <Reminder lesson={lesson} onReview={() => goTo(0)} />;
      asideLabel = 'Reminder';
      next = answer ? forward : null;
    }
    let input: React.ReactNode;
    if (question.choices?.length) {
      input = <QuickCheckOptions key={question.id} question={question} answer={answer} onPick={(key, correct) => answerQuestion(question, key, correct, null)} />;
    } else if (bank) {
      const order = bankOrders.current[question.id] ??= shuffle(bank.tokens);
      const placed = placements[question.id] ?? [];
      const check = (indexes: readonly number[]) => {
        const match = typedAnswerMatch(question.correct_answers, indexes.map(index => order[index]).join(' '));
        answerQuestion(question, indexes.map(index => order[index]).join(' '), match.correct, null);
      };
      input = <WordBank
        key={question.id}
        tokens={order}
        placed={placed}
        state={answer ? (answer.correct ? 'correct' : 'incorrect') : 'idle'}
        onPlace={index => {
          const nextPlaced = [...placed, index];
          setPlacements(current => ({ ...current, [question.id]: nextPlaced }));
          if (nextPlaced.length === order.length) check(nextPlaced);
        }}
        onRemove={index => setPlacements(current => ({ ...current, [question.id]: placed.filter(value => value !== index) }))}
        onCheck={question.word_bank?.length ? () => { if (placed.length) check(placed); } : undefined}
      />;
    } else {
      input = <TypedAnswer
        key={question.id}
        value={drafts[question.id] ?? ''}
        onChange={value => setDrafts(current => ({ ...current, [question.id]: value }))}
        onCheck={() => {
          const response = drafts[question.id] ?? '';
          if (!response.trim()) return;
          const match = typedAnswerMatch(question.correct_answers, response);
          answerQuestion(question, response, match.correct, match.accentsMissed);
        }}
        state={answer ? (answer.correct ? 'correct' : 'incorrect') : 'idle'}
        hint={TYPED_ANSWER_HINT}
      />;
    }
    const note = watchOut ?? lessonWatchOut(lesson, null, 0);
    body = <>
      {mastery && questionIndex === 0 ? <WatchOut wrong={note.wrong} right={note.right} why={note.why} /> : null}
      {parts.text ? <QuestionPrompt text={parts.text} lang={parts.lang} meaning={parts.meaning} /> : null}
      {input}
      {answer ? <QuestionFeedback question={question} answer={answer} mastery={mastery} onRetry={mastery ? undefined : () => retry(question)} /> : null}
      <Attribution provenance={question.provenance} />
    </>;
  } else if (step.id === 'read') {
    heading = 'Read for meaning';
    aside = null;
    nextNote = 'Nothing to grade here. Read, tap, move on.';
    body = <ReadStep lesson={lesson} lookup={glossLookup} />;
  }
  if (showResult) {
    return <LessonPlayer meta={meta} title={title} steps={stepStates(steps, steps.length)} eyebrow="" heading={title} focusKey="result" onExit={onExit} result={result} />;
  }

  return <LessonPlayer
    meta={meta}
    title={title}
    steps={items}
    eyebrow={stepEyebrow(steps, stepIndex)}
    heading={heading}
    focusKey={`${step.id}:${questionIndex}`}
    count={question ? { index: questionIndex, total: questions.length } : undefined}
    onExit={onExit}
    onBack={canGoBack ? back : undefined}
    next={next}
    nextNote={nextNote}
    nextFocusKey={answer ? `${question?.id}:${answer.attempt}` : null}
    aside={aside}
    asideLabel={asideLabel}
  >{body}</LessonPlayer>;
}

// Quick check options: shuffled once, graded on tap.
function QuickCheckOptions({ question, answer, onPick }: { key?: React.Key; question: CurriculumQuestion; answer: Answer | undefined; onPick: (key: string, correct: boolean) => void }) {
  const [options] = React.useState(() => shuffle(question.choices ?? []));
  const correctKey = options.find(option => question.correct_answers.includes(option.id))?.id;
  return <OptionList
    options={options.map(choice => ({ key: choice.id, label: choice.text }))}
    selectedKey={answer?.response}
    answered={Boolean(answer)}
    correct={answer?.correct ?? false}
    correctKey={correctKey}
    disabled={Boolean(answer)}
    onSelect={key => { if (!answer) onPick(key, curriculumAnswer(question, key).correct); }}
  />;
}
