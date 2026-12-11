import React from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { apiPost, type PlacementResponse } from '../api/client.js';
import { getErrorMessage } from '../presenters/format.presenter.js';
import { shuffle } from '../presenters/collections.presenter.js';
import { PLACEMENT_QUESTIONS, placementResult, questionLabel, type PlacementChoice, type PlacementResult } from '../presenters/placement.presenter';
import { ActionStatus, Box, Button, ChoiceCardGroup, Meter, Panel, RequestStatus, SectionHeader } from './ui';

type PlacementQuizProps = {
  token: string | null;
  // Called once the level is saved (POST /api/me/placement).
  onPlaced: (result: PlacementResult) => void;
};

const SAVE_TIMEOUT_MS = 30000;
const SLOW_MS = 10000;

// FRA-250: the ten-question placement quiz, one question at a time. Pick an
// answer, then Next; the last Next saves the level. Used by onboarding step 2
// and the /app/placement retake. The API is unchanged.
export function PlacementQuiz({ token, onPlaced }: PlacementQuizProps) {
  const [index, setIndex] = React.useState(0);
  const [answers, setAnswers] = React.useState<string[]>([]);
  const [options] = React.useState<PlacementChoice[][]>(() => PLACEMENT_QUESTIONS.map(question => shuffle(question.choices)));
  const [saving, setSaving] = React.useState(false);
  const [slow, setSlow] = React.useState(false);
  const [error, setError] = React.useState('');
  const savingRef = React.useRef(false);
  const headingId = React.useId();
  const total = PLACEMENT_QUESTIONS.length;
  const question = PLACEMENT_QUESTIONS[index];
  const chosen = answers[index] ?? null;
  const last = index === total - 1;

  async function submit(final: string[]): Promise<void> {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError('');
    setSlow(false);
    const result = placementResult(final);
    const slowTimer = setTimeout(() => setSlow(true), SLOW_MS);
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        apiPost<PlacementResponse>('/api/me/placement', { level: result.level }, token),
        new Promise<PlacementResponse>((_resolve, reject) => {
          timeout = setTimeout(() => reject(new Error('This is taking too long. Your answers are kept here; please retry.')), SAVE_TIMEOUT_MS);
        }),
      ]);
      onPlaced(result);
    } catch (requestError) {
      setError(requestError instanceof Error ? getErrorMessage(requestError) : 'Could not save your level. Please retry.');
    } finally {
      clearTimeout(slowTimer);
      clearTimeout(timeout);
      savingRef.current = false;
      setSaving(false);
      setSlow(false);
    }
  }

  function next(): void {
    if (!chosen || saving) return;
    if (last) void submit(answers);
    else setIndex(index + 1);
  }

  return (
    <Panel tone="plain" aria-labelledby={headingId}>
      <Meter label={questionLabel(index, total)} value={(index / total) * 100} valueLabel={`${total - index} left`} size="sm" />
      <SectionHeader id={headingId} title={question.prompt} titleLang="fr" meta="Pick the answer that fits the gap." />
      <ChoiceCardGroup
        key={index}
        label={`${questionLabel(index, total)}: ${question.prompt}`}
        options={options[index].map(choice => ({ value: choice.key, title: choice.text }))}
        value={chosen}
        onChange={key => setAnswers(current => current.map((answer, at) => (at === index ? key : answer)).concat(index >= current.length ? [key] : []))}
        columns={2}
        lang="fr"
        disabled={saving}
        autoFocus={index > 0}
      />
      <Box display="flex" wrap gap="sm" align="center">
        <Button variant="solid" icon={ArrowRight} iconPosition="after" disabled={!chosen || saving} onClick={next}>
          {last ? 'See my level' : 'Next question'}
        </Button>
        {index > 0 ? <Button variant="ghost" icon={ArrowLeft} disabled={saving} onClick={() => setIndex(index - 1)}>Previous question</Button> : null}
        {saving ? <ActionStatus label="Saving your level…" /> : null}
      </Box>
      <RequestStatus label="Placement" slow={slow} error={error} onRetry={() => void submit(answers)} />
    </Panel>
  );
}
