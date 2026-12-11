import React from 'react';
import { ApiError, answerCheckpoint, finishCheckpoint, startCheckpoint } from '../api/client';
import type { CheckpointAnswer, CheckpointFinish, CheckpointItem, CheckpointStart, CefrLevel } from '../types';
import { getErrorMessage } from '../presenters/format.presenter';
import { TYPED_ANSWER_HINT, questionParts } from '../presenters/curriculum.presenter';
import { checkpointIntroMeta, checkpointPosition, checkpointResultView, correctChoiceId } from '../presenters/checkpoint.presenter';
import { ActionStatus, Box, Callout, Feedback, LessonPlayer, LessonResult, OptionList, QuestionPrompt, RequestStatus, SectionHeader, Text, TypedAnswer } from './ui';
import type { LessonPlayerAction } from './ui';

type Props = {
  token: string | null;
  level: CefrLevel;
  // Back to My path.
  onExit: () => void;
  // The checkpoint marked lessons done: My path reads its progress again.
  onFinished: () => void;
  onOpenLesson: (lesson: { level: CefrLevel; topicId: string; subtopicId: string }) => void;
  key?: React.Key;
};

const MINUTES = 15;

// One try per question, graded on the server, so the aside says how it works.
function HowItWorks() {
  return <Box direction="column" gap="sm">
    <SectionHeader size="sm" title="How it works" />
    <Text variant="muted">Get every question on a topic right and that topic is marked done, so your path skips ahead.</Text>
    <Text variant="muted">One try per question. Nothing you’ve done is undone, and skipped topics add no reviews.</Text>
  </Box>;
}

// FRA-257: the level checkpoint. An intro, then 2 or 3 questions per topic
// not done yet (the exercise components of the lesson player, graded on the
// server), then the results: the topics skipped, built from LessonResult.
export function LevelCheckpoint({ token, level, onExit, onFinished, onOpenLesson }: Props) {
  const [start, setStart] = React.useState<CheckpointStart | null>(null);
  const [starting, setStarting] = React.useState(false);
  const [startError, setStartError] = React.useState('');
  // 409: nothing to check in this level; the intro says why, with no Start.
  const [closed, setClosed] = React.useState('');
  const [index, setIndex] = React.useState(0);
  const [answers, setAnswers] = React.useState<Record<string, CheckpointAnswer>>({});
  const [responses, setResponses] = React.useState<Record<string, string>>({});
  const [checking, setChecking] = React.useState(false);
  const [answerError, setAnswerError] = React.useState('');
  const [finishing, setFinishing] = React.useState(false);
  const [finishError, setFinishError] = React.useState('');
  const [finished, setFinished] = React.useState<CheckpointFinish | null>(null);
  const meta = `My path · ${level}`;
  const title = `${level} checkpoint`;
  const exitLabel = 'Leave the checkpoint and go back to My path';

  async function begin() {
    if (!token || starting) return;
    setStarting(true);
    setStartError('');
    try {
      setStart(await startCheckpoint(level, token));
      setIndex(0);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) setClosed(error.message);
      else setStartError(error instanceof Error ? getErrorMessage(error) : 'Could not start the checkpoint.');
    } finally {
      setStarting(false);
    }
  }

  async function submit(item: CheckpointItem, response: string) {
    if (!token || !start || checking || answers[item.id]) return;
    setChecking(true);
    setAnswerError('');
    setResponses(current => ({ ...current, [item.id]: response }));
    try {
      const graded = await answerCheckpoint(start.checkpoint.id, { item_id: item.id, response }, token);
      setAnswers(current => ({ ...current, [item.id]: graded }));
    } catch (error) {
      setAnswerError(error instanceof Error ? getErrorMessage(error) : 'Could not check your answer.');
    } finally {
      setChecking(false);
    }
  }

  async function finish() {
    if (!token || !start || finishing) return;
    setFinishing(true);
    setFinishError('');
    try {
      setFinished(await finishCheckpoint(start.checkpoint.id, token));
      onFinished();
    } catch (error) {
      setFinishError(error instanceof Error ? getErrorMessage(error) : 'Could not finish the checkpoint.');
    } finally {
      setFinishing(false);
    }
  }

  if (finished) {
    const view = checkpointResultView(finished.result);
    const next = finished.result.next;
    return <LessonPlayer meta={meta} title={title} eyebrow="" heading={title} focusKey="result" onExit={onExit} exitLabel={exitLabel} result={
      <LessonResult
        eyebrow={view.eyebrow}
        title={view.title}
        line={view.line}
        scores={view.scores}
        topic={view.topics}
        next={next && view.nextLabel ? { label: view.nextLabel, onClick: () => onOpenLesson({ level: next.level, topicId: next.topic_id, subtopicId: next.subtopic_id }) } : null}
        back={{ label: 'Back to My path', onClick: onExit }}
        note="Skipped topics stay open and add no reviews."
      />
    } />;
  }

  if (!start) {
    const action: LessonPlayerAction | null = closed || !token ? null : { label: starting ? 'Preparing your questions…' : 'Start the checkpoint', onClick: () => void begin() };
    return <LessonPlayer
      meta={meta}
      title={title}
      eyebrow={checkpointIntroMeta(level, MINUTES, null)}
      heading={`Already know some of ${level}?`}
      focusKey="intro"
      onExit={onExit}
      exitLabel={exitLabel}
      onBack={onExit}
      backLabel="Back to My path"
      next={action}
      aside={<HowItWorks />}
      asideLabel="About the checkpoint"
    >
      <Text variant="lede">Answer 2 or 3 questions on each {level} topic you haven’t finished. The topics you get all right are marked done, so your path skips ahead.</Text>
      {closed ? <Callout tone="neutral" title="Nothing to check right now">{closed}</Callout> : (
        <Callout tone="info" title="Before you start">Set aside about {MINUTES} minutes. Answers are checked as you go, and you see the right one each time.</Callout>
      )}
      {!token ? <Text variant="muted">Sign in to take the checkpoint.</Text> : null}
      {starting ? <ActionStatus label="Preparing your questions…" /> : null}
      <RequestStatus label="Checkpoint" error={startError} onRetry={() => void begin()} />
    </LessonPlayer>;
  }

  const item = start.items[index];
  const position = checkpointPosition(start, index);
  const answer = answers[item.id];
  const parts = questionParts(item.prompt);
  const response = responses[item.id] ?? '';
  const answered = Object.keys(answers).length;
  let next: LessonPlayerAction | null = null;
  if (answer) next = position.last
    ? { label: finishing ? 'Marking your topics…' : 'See your results', onClick: () => void finish() }
    : { label: 'Next question', onClick: () => setIndex(index + 1) };
  return <LessonPlayer
    key={start.checkpoint.id}
    meta={meta}
    title={title}
    progress={{ label: 'Questions answered', done: answered, total: start.items.length }}
    eyebrow={position.eyebrow}
    heading={parts.ask}
    focusKey={item.id}
    count={position.count}
    onExit={onExit}
    exitLabel={exitLabel}
    next={next}
    nextFocusKey={answer ? item.id : null}
    aside={<HowItWorks />}
    asideLabel="About the checkpoint"
  >
    {parts.text ? <QuestionPrompt text={parts.text} lang={parts.lang} meaning={parts.meaning} /> : null}
    {item.kind === 'choice' ? (
      <OptionList
        key={item.id}
        options={(item.choices ?? []).map(choice => ({ key: choice.id, label: choice.text }))}
        selectedKey={answer || checking ? response : undefined}
        answered={Boolean(answer)}
        correct={answer?.correct ?? false}
        correctKey={correctChoiceId(item, answer)}
        disabled={Boolean(answer) || checking}
        onSelect={key => void submit(item, key)}
      />
    ) : (
      <TypedAnswer
        key={item.id}
        value={response}
        onChange={value => { if (!answer && !checking) setResponses(current => ({ ...current, [item.id]: value })); }}
        onCheck={() => { if (response.trim()) void submit(item, response); }}
        state={answer ? (answer.correct ? 'correct' : 'incorrect') : 'idle'}
        hint={TYPED_ANSWER_HINT}
      />
    )}
    {checking ? <ActionStatus label="Checking…" /> : null}
    <RequestStatus label="Your answer" error={answerError} onRetry={() => { if (response) void submit(item, response); }} />
    {answer ? (answer.correct
      ? <Feedback tone="correct" title="Correct!" message={answer.rule} revealLabel={answer.accents_missed ? 'Watch the accents:' : undefined} reveal={answer.accents_missed ?? undefined} />
      : <Feedback tone="incorrect" title="Not quite." revealLabel="Correct answer:" reveal={answer.answer} message={answer.rule} />) : null}
    {finishing ? <ActionStatus label="Marking your topics…" /> : null}
    <RequestStatus label="Results" error={finishError} onRetry={() => void finish()} />
  </LessonPlayer>;
}
