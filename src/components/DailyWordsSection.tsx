import React from 'react';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { apiPost } from '../api/client.js';
import type { DailyWordsResponse, WordAnswerResponse, WordQuestion } from '../api/client.js';
import { useApiResource } from '../hooks/useApi.js';
import { browserTimeZone } from '../presenters/streak.presenter.js';
import { dailyWordsPath, practiceProgress, questionHeading, wordMeta, nextQuestion } from '../presenters/daily-words.presenter.js';
import { Button, CardGrid, ErrorMessage, ExerciseShell, Feedback, OptionList, PageSkeleton, Panel, PhraseCard, QuestionPrompt, SectionHeader } from './ui';

type DailyWordsSectionProps = {
  token?: string | null;
};

type LastResult = { question_id: string; correct: boolean; correct_choice_id: string; choice_id: string };

// FRA-155: Words of the Day body, in the Library's words tab (FRA-264; on
// library v2 in FRA-282): the day's 5 words plus the 10-question practice.
// Practice state comes from the server (refresh-safe); answers post to the
// words endpoint only, never to attempts, so the streak is untouched (FRA-154).
export function DailyWordsSection({ token }: DailyWordsSectionProps) {
  const { data, error } = useApiResource<DailyWordsResponse>(dailyWordsPath(), token);
  const [answeredLocal, setAnsweredLocal] = React.useState<Record<string, { correct: boolean }>>({});
  const [focusId, setFocusId] = React.useState<string | null>(null);
  const [lastResult, setLastResult] = React.useState<LastResult | null>(null);
  const [retryingQuestionId, setRetryingQuestionId] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const [answerError, setAnswerError] = React.useState('');
  const headingId = React.useId();

  if (!token) return null;
  if (!data) {
    if (error) return null; // The page stays usable if today's words fail to load.
    return (
      <Panel tone="plain" aria-labelledby={headingId}>
        <SectionHeader id={headingId} eyebrow="Words of the day" title="Five new words for today" />
        <PageSkeleton label="Loading today's words…" layout="skills" count={4} />
      </Panel>
    );
  }
  if (!Array.isArray(data.words) || !data.words.length || !Array.isArray(data.questions)) return null;

  const answered: Record<string, { correct: boolean }> = { ...data.answered, ...answeredLocal };
  const answeredCount = Object.keys(answered).length;
  const completed = answeredCount >= data.total_questions && data.total_questions > 0;
  const current: WordQuestion | null = (focusId ? data.questions.find((q) => q.id === focusId) : null) || nextQuestion(data.questions, answered);
  const focusAnswered = current ? answered[current.id] : undefined;
  const showFeedback = Boolean(current && lastResult && lastResult.question_id === current.id);
  const correctChoiceText = current && lastResult ? current.choices.find((c) => c.id === lastResult.correct_choice_id)?.text : undefined;

  async function choose(choiceId: string) {
    if (!current || pending || (focusAnswered && retryingQuestionId !== current.id)) return;
    setPending(true);
    setAnswerError('');
    try {
      setFocusId(current.id); // Keep this question on screen for its feedback.
      const result = await apiPost<WordAnswerResponse>('/api/me/words/answers', { question_id: current.id, choice_id: choiceId, tz: browserTimeZone() }, token);
      setAnsweredLocal((prev) => ({ ...prev, [current.id]: { correct: result.correct } }));
      setLastResult({ question_id: current.id, correct: result.correct, correct_choice_id: result.correct_choice_id, choice_id: choiceId });
      setRetryingQuestionId(null);
    } catch {
      setAnswerError('Could not save that answer. Check your connection and try again.');
    } finally {
      setPending(false);
    }
  }

  function advance() {
    if (!current) return;
    const merged = { ...answered };
    const next = nextQuestion(data.questions, merged);
    setFocusId(next ? next.id : null);
    setLastResult(null);
    setRetryingQuestionId(null);
  }

  function retry() {
    if (!current || !lastResult || lastResult.correct) return;
    setRetryingQuestionId(current.id);
    setLastResult(null);
  }

  return (
    <Panel tone="plain" aria-labelledby={headingId}>
      <SectionHeader id={headingId} eyebrow={`Words of the day · ${data.level}`} title="Five new words for today" meta={practiceProgress(answeredCount, data.total_questions)} />
      <CardGrid min="2xs" stretch aria-label="Today's words">
        {data.words.map((word) => (
          <PhraseCard key={word.id} layout="stacked" label={wordMeta(word)} french={word.word} english={word.gloss} example={{ french: word.example_fr, english: word.example_en }} />
        ))}
      </CardGrid>
      {completed && !showFeedback && !retryingQuestionId ? (
        <Feedback tone="correct" title="Done for today" message="You finished today's words. Come back tomorrow for five new ones." />
      ) : current ? (
        <ExerciseShell variant="v2" eyebrow={questionHeading(current)}>
          <QuestionPrompt text={current.prompt} lang={current.type === 'word' ? 'en' : 'fr'} meaning={current.hint} />
          <OptionList
            options={current.choices.map((c) => ({ key: c.id, label: c.text }))}
            selectedKey={showFeedback && lastResult ? lastResult.choice_id : undefined}
            answered={showFeedback}
            correct={showFeedback && lastResult ? lastResult.correct : false}
            disabled={pending || showFeedback}
            onSelect={choose}
          />
          {answerError && <ErrorMessage message={answerError} />}
          {showFeedback && lastResult ? (
            <Feedback
              tone={lastResult.correct ? 'correct' : 'incorrect'}
              title={lastResult.correct ? 'Correct!' : 'Not quite.'}
              reveal={lastResult.correct ? undefined : correctChoiceText}
              revealLabel="Correct answer:"
              action={(
                <>
                  {lastResult.correct ? null : <Button variant="secondary" icon={RotateCcw} onClick={retry}>Retry</Button>}
                  <Button variant="solid" icon={ArrowRight} iconPosition="after" onClick={advance}>
                    {answeredCount >= data.total_questions ? 'Finish' : 'Next question'}
                  </Button>
                </>
              )}
            />
          ) : null}
        </ExerciseShell>
      ) : null}
    </Panel>
  );
}
