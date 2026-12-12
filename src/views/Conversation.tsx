import React from 'react';
import { ArrowLeft, ClipboardCheck, Eye, EyeOff, Lightbulb, RefreshCw } from 'lucide-react';
import { useApiResource } from '../hooks/useApi';
import { queryCount, viewPaths } from '../routing';
import { useAudioRecorder } from '../hooks/useAudioRecorder';
import { SPEECH_MAX_SECONDS, speechLimitLabel } from '../../shared/speech-limits.js';
import { useSpeech } from '../hooks/useSpeech';
import type { ConversationTargetsResponse, ContentFeedbackResult } from '../api/client';
import type { ConversationLine, TurnRewrite } from '../types';
import { ApiError, requestContentFeedback, requestConversationTurn, uploadConversationSpeech } from '../api/client';
import {
  composerStatus, conversationPartner, goalsUsed, partnerMeta, spokenLabel, usedLabel,
} from '../presenters/conversation.presenter';
import {
  AudioPlayer, Box, Button, CardGrid, ChatBubble, CheckRow, ConversationThread, ErrorMessage, Page, PageSkeleton, Panel,
  PhraseCard, SectionHeader, SplitLayout, StatTile, Text, TurnNote, VoiceComposer,
} from '../components/ui';
import type { NavigateHandler } from '../components/ui/AppLink';
import { ConversationReview, type ReviewTurn } from '../components/ConversationReview';

type Feedback = ContentFeedbackResult['feedback'];

// What a partner reply was asked with, kept so a failed reply can be retried.
type ReplyRequest = { learnerId: number; text: string; history: ConversationLine[] };

// One turn of the chat after the opener: yours, then the partner's reply (FRA-287).
type Turn = {
  id: number;
  from: 'partner' | 'you';
  text: string;
  // Your turns: a listen-back copy of the recording and how long it was.
  audioUrl?: string;
  seconds?: number;
  status: 'transcribing' | 'feedback' | 'replying' | 'done' | 'error';
  feedback?: Feedback;
  error?: string;
  // Your turns: the partner's rewrite and the goals the reply says you used.
  better?: TurnRewrite | null;
  goals?: string[];
  // Partner turns: the request behind the reply.
  request?: ReplyRequest;
};

// Today's date in UTC, the day the server counts partner replies by.
const utcDay = () => new Date(Date.now()).toISOString().slice(0, 10);

type ConversationProps = {
  token?: string | null;
  // The question-types showcase: a fixed scenario, feedback simulated locally.
  previewData?: ConversationTargetsResponse;
  onNavigate?: NavigateHandler;
};

// FRA-286: the speaking partner as a conversation. The partner opens, the
// learner answers by voice (or types), and each answer gets a transcript
// bubble with a feedback note under it.
export function Conversation({ token, previewData, onNavigate }: ConversationProps) {
  // ?pick= opens the scenario a Today or Practice link promised (FRA-254).
  const [pick, setPick] = React.useState(() => queryCount(window.location.search, 'pick') ?? 0);
  const resource = useApiResource<ConversationTargetsResponse>(`/api/me/conversation-targets?pick=${pick}`, token);
  // Only this pick's scenario counts. While New scenario refetches, the hook
  // keeps the last response: it must not grade the new partner's turns, and a
  // failed refetch shows its error instead of the old scenario.
  const settled = resource.status === 'success-data' || resource.status === 'success-empty';
  const data = previewData ?? (settled ? resource.data : null);
  const waiting = !previewData && (resource.loading || resource.refreshing);
  const error = previewData ? '' : resource.error;
  const partner = conversationPartner(pick);
  // Each turn stops at the server's limit: a quiet cap, no timer (FRA-303).
  const audio = useAudioRecorder(SPEECH_MAX_SECONDS);
  const [turns, setTurns] = React.useState<Turn[]>([]);
  const [hidden, setHidden] = React.useState(false);
  const [phrases, setPhrases] = React.useState(false);
  const [typing, setTyping] = React.useState(false);
  const [typed, setTyped] = React.useState('');
  // The learner's own ticks and unticks, over what the feedback found.
  const [ticked, setTicked] = React.useState<Readonly<Record<string, boolean>>>({});
  // Partner replies left today, once the server has said; the cap's message once reached.
  const [repliesLeft, setRepliesLeft] = React.useState<number | null>(null);
  // The cap is per UTC day (the server's), so it's kept with its day and lapses at rollover.
  const [cap, setCap] = React.useState<{ message: string; day: string } | null>(null);
  const capped = cap && cap.day === utcDay() ? cap.message : null;
  // End and review (FRA-288): the review replaces the thread until Talk again or New scenario.
  const [reviewing, setReviewing] = React.useState(false);
  const speak = useSpeech();
  // The thread as last rendered, for the history a reply is asked with.
  const turnsRef = React.useRef<Turn[]>([]);
  React.useEffect(() => { turnsRef.current = turns; }, [turns]);
  const nextId = React.useRef(1);
  // A new scenario drops answers still on their way from the old one.
  const generation = React.useRef(0);
  // Set while the learner is talking: the recording that ends next is sent.
  const talking = React.useRef(false);
  // Listen-back copies of each recording, released when the thread resets.
  const urls = React.useRef<string[]>([]);
  const releaseUrls = React.useCallback(() => { urls.current.forEach(url => URL.revokeObjectURL(url)); urls.current = []; }, []);
  React.useEffect(() => releaseUrls, [releaseUrls]);
  // Leaving the page drops replies and notes still on their way, so a late
  // reply is never spoken over the next page.
  React.useEffect(() => () => { generation.current += 1; }, []);

  const update = (id: number, change: Partial<Turn>) => setTurns(current => current.map(turn => (turn.id === id ? { ...turn, ...change } : turn)));
  const targets = data?.targets ?? [];

  // The partner answers each turn in character (FRA-287). The scenario is the
  // server's; the thread so far goes along as context.
  async function askPartner(id: number, request: ReplyRequest, run: number) {
    try {
      const result = await requestConversationTurn({ pick, text: request.text, history: request.history }, token);
      if (run !== generation.current) return;
      update(id, { status: 'done', text: result.reply });
      update(request.learnerId, { better: result.note, goals: result.goals_used });
      setRepliesLeft(result.turns_left);
      setCap(null);
      speak(result.reply);
    } catch (caught) {
      if (run !== generation.current) return;
      // At the daily cap the reply bubble goes; the thread carries on with feedback only.
      if (caught instanceof ApiError && caught.status === 429) {
        setCap({ message: caught.message, day: utcDay() });
        setRepliesLeft(0);
        setTurns(current => current.filter(turn => turn.id !== id));
        return;
      }
      update(id, { status: 'error', error: caught instanceof Error ? caught.message : `${partner.name} can’t answer right now. Try again in a moment.` });
    }
  }
  function replyTo(learnerId: number, text: string, run: number) {
    // The day is checked now, not at the last render, so a cap from yesterday never blocks.
    if (previewData || !token || (cap && cap.day === utcDay())) return;
    const history: ConversationLine[] = [
      { role: 'partner', text: partner.opener.french },
      ...turnsRef.current
        .filter(turn => turn.id < learnerId && turn.text.trim() && (turn.from === 'you' || turn.status === 'done'))
        .map(turn => ({ role: turn.from, text: turn.text })),
    ];
    const id = nextId.current++;
    const request = { learnerId, text, history };
    setTurns(current => [...current, { id, from: 'partner', text: '', status: 'replying', request }]);
    void askPartner(id, request, run);
  }
  function retryReply(turn: Turn) {
    if (!turn.request) return;
    update(turn.id, { status: 'replying', error: undefined });
    void askPartner(turn.id, turn.request, generation.current);
  }

  async function feedbackFor(id: number, answer: string, run: number) {
    if (!data) return;
    update(id, { status: 'feedback' });
    try {
      const result: { feedback: Feedback } = previewData
        ? { feedback: { what_went_well: [{ point: 'You answered with a full sentence.', quote: answer.slice(0, 60).trim() }], needs_work: [{ point: 'Add a reason or an example.', quote: answer.slice(0, 60).trim() }] } }
        : await requestContentFeedback({ response: answer, prompt: data.scenario, context: data.message, targets: targets.map(target => `${target.title}: ${target.text}`), level: 'B1', activity: 'conversation' }, token);
      if (run === generation.current) update(id, { status: 'done', feedback: result.feedback });
    } catch (caught) {
      if (run === generation.current) update(id, { status: 'error', error: caught instanceof Error ? caught.message : 'Feedback is unavailable. Please try again.' });
    }
  }

  async function sendRecording(blob: Blob, seconds: number) {
    const run = generation.current;
    const id = nextId.current++;
    const audioUrl = URL.createObjectURL(blob);
    urls.current.push(audioUrl);
    setTurns(current => [...current, { id, from: 'you', text: '', audioUrl, seconds, status: 'transcribing' }]);
    audio.cancelRecording();
    try {
      const transcript = previewData || !token ? '' : (await uploadConversationSpeech(blob, token)).transcript.trim();
      if (run !== generation.current) return;
      if (!transcript) { update(id, { status: 'error', error: 'No speech was detected. Try again, or type your answer.' }); return; }
      update(id, { text: transcript });
      replyTo(id, transcript, run);
      await feedbackFor(id, transcript, run);
    } catch (caught) {
      if (run === generation.current) update(id, { status: 'error', error: caught instanceof Error ? caught.message : 'Your recording could not be sent. Please try again.' });
    }
  }

  // The recording ends when the learner taps again or at the two-minute cap.
  React.useEffect(() => {
    if (audio.phase === 'ready' && audio.blob && talking.current) {
      talking.current = false;
      void sendRecording(audio.blob, audio.elapsed);
    }
  }, [audio.phase, audio.blob]);
  React.useEffect(() => { if (audio.recordingError) talking.current = false; }, [audio.recordingError]);

  async function talk() {
    if (audio.phase === 'recording') { audio.stopRecording(); return; }
    talking.current = true;
    if (!(await audio.startRecording())) talking.current = false;
  }
  function sendTyped() {
    const answer = typed.trim();
    if (!answer) return;
    const id = nextId.current++;
    setTurns(current => [...current, { id, from: 'you', text: answer, status: 'feedback' }]);
    setTyped('');
    replyTo(id, answer, generation.current);
    void feedbackFor(id, answer, generation.current);
  }
  // Drops the thread: answers still on their way are ignored.
  function resetThread() {
    generation.current += 1;
    talking.current = false;
    audio.cancelRecording();
    releaseUrls();
    setTurns([]); setTyped(''); setTicked({}); setPhrases(false);
    setReviewing(false);
  }
  function newScenario() {
    resetThread();
    setPick(value => value + 1);
  }
  // Talk again: the same scenario, a fresh thread.
  function talkAgain() {
    resetThread();
  }
  // End and review: stop listening; replies and notes still on their way are dropped.
  function endAndReview() {
    generation.current += 1;
    talking.current = false;
    audio.cancelRecording();
    setReviewing(true);
  }

  const yours = turns.filter(turn => turn.from === 'you');
  const sending = yours.some(turn => turn.status === 'transcribing');
  const replying = turns.some(turn => turn.status === 'replying');
  // The review needs at least one answer with words, and none still being transcribed.
  const canReview = !sending && yours.some(turn => turn.text.trim());
  const spoken = yours.reduce((sum, turn) => sum + (turn.seconds ?? 0), 0);
  // A goal counts when the feedback praises it or the partner's reply says it was used.
  const turnGoals = (turn: Turn) => [...new Set([...goalsUsed(targets, turn.feedback ?? null), ...(turn.goals ?? [])])];
  const found = new Set(yours.flatMap(turnGoals));
  const isCovered = (id: string) => ticked[id] ?? found.has(id);
  // Every target the scenario names (the server sends up to four), so a
  // goal a turn's note says it used is always in the list to tick.
  const goals = targets;
  const hints = targets.filter(target => target.hint?.sentence);
  const level = targets[0]?.section ?? null;

  const back = onNavigate ? (
    <Box direction="row">
      <Button variant="link" icon={ArrowLeft} href={viewPaths.practice} onNavigate={onNavigate}>Practice</Button>
    </Box>
  ) : null;
  if (!data) {
    return (
      <Page width="wide">
        {back}
        {waiting ? <PageSkeleton label="Preparing your conversation…" layout="rows" count={3} /> : null}
        {error ? (
          <>
            <ErrorMessage message={error} />
            <Box direction="row">
              <Button variant="secondary" size="sm" icon={RefreshCw} onClick={resource.retry}>Try again</Button>
            </Box>
          </>
        ) : null}
      </Page>
    );
  }

  if (reviewing) {
    // Finished turns only: a reply that failed or never came isn't part of the conversation.
    const finished: ReviewTurn[] = turns
      .filter(turn => turn.text.trim() && (turn.from === 'you' || turn.status === 'done'))
      .map(turn => ({ id: turn.id, from: turn.from, text: turn.text, audioUrl: turn.audioUrl, seconds: turn.seconds, better: turn.better }));
    return (
      <ConversationReview
        partner={partner}
        scenario={data.scenario}
        level={level}
        targets={targets}
        turns={finished}
        ideasUsed={goals.filter(goal => isCovered(goal.id)).length}
        token={token}
        preview={Boolean(previewData)}
        back={back}
        onTalkAgain={talkAgain}
        onNewScenario={newScenario}
        onNavigate={onNavigate}
      />
    );
  }

  const thread = (
    <ConversationThread
      name={partner.name}
      initial={partner.initial}
      meta={partnerMeta(partner, level)}
      actions={
        <>
          <Button variant="secondary" size="sm" icon={hidden ? Eye : EyeOff} aria-pressed={hidden} onClick={() => setHidden(value => !value)}>
            {hidden ? `Show ${partner.name}’s words` : `Hide ${partner.name}’s words`}
          </Button>
          <Button variant="secondary" size="sm" icon={ClipboardCheck} disabled={!canReview} onClick={endAndReview}>End and review</Button>
          <Button variant="ghost" size="sm" icon={RefreshCw} disabled={waiting} onClick={newScenario}>New scenario</Button>
        </>
      }
      composer={
        <VoiceComposer
          status={composerStatus(audio.phase, sending, partner.name, audio.elapsed, replying)}
          note={audio.recordingError ? `${audio.recordingError} You can type instead.` : capped ?? `Tap to talk, tap again to send · up to ${speechLimitLabel()} a turn`}
          canRecord={audio.browserSupported}
          recording={audio.phase === 'recording'}
          requesting={audio.phase === 'requesting'}
          busy={sending || replying}
          onTalk={() => void talk()}
          typing={typing || !audio.browserSupported}
          onTypingChange={setTyping}
          typed={typed}
          onTypedChange={setTyped}
          onSend={sendTyped}
          extra={hints.length ? <Button variant="link" size="sm" icon={Lightbulb} aria-expanded={phrases} onClick={() => setPhrases(value => !value)}>{phrases ? 'Hide phrases' : 'Need a phrase?'}</Button> : null}
        >
          {phrases ? (
            <CardGrid min="sm">
              {hints.map(target => <PhraseCard key={target.id} label={target.title} french={target.hint?.sentence ?? ''} />)}
            </CardGrid>
          ) : null}
        </VoiceComposer>
      }
    >
      <ChatBubble from="partner" text={partner.opener.french} translation={partner.opener.english} replay hidden={hidden} hiddenText={`${partner.name}’s words are hidden. Replay to listen.`} />
      {turns.map(turn => (turn.from === 'partner' ? (
        <ChatBubble
          key={turn.id}
          from="partner"
          text={turn.status === 'error' ? turn.error ?? '' : turn.text}
          lang={turn.status === 'error' ? 'en' : 'fr'}
          replay={turn.status === 'done'}
          hidden={hidden && turn.status === 'done'}
          hiddenText={`${partner.name}’s words are hidden. Replay to listen.`}
          pending={turn.status === 'replying' ? `${partner.name} is replying…` : null}
          actions={turn.status === 'error' ? <Button variant="link" size="sm" icon={RefreshCw} onClick={() => retryReply(turn)}>Try again</Button> : null}
        />
      ) : (
        <ChatBubble
          key={turn.id}
          from="you"
          text={turn.text}
          pending={turn.status === 'transcribing' ? 'Listening to what you said…' : null}
          actions={turn.audioUrl && turn.status !== 'transcribing' ? <AudioPlayer compact label="Listen to yourself" src={turn.audioUrl} /> : null}
        >
          {turn.status === 'error' && turn.error ? <ErrorMessage message={turn.error} /> : null}
          <TurnNote
            busy={turn.status === 'feedback'}
            used={usedLabel(targets, turnGoals(turn))}
            wentWell={turn.feedback?.what_went_well}
            needsWork={turn.feedback?.needs_work}
            better={turn.better}
          />
        </ChatBubble>
      )))}
    </ConversationThread>
  );

  return (
    <Page width="wide">
      {back}
      <SplitLayout
        main={thread}
        asideLabel="Conversation goals"
        aside={
          <>
            {goals.length ? (
              <Panel tone="plain">
                <Box direction="column" gap="sm">
                  <SectionHeader title="Try to use" meta={`${goals.filter(goal => isCovered(goal.id)).length} of ${goals.length}`} />
                  {goals.map(goal => (
                    <CheckRow
                      key={goal.id}
                      label={goal.title}
                      checked={isCovered(goal.id)}
                      onChange={() => setTicked(current => ({ ...current, [goal.id]: !isCovered(goal.id) }))}
                    />
                  ))}
                </Box>
              </Panel>
            ) : null}
            {hints.length ? (
              <Box direction="column" gap="sm">
                <SectionHeader title="Phrases that help" />
                {hints.slice(0, 2).map(target => <PhraseCard key={target.id} label={target.title} french={target.hint?.sentence ?? ''} />)}
              </Box>
            ) : null}
            <CardGrid min="2xs">
              <StatTile label="Your turns" value={yours.length} />
              <StatTile label="You spoke" value={spokenLabel(spoken)} />
              {repliesLeft !== null ? <StatTile label="Replies left today" value={repliesLeft} /> : null}
            </CardGrid>
            <Text variant="muted">{data.message}</Text>
            {previewData || !token ? null : (
              <Text variant="muted">{`${partner.name} answers in French at your level. The replies are written by an AI model and read aloud by your browser’s French voice.`}</Text>
            )}
          </>
        }
      />
    </Page>
  );
}
