import React from 'react';
import { ArrowRight, BookOpen, Compass, Crosshair, Heart, Map, RotateCcw, Sparkles, Swords } from 'lucide-react';
import { apiGet, apiPost } from '../api/client.js';
import {
  AudioPlayer, Box, Button, Callout, ErrorMessage, ExerciseShell, ExpeditionFork, ExpeditionMap, Feedback, GameIntro, GameResult, GameRun, GlossList,
  OptionList, PageHeader, PageSkeleton, SectionHeader, Tag, Text, TrailProvisions, WordBank,
} from '../components/ui';
import type { ExpeditionRoute, GameFact } from '../components/ui';
import { getErrorMessage } from '../presenters/format.presenter.js';
import { EXPEDITION_PLACES } from '../presenters/play.presenter';
import type { ExpeditionProvisionResult, ExpeditionProvisions, ProvisionKind, PuzzleAnswer, PuzzleQuestion, PuzzleRun, PuzzleState, PuzzleSummary } from '../types';

// autostart: the Play page opens the screen straight into the run in
// progress ('resume') or a new one ('new'); the intro shows only if that fails.
type Props = { token: string | null; summary: PuzzleSummary | null; autostart?: 'resume' | 'new' | null; onBack: () => void; onUpdated: () => void };
type Answered = { correct: boolean; reveal: string; points: number; retry?: boolean; livesLost?: number };
const ROOT = '/api/me/puzzles/expedition/runs';
// The Play hero names the same stops (play.presenter).
const PLACES = EXPEDITION_PLACES;
const EMPTY_PROVISIONS: ExpeditionProvisions = { loupe: 0, second_chance: 0, dictionary: 0 };
const INTRO_FACTS: GameFact[] = [
  { icon: Heart, label: 'Three lives' }, { icon: Map, label: 'Ten encounters' }, { icon: Sparkles, label: 'Combos · Provisions · Boss gates' },
];

export function FrenchExpedition({ token, summary, autostart = null, onBack, onUpdated }: Props) {
  const [run, setRun] = React.useState<PuzzleRun | null>(null);
  const [question, setQuestion] = React.useState<PuzzleQuestion | null>(null);
  const [feedback, setFeedback] = React.useState<Answered | null>(null);
  const [feedbackKey, setFeedbackKey] = React.useState(0);
  const [hint, setHint] = React.useState<string | null>(null);
  const [wager, setWager] = React.useState(false);
  const [selectedTokens, setSelectedTokens] = React.useState<string[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');

  function enter(state: PuzzleState) {
    setRun(state.run); setQuestion(state.question); setFeedback(null); setSelectedTokens([]); setError('');
    setHint(null); setWager(false);
    onUpdated();
  }

  async function start() {
    if (!token || busy) return;
    setBusy(true); setError('');
    try { enter(await apiPost<PuzzleState>(ROOT, {}, token)); }
    catch (caught) { setError(getErrorMessage(caught)); }
    finally { setBusy(false); }
  }

  async function resume() {
    if (!token || !summary?.expedition_active || busy) return;
    setBusy(true); setError('');
    try { enter(await apiGet<PuzzleState>(`${ROOT}/${summary.expedition_active.id}`, token)); }
    catch (caught) { setError(getErrorMessage(caught)); }
    finally { setBusy(false); }
  }

  const launched = React.useRef(false);
  const [launching, setLaunching] = React.useState(Boolean(autostart));
  React.useEffect(() => {
    // Once per mount (the ref survives StrictMode's second effect run).
    if (!autostart || launched.current) return;
    launched.current = true;
    const launch = autostart === 'resume' && summary?.expedition_active ? resume : start;
    void launch().finally(() => setLaunching(false));
  }, []);

  async function answer(response: string | string[]) {
    if (!token || !run || !question || busy || feedback) return;
    setBusy(true); setError('');
    try {
      const result = await apiPost<PuzzleAnswer>(`${ROOT}/${run.id}/answer`, { question_id: question.id, response }, token);
      setRun(result.run);
      setQuestion(result.question ?? null);
      setFeedback({ correct: Boolean(result.correct), reveal: result.reveal || '', points: result.points ?? 0, retry: result.retry, livesLost: result.livesLost });
      setFeedbackKey((key) => key + 1);
      setHint(null);
      if (result.run.status !== 'active') onUpdated();
    } catch (caught) { setError(getErrorMessage(caught)); }
    finally { setBusy(false); }
  }

  async function useProvision(kind: ProvisionKind) {
    if (!token || !run || busy || feedback) return;
    setBusy(true); setError('');
    try {
      const result = await apiPost<ExpeditionProvisionResult>(`${ROOT}/${run.id}/provision`, { kind }, token);
      setRun(result.run);
      setQuestion(result.question);
      setHint(result.hint ?? null);
    } catch (caught) { setError(getErrorMessage(caught)); }
    finally { setBusy(false); }
  }

  async function choose(route: 'easy' | 'hard' | 'camp', wagered = false) {
    if (!token || !run || busy) return;
    setBusy(true); setError('');
    try { enter(await apiPost<PuzzleState>(`${ROOT}/${run.id}/route`, { route, wager: wagered }, token)); }
    catch (caught) { setError(getErrorMessage(caught)); }
    finally { setBusy(false); }
  }

  async function end() {
    if (!token || !run || busy) return;
    setBusy(true); setError('');
    try { enter(await apiPost<PuzzleState>(`${ROOT}/${run.id}/end`, {}, token)); }
    catch (caught) { setError(getErrorMessage(caught)); }
    finally { setBusy(false); }
  }

  function advance() {
    if (!feedback || !run) return;
    setFeedback(null); setSelectedTokens([]); setHint(null);
    if (run.status !== 'active') onUpdated();
  }

  const progress = run?.expedition;
  const step = progress?.step ?? 0;
  const combo = progress?.combo ?? 0;
  const provisions = progress?.provisions ?? EMPTY_PROVISIONS;
  const multiplier = combo >= 5 ? 3 : combo >= 3 ? 2 : 1;
  const trail = progress?.trail ?? [];
  const successes = trail.filter((item) => item.kind === 'success').length;
  const accuracy = run && run.answered > 0 ? Math.round(successes / run.answered * 100) : 0;
  const isBest = Boolean(run && run.status !== 'active' && run.score > 0 && run.score >= (summary?.expedition_best ?? 0));
  const showingResult = Boolean(run && run.status !== 'active' && !feedback);
  const atFork = Boolean(run?.status === 'active' && progress?.phase === 'fork' && !feedback);
  const atQuestion = Boolean(run?.status === 'active' && progress?.phase === 'question' && question && !feedback);
  const timeOfDay = step < 4 ? 'day' : step < 7 ? 'dusk' : 'night';

  const place = PLACES[Math.min(step, 9)];
  const heading = showingResult
    ? run?.end_reason === 'summit' ? 'You reached the summit.' : run?.end_reason === 'lives' ? 'The trail ends here.' : 'Expedition ended.'
    : atFork ? 'Choose your next path.'
      : feedback ? feedback.retry ? 'Seconde chance.' : feedback.correct ? 'A clear path ahead.' : 'Keep your footing.'
        : 'One step at a time.';
  const placed = question?.kind === 'word_order' ? selectedTokens.map((id) => question.tokens.findIndex((item) => item.id === id)) : [];
  const routes: ExpeditionRoute[] = [
    { kind: 'easy', eyebrow: 'The gentle trail', title: 'Take it easy', line: 'Lower difficulty · +1 point' },
    { kind: 'hard', eyebrow: 'The high road', title: 'Push onward', line: `Higher difficulty · +${wager ? 6 : 3} points` },
    { kind: 'camp', eyebrow: 'The rest stop', title: 'Make camp', line: run && run.lives_left === run.lives ? 'Full hearts · next question +1 point' : 'Restore one life · next question +1 point' },
  ];

  return <GameRun onBack={onBack}>
    {!run && launching && <PageSkeleton label="Starting your expedition…" layout="list" count={1} />}
    {!run && !launching && <GameIntro
      eyebrow="The path is yours" icon={Compass} title="A new route through French, every time."
      line="Ten encounters stand between you and the summit. Chain correct answers for combo multipliers, spend trail provisions, hunt down your bounties, face the Gardiens — or wager it all on the high road."
      facts={INTRO_FACTS} art="summit"
      actions={<>
        {summary?.expedition_active && <Button variant="solid" icon={ArrowRight} onClick={() => void resume()} disabled={busy}>Resume expedition</Button>}
        <Button variant={summary?.expedition_active ? 'secondary' : 'solid'} icon={Compass} onClick={() => void start()} disabled={busy}>{busy ? 'Preparing…' : 'Begin expedition'}</Button>
      </>}
    />}
    {run && <>
      <PageHeader variant="v2" eyebrow={`French Expedition · ${showingResult ? 'journey complete' : place}`} title={heading}
        aside={run.status === 'active' ? <Button variant="secondary" onClick={() => void end()} disabled={busy}>End run</Button> : undefined} />
      <ExpeditionMap step={step} trail={trail} complete={showingResult} place={place}
        score={run.score} livesLeft={run.lives_left} livesTotal={run.lives} combo={combo} timeOfDay={timeOfDay}
        result={feedback ? (feedback.correct ? 'correct' : 'wrong') : null} resultKey={feedbackKey}
        summit={showingResult && run.end_reason === 'summit'}
        sheet={atFork ? <ExpeditionFork title="Choose your path, voyageur." routes={routes} disabled={busy}
          onChoose={(kind) => void choose(kind, kind === 'hard' && wager)}
          wager={{ on: wager, label: wager ? 'Double or nothing ON · 6 pts · a miss costs 2 lives' : 'Double or nothing? 6 pts · a miss costs 2 lives', onToggle: () => setWager((on) => !on) }} /> : null}>
        {atQuestion && question && <ExerciseShell eyebrow={`Encounter ${step + 1} · ${place} · ${question.kind === 'word_order' ? 'Build the sentence' : 'Choose the answer'}`}>
          <Box display="flex" gap="sm" wrap>
            {question.boss && <Tag tone="coral" icon={Swords}>Gardien · +2</Tag>}
            {question.bounty && <Tag tone="lime" icon={Crosshair}>Prime · +2</Tag>}
            <Tag>{`${question.level} · +${progress?.reward ?? 1}${multiplier > 1 ? ` ×${multiplier}` : ''} pts`}</Tag>
          </Box>
          <Text as="h2">{question.prompt}</Text>
          {question.context && <Text variant="muted">{question.context}</Text>}
          {question.instructions && <Text variant="note">{question.instructions}</Text>}
          {question.audio_url && <AudioPlayer src={question.audio_url} />}
          <TrailProvisions loupe={provisions.loupe} dictionary={provisions.dictionary} secondChance={provisions.second_chance > 0}
            loupeDisabled={busy || provisions.loupe === 0 || question.kind !== 'choice'} dictionaryDisabled={busy || provisions.dictionary === 0}
            onLoupe={() => void useProvision('loupe')} onDictionary={() => void useProvision('dictionary')} />
          {hint && <Callout tone="info" icon={BookOpen}>{hint}</Callout>}
          {question.kind === 'choice' && <OptionList options={question.choices.map((choice) => ({ key: choice.id, label: choice.text }))}
            disabled={busy} onSelect={(choiceId) => void answer(choiceId)} />}
          {question.kind === 'word_order' && <>
            <WordBank tokens={question.tokens.map((item) => item.text)} placed={placed}
              onPlace={(index) => { if (!busy) setSelectedTokens((old) => [...old, question.tokens[index].id]); }}
              onRemove={(index) => { if (!busy) setSelectedTokens((old) => old.filter((id) => id !== question.tokens[index].id)); }}
              hint="Tap the words to build your answer." />
            <Box display="flex" gap="md" wrap>
              <Button variant="solid" disabled={busy || selectedTokens.length !== question.tokens.length} onClick={() => void answer(selectedTokens.map((id) => question.tokens.find((item) => item.id === id)?.text || ''))}>Check answer</Button>
            </Box>
          </>}
        </ExerciseShell>}
        {feedback && <Feedback tone={feedback.retry ? 'info' : feedback.correct ? 'correct' : 'incorrect'}
          title={feedback.retry ? 'Seconde chance — your life is spared.' : feedback.correct ? `Well done. +${feedback.points} ${feedback.points === 1 ? 'point' : 'points'}.${combo >= 3 ? ` Combo ×${multiplier} !` : ''}` : (feedback.livesLost ?? 1) > 1 ? 'Two lives lost. The mountain is cruel.' : 'A life lost. The journey continues.'}
          message={feedback.retry ? 'Try this encounter again.' : undefined}
          revealLabel={feedback.retry ? undefined : 'The answer was'} reveal={feedback.retry ? undefined : feedback.reveal}
          action={<Button variant="solid" icon={ArrowRight} iconPosition="after" onClick={advance}>{feedback.retry ? 'Try again' : run.status !== 'active' ? 'See journey' : feedback.correct ? 'Choose your path' : 'Continue onward'}</Button>} />}
      </ExpeditionMap>
      {showingResult && <GameResult
        line={`${run.end_reason === 'summit' ? 'You crossed all ten encounters.' : `You made it through ${step} of 10 encounters.`} The next trail will be different.`}
        score={run.score} scoreLabel="expedition points" best={isBest ? 'New personal best' : null}
        stats={[
          { label: 'Best combo', value: run.best_combo }, { label: 'Accuracy', value: `${accuracy}%` },
          { label: 'Bounties', value: progress?.bountiesCleared ?? 0 }, { label: 'Gardiens', value: progress?.bossesBeaten ?? 0 },
        ]}
        actions={<>
          <Button variant="solid" icon={RotateCcw} onClick={() => setRun(null)}>Explore again</Button>
          <Button variant="ghost" onClick={onBack}>All games</Button>
        </>}>
        {(progress?.misses?.length ?? 0) > 0 && <>
          <SectionHeader level={2} size="sm" title="Les mots recherchés" meta="The ones that got away — drill them in Practice." />
          <GlossList aria-label="Missed answers" items={(progress?.misses ?? []).map((miss, index) => ({ id: String(index), term: miss.prompt, gloss: miss.reveal }))} />
        </>}
      </GameResult>}
    </>}
    {error && <ErrorMessage message={error} />}
  </GameRun>;
}
