import React from 'react';
import { ArrowRight, Clock3, Flame, Heart, Mountain, RotateCcw, Zap } from 'lucide-react';
import { apiGet, apiPost } from '../api/client.js';
import { getErrorMessage } from '../presenters/format.presenter.js';
import {
  RUSH_LIVES, RUSH_MINUTES, expeditionRunState, personalBests, pointsLabel, raceCodeProblem, rushBest, rushLivesLabel, rushMinutesLabel,
  rushModeNote, rushOptionValue,
} from '../presenters/play.presenter';
import type { RushLives, RushMinutes } from '../presenters/play.presenter';
import { viewPaths } from '../routing';
import type { PuzzleAnswer, PuzzleQuestion, PuzzleRun, PuzzleState, PuzzleSummary } from '../types';
import {
  AudioPlayer, BestsStrip, Box, Button, CardGrid, ErrorMessage, ExerciseShell, Feedback, GameCard, GameHero, GameResult, GameRun, LivesLeft,
  Meter, OptionList, PageHeader, PageSkeleton, RaceJoin, RequestStatus, SegmentedControl, StatTile, Text, WordBank,
} from '../components/ui';
import type { GameConfirm } from '../components/ui';
import type { NavigateHandler } from '../components/ui/AppLink';
import { VerbSprint } from './VerbSprint';
import { FrenchExpedition } from './FrenchExpedition';

type Stage = 'gallery' | 'playing' | 'over' | 'verb' | 'expedition';
type Autostart = 'resume' | 'new';
type Answered = { correct: boolean; reveal: string; next: PuzzleQuestion | null; selected: string | null };
type Props = { token: string | null; onNavigate: NavigateHandler };

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const KIND_LABELS: Record<string, string> = {
  multiple_choice: 'Choose the answer', word_order: 'Build the sentence', reading: 'Reading', listening: 'Listening',
};
const LIFE_OPTIONS = RUSH_LIVES.map(lives => ({ value: rushOptionValue(lives), label: rushLivesLabel(lives), icon: Heart }));
const CLOCK_OPTIONS = RUSH_MINUTES.map(minutes => ({ value: rushOptionValue(minutes), label: rushMinutesLabel(minutes), icon: Clock3 }));
const BEST_ICONS = { rush: Zap, sprint: Flame, expedition: Mountain };
const EXPEDITION_REWARDS = [
  { label: 'the gentle trail', value: '+1' },
  { label: 'the high road', value: '+3' },
  { label: 'make camp', value: '+1 life' },
];
const SPRINT_FACTS = [
  { value: '1 min', label: 'One round' },
  { value: 'Present', label: 'Tense in play' },
  { value: 'Streaks', label: 'A miss resets' },
];
const RACE_STEPS = [
  'Create a room and pick the rules: lives or a timer.',
  'Send the invite link or show the QR code. Friends join with a name.',
  'First to the finish has bragging rights.',
];

function clockLabel(milliseconds: number) {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function Puzzles({ token, onNavigate }: Props) {
  const [stage, setStage] = React.useState<Stage>('gallery');
  const [summary, setSummary] = React.useState<PuzzleSummary | null>(null);
  const [run, setRun] = React.useState<PuzzleRun | null>(null);
  const [question, setQuestion] = React.useState<PuzzleQuestion | null>(null);
  const [summaryError, setSummaryError] = React.useState('');
  const [lives, setLives] = React.useState<RushLives>(3);
  const [minutes, setMinutes] = React.useState<RushMinutes>(3);
  const [autostart, setAutostart] = React.useState<Autostart>('new');
  const [confirming, setConfirming] = React.useState<'rush' | 'sprint' | 'expedition' | null>(null);
  const [raceCode, setRaceCode] = React.useState('');
  const [raceBusy, setRaceBusy] = React.useState<'create' | 'join' | null>(null);
  const [joinError, setJoinError] = React.useState('');
  const [createError, setCreateError] = React.useState('');
  const [selectedTokens, setSelectedTokens] = React.useState<string[]>([]);
  const [feedback, setFeedback] = React.useState<Answered | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [now, setNow] = React.useState(Date.now());
  const [clockOffset, setClockOffset] = React.useState(0);
  const settlingTimer = React.useRef(false);
  const nextTimerCheck = React.useRef(0);

  const refreshSummary = React.useCallback(async () => {
    if (!token) return;
    try { setSummary(await apiGet<PuzzleSummary>('/api/me/puzzles', token)); setSummaryError(''); }
    catch (caught) { setSummaryError(getErrorMessage(caught)); }
  }, [token]);

  React.useEffect(() => { void refreshSummary(); }, [refreshSummary]);
  React.useEffect(() => {
    if (stage !== 'playing' || !run?.expires_at || run.status !== 'active') return;
    const interval = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(interval);
  }, [stage, run?.expires_at, run?.status]);
  React.useEffect(() => {
    if (stage !== 'playing' || !run?.expires_at || run.status !== 'active' ||
      Date.parse(run.expires_at) > now + clockOffset || settlingTimer.current ||
      Date.now() < nextTimerCheck.current || !token) return;
    settlingTimer.current = true;
    apiGet<PuzzleState>(`/api/me/puzzles/runs/${run.id}`, token)
      .then((state) => {
        setRun(state.run); setClockOffset(Date.parse(state.run.server_now) - Date.now());
        if (state.run.status !== 'active') { setStage('over'); setFeedback(null); void refreshSummary(); }
      })
      .catch((caught) => { nextTimerCheck.current = Date.now() + 3000; setError(getErrorMessage(caught)); })
      .finally(() => { settlingTimer.current = false; });
  }, [stage, run?.id, run?.expires_at, run?.status, now, clockOffset, token, refreshSummary]);

  function enterRun(state: PuzzleState) {
    setRun(state.run); setClockOffset(Date.parse(state.run.server_now) - Date.now());
    setQuestion(state.question); setSelectedTokens([]); setFeedback(null);
    setError(''); setNow(Date.now()); settlingTimer.current = false; nextTimerCheck.current = 0;
    setStage(state.run.status === 'active' ? 'playing' : 'over');
  }

  async function start() {
    if (!token || busy) return;
    setBusy(true); setError(''); setConfirming(null);
    try {
      enterRun(await apiPost<PuzzleState>('/api/me/puzzles/runs', { lives, minutes }, token));
      void refreshSummary();
    } catch (caught) { setError(getErrorMessage(caught)); }
    finally { setBusy(false); }
  }

  async function resume() {
    if (!token || !summary?.active || busy) return;
    setBusy(true); setError('');
    try { enterRun(await apiGet<PuzzleState>(`/api/me/puzzles/runs/${summary.active.id}`, token)); }
    catch (caught) { setError(getErrorMessage(caught)); }
    finally { setBusy(false); }
  }

  async function submit(response: string | string[], selected: string | null = null) {
    if (!token || !run || !question || busy || feedback) return;
    setBusy(true); setError('');
    try {
      const result = await apiPost<PuzzleAnswer>(`/api/me/puzzles/runs/${run.id}/answer`,
        { question_id: question.id, response }, token);
      setRun(result.run); setClockOffset(Date.parse(result.run.server_now) - Date.now());
      if (result.timed_out || result.correct === undefined) {
        setStage('over'); void refreshSummary();
      } else {
        setFeedback({ correct: result.correct, reveal: result.reveal || '', next: result.question, selected });
        if (result.run.status !== 'active') void refreshSummary();
      }
    } catch (caught) { setError(getErrorMessage(caught)); }
    finally { setBusy(false); }
  }

  function advance() {
    if (!feedback || !run) return;
    if (run.status !== 'active' || !feedback.next) { setFeedback(null); setStage('over'); void refreshSummary(); return; }
    setQuestion(feedback.next); setSelectedTokens([]); setFeedback(null);
  }

  async function leave() {
    if (!token || !run || busy) return;
    setBusy(true); setError('');
    try {
      const result = await apiPost<PuzzleState>(`/api/me/puzzles/runs/${run.id}/end`, {}, token);
      setRun(result.run); setFeedback(null); setStage('over'); void refreshSummary();
    } catch (caught) { setError(getErrorMessage(caught)); }
    finally { setBusy(false); }
  }

  // Verb Sprint and Expedition run in their own screens; the hub opens
  // them straight into the run in progress or a new one.
  function openGame(game: 'verb' | 'expedition', intent: Autostart) {
    setConfirming(null); setError(''); setAutostart(intent); setStage(game);
  }

  async function createRace() {
    if (!token || raceBusy) return;
    setRaceBusy('create'); setCreateError('');
    try {
      const created = await apiPost<{ room: { code: string } }>('/api/races', {}, token);
      onNavigate(`${viewPaths.race}/${encodeURIComponent(created.room.code)}`);
    } catch (caught) { setCreateError(getErrorMessage(caught)); setRaceBusy(null); }
  }

  // Joins with the learner's account name, as the host's room is named;
  // the server's message explains a code that is wrong, full or started.
  async function joinRace() {
    if (!token || raceBusy) return;
    const code = raceCode.trim();
    const problem = raceCodeProblem(code);
    if (problem) { setJoinError(problem); return; }
    setRaceBusy('join'); setJoinError('');
    try {
      await apiPost(`/api/races/${encodeURIComponent(code)}/join`, {}, token);
      onNavigate(`${viewPaths.race}/${encodeURIComponent(code)}`);
    } catch (caught) { setJoinError(getErrorMessage(caught)); setRaceBusy(null); }
  }

  const remaining = run?.expires_at ? Math.max(0, Date.parse(run.expires_at) - now - clockOffset) : null;
  const priorBest = run ? summary?.records.find((record) => record.lives === run.lives && record.minutes === run.minutes)?.best ?? 0 : 0;
  const newBest = Boolean(summary && run && run.score > 0 && run.score >= priorBest);
  const currentLevel = question?.level || LEVELS[Math.min(5, Math.floor((run?.score || 0) / 4))];
  const levelIndex = Math.max(0, LEVELS.indexOf(currentLevel));

  if (stage === 'gallery') {
    return <PlayHub
      summary={summary} summaryError={summaryError} onRetry={() => void refreshSummary()}
      lives={lives} minutes={minutes} onLives={setLives} onMinutes={setMinutes}
      busy={busy} error={error} confirming={confirming} onConfirming={setConfirming}
      onStartRush={() => void start()} onResumeRush={() => void resume()} onOpen={openGame}
      race={{ code: raceCode, onCode: (code) => { setRaceCode(code); setJoinError(''); }, busy: raceBusy, joinError, createError, onCreate: () => void createRace(), onJoin: () => void joinRace(), onRooms: () => onNavigate(viewPaths.race) }}
    />;
  }

  const backToGames = () => { setStage('gallery'); setError(''); void refreshSummary(); };
  if (stage === 'expedition') return <FrenchExpedition token={token} summary={summary} autostart={autostart} onBack={backToGames} onUpdated={refreshSummary} />;
  if (stage === 'verb') return <VerbSprint token={token} summary={summary} autostart={autostart} onBack={backToGames} onUpdated={refreshSummary} />;

  const placed = question?.kind === 'word_order' ? selectedTokens.map((id) => question.tokens.findIndex((item) => item.id === id)) : [];
  return <GameRun onBack={backToGames}>
    {stage === 'playing' && run && question && <>
      <PageHeader variant="v2" eyebrow={`French Rush · question ${run.answered + (feedback ? 0 : 1)}`} title="Keep going."
        aside={<Button variant="secondary" onClick={() => void leave()} disabled={busy}>End run</Button>} />
      <CardGrid min="xs" aria-label="Your run">
        <StatTile label="Score" value={run.score} />
        <StatTile label="Lives left" value={<LivesLeft left={run.lives_left} total={run.lives} />} />
        <StatTile label="Time left" value={remaining === null ? '∞' : clockLabel(remaining)} tone={remaining !== null && remaining < 30000 ? 'alert' : 'plain'} />
      </CardGrid>
      <Meter label="Level" value={(levelIndex + 1) / LEVELS.length * 100} valueLabel={currentLevel} />
      <ExerciseShell eyebrow={`${KIND_LABELS[question.type] || (question.kind === 'word_order' ? 'Build the sentence' : 'Choose the answer')} · ${question.level}`}>
        <Text as="h2">{question.prompt}</Text>
        {question.context && <Text variant="muted">{question.context}</Text>}
        {question.instructions && <Text variant="note">{question.instructions}</Text>}
        {question.audio_url && <AudioPlayer src={question.audio_url} />}
        {question.kind === 'choice' && <OptionList
          options={question.choices.map((choice) => ({ key: choice.id, label: choice.text }))}
          selectedKey={feedback?.selected ?? undefined} answered={Boolean(feedback)} correct={feedback?.correct ?? false}
          disabled={busy || Boolean(feedback)} onSelect={(choiceId) => void submit(choiceId, choiceId)} />}
        {question.kind === 'word_order' && <>
          <WordBank tokens={question.tokens.map((item) => item.text)} placed={placed}
            onPlace={(index) => { if (!busy) setSelectedTokens((previous) => [...previous, question.tokens[index].id]); }}
            onRemove={(index) => { if (!busy) setSelectedTokens((previous) => previous.filter((id) => id !== question.tokens[index].id)); }}
            state={feedback ? feedback.correct ? 'correct' : 'incorrect' : 'idle'} hint="Tap the words below to build your sentence." />
          {!feedback && <Box display="flex" gap="md" wrap>
            <Button variant="ghost" disabled={!selectedTokens.length || busy} onClick={() => setSelectedTokens((previous) => previous.slice(0, -1))}>Undo last</Button>
            <Button variant="solid" disabled={busy || selectedTokens.length !== question.tokens.length} onClick={() => void submit(selectedTokens.map((id) => question.tokens.find((item) => item.id === id)?.text || ''))}>{busy ? 'Checking…' : 'Check answer'}</Button>
          </Box>}
        </>}
        {feedback && <Feedback tone={feedback.correct ? 'correct' : 'incorrect'} title={feedback.correct ? 'That’s right! +1 point' : 'Not quite. One life lost.'}
          revealLabel="Answer:" reveal={feedback.reveal}
          action={<Button variant="solid" onClick={advance} icon={ArrowRight} iconPosition="after">{run.status === 'active' ? 'Next question' : 'See results'}</Button>} />}
      </ExerciseShell>
    </>}

    {stage === 'over' && run && <GameResult
      eyebrow="French Rush · run complete"
      title={run.end_reason === 'time' ? 'Time’s up.' : run.end_reason === 'lives' ? 'No lives left.' : run.end_reason === 'questions_exhausted' ? 'You cleared the board!' : 'Run ended.'}
      line={`You got ${run.score} question${run.score === 1 ? '' : 's'} right. Every attempt helps you get sharper.`}
      score={run.score} scoreLabel="correct answers" best={newBest ? 'Your best with these rules' : null}
      stats={[
        { label: 'Correct', value: run.score }, { label: 'Missed', value: run.answered - run.score },
        { label: 'Lives', value: run.lives }, { label: 'Clock', value: run.minutes ? `${run.minutes} min` : 'Unlimited' },
      ]}
      actions={<>
        <Button variant="solid" icon={RotateCcw} onClick={() => void start()} disabled={busy}>{busy ? 'Starting…' : 'Play again'}</Button>
        <Button variant="ghost" onClick={() => { setStage('gallery'); setError(''); }}>All games</Button>
      </>}
    />}
    {error && <ErrorMessage message={error} />}
  </GameRun>;
}

type ConfirmGame = 'rush' | 'sprint' | 'expedition';
type RaceHub = {
  code: string; onCode: (code: string) => void; busy: 'create' | 'join' | null; joinError: string; createError: string;
  onCreate: () => void; onJoin: () => void; onRooms: () => void;
};
type PlayHubProps = {
  summary: PuzzleSummary | null; summaryError: string; onRetry: () => void;
  lives: RushLives; minutes: RushMinutes; onLives: (lives: RushLives) => void; onMinutes: (minutes: RushMinutes) => void;
  busy: boolean; error: string;
  confirming: ConfirmGame | null; onConfirming: (game: ConfirmGame | null) => void;
  onStartRush: () => void; onResumeRush: () => void; onOpen: (game: 'verb' | 'expedition', intent: Autostart) => void;
  race: RaceHub;
};

// FRA-265: the Play page. Expedition leads; Rush and Sprint sit side by
// side; Race closes. A run in progress offers Continue, and a new run asks
// before it replaces one.
function PlayHub({
  summary, summaryError, onRetry, lives, minutes, onLives, onMinutes, busy, error, confirming, onConfirming, onStartRush, onResumeRush, onOpen, race,
}: PlayHubProps) {
  const header = <PageHeader
    variant="v2"
    title="Play"
    lede="Short games that keep your French moving. Each one starts easy and gets harder as you score."
    aside={summary ? <BestsStrip label="Your personal bests" items={personalBests(summary).map(entry => ({ label: entry.label, value: entry.value, icon: BEST_ICONS[entry.game] }))} /> : null}
  />;
  if (!summary) {
    return <Box as="section" direction="column" gap="lg">
      {header}
      {summaryError ? <RequestStatus label="Games" error={summaryError} onRetry={onRetry} /> : <PageSkeleton label="Loading games…" />}
    </Box>;
  }
  const confirm = (game: ConfirmGame, text: string, confirmLabel: string, cancelLabel: string, onConfirm: () => void): GameConfirm | null =>
    confirming === game ? { text, confirmLabel, cancelLabel, onConfirm, onCancel: () => onConfirming(null), busy } : null;
  const trail = summary.expedition_active ? expeditionRunState(summary.expedition_active) : null;
  const rush = summary.active;
  const sprint = summary.verb_active;
  const best = rushBest(summary.records, lives, minutes);
  return <Box as="section" direction="column" gap="lg">
    {header}
    <GameHero
      eyebrow="The choose-your-path game"
      status={trail ? 'Run in progress' : null}
      title="French Expedition"
      text="Ten encounters stand between you and the summit. Take the gentle trail, risk the high road for more points, or make camp to win back a life."
      run={trail ? { heading: trail.heading, livesLeft: trail.livesLeft, lives: trail.lives, combo: trail.combo, points: trail.points, done: trail.encounter - 1, total: trail.total } : null}
      idle={summary.expedition_best > 0 ? `Your best: ${pointsLabel(summary.expedition_best)}` : 'Three lives, ten encounters, one summit.'}
      rewardsLabel="At each fork:"
      rewards={EXPEDITION_REWARDS}
      map={trail ? { step: trail.encounter - 1, label: `You · The ${trail.place}` } : null}
      primary={trail
        ? { label: `Continue from the ${trail.place}`, onClick: () => onOpen('expedition', 'resume'), icon: ArrowRight }
        : { label: 'Start the trail', onClick: () => onOpen('expedition', 'new'), icon: ArrowRight }}
      secondary={trail ? { label: 'Start a new trail', onClick: () => onConfirming('expedition') } : null}
      confirm={trail ? confirm('expedition', `Your trail at the ${trail.place} (${trail.points}) ends if you start a new one.`, 'Start a new trail', 'Keep my trail', () => onOpen('expedition', 'new')) : null}
    />
    <CardGrid min="lg">
      <GameCard
        art={{ kind: 'rush', lives, clock: minutes === null ? 'No clock' : `${minutes}:00` }}
        eyebrow="The endurance game"
        title="French Rush"
        text="Quick questions, one after another: pick the word, listen, put words in order. Miss one and you lose a life. It starts easy and gets trickier the longer you last."
        note={rushModeNote(lives)}
        best={{ label: 'Best with these rules', value: best === null ? 'No runs yet' : `${best} correct` }}
        primary={rush
          ? { label: 'Continue run', onClick: onResumeRush, icon: ArrowRight, disabled: busy }
          : { label: busy ? 'Starting…' : 'Start French Rush', onClick: onStartRush, icon: ArrowRight, disabled: busy }}
        secondary={rush ? { label: 'Start a new run', onClick: () => onConfirming('rush'), disabled: busy } : null}
        confirm={rush ? confirm('rush', `Your run in progress (${rush.score} correct) ends if you start a new one with these rules.`, 'Start a new run', 'Keep my run', onStartRush) : null}
      >
        <SegmentedControl label="Lives" showLabel size="sm" options={LIFE_OPTIONS} value={rushOptionValue(lives)}
          onChange={value => { const index = RUSH_LIVES.findIndex(option => rushOptionValue(option) === value); if (index >= 0) onLives(RUSH_LIVES[index]); }} />
        <SegmentedControl label="Clock" showLabel size="sm" options={CLOCK_OPTIONS} value={rushOptionValue(minutes)}
          onChange={value => { const index = RUSH_MINUTES.findIndex(option => rushOptionValue(option) === value); if (index >= 0) onMinutes(RUSH_MINUTES[index]); }} />
      </GameCard>
      <GameCard
        art={{ kind: 'sprint' }}
        eyebrow="The speed game"
        title="Verb Sprint"
        text="Race through present-tense conjugations. Correct answers build your streak; a miss resets it, but the clock keeps running."
        facts={SPRINT_FACTS}
        best={{ label: 'Your best', value: summary.verb_best > 0 ? `${summary.verb_best} correct` : 'No rounds yet' }}
        primary={sprint
          ? { label: 'Continue round', onClick: () => onOpen('verb', 'resume'), icon: ArrowRight }
          : { label: 'Play Verb Sprint', onClick: () => onOpen('verb', 'new'), icon: ArrowRight }}
        secondary={sprint ? { label: 'Start a new round', onClick: () => onConfirming('sprint') } : null}
        confirm={sprint ? confirm('sprint', `Your round in progress (${sprint.score} correct) ends if you start a new one.`, 'Start a new round', 'Keep my round', () => onOpen('verb', 'new')) : null}
      />
    </CardGrid>
    <RaceJoin
      eyebrow="Play together · up to 5 players"
      title="Race a friend"
      steps={RACE_STEPS}
      caption="Same questions for everyone, each at their own pace"
      create={{ label: race.busy === 'create' ? 'Creating…' : 'Create a race', onClick: race.onCreate, disabled: Boolean(race.busy) }}
      rooms={{ label: 'Your race rooms', onClick: race.onRooms }}
      createError={race.createError || null}
      code={race.code}
      onCodeChange={race.onCode}
      onJoin={race.onJoin}
      joining={race.busy === 'join'}
      error={race.joinError || null}
    />
    {error ? <ErrorMessage message={error} /> : null}
  </Box>;
}
