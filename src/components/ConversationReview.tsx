import React from 'react';
import { BookmarkPlus, Check, RefreshCw, RotateCcw } from 'lucide-react';
import { ApiError, requestContentFeedback, translateWord, type ContentFeedbackResult, type ConversationTarget } from '../api/client';
import { useSharedNotebook } from '../hooks/useNotebook';
import { notebookKey } from '../presenters/notebook.presenter';
import {
  phrasesWorthKeeping, reviewAnswer, spokenLabel, turnsLabel, type ConversationPartner, type KeptPhrase,
} from '../presenters/conversation.presenter';
import { viewPaths } from '../routing';
import type { TurnRewrite } from '../types';
import {
  AudioPlayer, Box, Button, CardGrid, ChatBubble, ChatTranscript, CollapsibleSection, ErrorMessage, Page, PageSkeleton,
  PageHeader, PhraseCard, SectionHeader, SpeakingFeedback, StatTile, Text,
} from './ui';
import type { NavigateHandler } from './ui/AppLink';

type Feedback = ContentFeedbackResult['feedback'];

/** One finished turn after the partner's opener. */
export type ReviewTurn = {
  id: number;
  from: 'partner' | 'you';
  text: string;
  // Your turns: the recording to listen back to, how long it was, and the
  // partner's rewrite when the turn had a clear mistake.
  audioUrl?: string;
  seconds?: number;
  better?: TurnRewrite | null;
};

type FeedbackState =
  | { status: 'loading' }
  | { status: 'done'; feedback: Feedback }
  // retry: false at the daily limit, where asking again can't help today.
  | { status: 'error'; error: string; retry: boolean };

type SaveState = 'idle' | 'saving' | 'error';

type ConversationReviewProps = {
  partner: ConversationPartner;
  // The scenario the learner answered, for the feedback request.
  scenario: string;
  level: string | null;
  targets: readonly ConversationTarget[];
  // The finished turns, in order.
  turns: readonly ReviewTurn[];
  // How many of the targets the learner covered (the thread's Try to use list).
  ideasUsed: number;
  token?: string | null;
  // The question-types showcase: feedback simulated, nothing translated or saved.
  preview?: boolean;
  back?: React.ReactNode;
  onTalkAgain: () => void;
  onNewScenario: () => void;
  onNavigate?: NavigateHandler;
};

const FEEDBACK_ERROR = 'Feedback is unavailable. Please try again.';

// FRA-288 (board 6e): the review after the chat. What the learner did, one
// feedback request over all their turns, the partner's phrases worth keeping
// (saved to the notebook), and the whole transcript.
export function ConversationReview({
  partner, scenario, level, targets, turns, ideasUsed, token, preview = false, back, onTalkAgain, onNewScenario, onNavigate,
}: ConversationReviewProps) {
  const notebook = useSharedNotebook();
  const yours = turns.filter(turn => turn.from === 'you');
  const partnerTurns = turns.filter(turn => turn.from === 'partner');
  const spoken = yours.reduce((sum, turn) => sum + (turn.seconds ?? 0), 0);
  const typed = yours.filter(turn => turn.seconds === undefined).length;
  const rewrites = yours.flatMap(turn => (turn.better ? [{ said: turn.text, better: turn.better.better, why: turn.better.why }] : []));

  // One request for the whole conversation; it counts against the daily feedback cap.
  const [feedback, setFeedback] = React.useState<FeedbackState>({ status: 'loading' });
  const askFeedback = React.useCallback(async () => {
    setFeedback({ status: 'loading' });
    const answer = reviewAnswer(yours.map(turn => turn.text));
    try {
      const result: { feedback: Feedback } = preview
        ? { feedback: { what_went_well: [{ point: 'You kept the conversation going.', quote: answer.slice(0, 60).trim() }], needs_work: [{ point: 'Add a reason or an example.', quote: answer.slice(0, 60).trim() }] } }
        : await requestContentFeedback({
          response: answer,
          prompt: scenario,
          context: [partner.opener.french, ...partnerTurns.map(turn => turn.text)].map(line => `${partner.name}: ${line}`).join('\n'),
          targets: targets.map(target => `${target.title}: ${target.text}`),
          level: level ?? 'B1',
        }, token);
      setFeedback({ status: 'done', feedback: result.feedback });
    } catch (caught) {
      setFeedback({ status: 'error', error: caught instanceof Error ? caught.message : FEEDBACK_ERROR, retry: !(caught instanceof ApiError && caught.status === 429) });
    }
  }, [turns, preview, scenario, partner, targets, level, token]);
  // Asked once when the review opens; Try again asks again.
  const asked = React.useRef(false);
  React.useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    void askFeedback();
  }, [askFeedback]);

  // Phrases worth keeping, from the partner's lines, with their English.
  const phrases = React.useMemo(
    () => phrasesWorthKeeping([{ ...partner.opener, opener: true }, ...partnerTurns.map(turn => ({ french: turn.text }))], targets),
    [partner, turns, targets],
  );
  const [english, setEnglish] = React.useState<Readonly<Record<string, string>>>({});
  const englishFor = (phrase: KeptPhrase) => phrase.english ?? english[phrase.french] ?? null;
  // The translator allows two calls at a time across the app: one phrase at a time.
  const translateMissing = React.useCallback(async (): Promise<Record<string, string>> => {
    const found: Record<string, string> = {};
    if (preview || !token) return found;
    for (const phrase of phrases) {
      if (phrase.english || english[phrase.french]) continue;
      try { found[phrase.french] = await translateWord(phrase.french, token); } catch { /* left without English; Save all asks again */ }
    }
    if (Object.keys(found).length) setEnglish(current => ({ ...current, ...found }));
    return found;
  }, [phrases, english, preview, token]);
  const translated = React.useRef(false);
  React.useEffect(() => {
    if (translated.current) return;
    translated.current = true;
    void translateMissing();
  }, [translateMissing]);

  const savedKeys = new Set(notebook.entries.map(notebookKey));
  const allSaved = phrases.length > 0 && phrases.every(phrase => savedKeys.has(notebookKey({ text: phrase.french, source: 'fr' })));
  const [save, setSave] = React.useState<SaveState>('idle');
  const [saveError, setSaveError] = React.useState('');
  async function saveAll() {
    setSave('saving');
    setSaveError('');
    const found = await translateMissing();
    let untranslated = 0;
    let failed = 0;
    for (const phrase of phrases) {
      const translation = phrase.english ?? english[phrase.french] ?? found[phrase.french];
      if (!translation) { untranslated += 1; continue; }
      if (!(await notebook.save({ text: phrase.french, translation, source: 'fr', target: 'en' }))) failed += 1;
    }
    if (!untranslated && !failed) { setSave('idle'); return; }
    setSave('error');
    setSaveError(failed
      ? 'Your notebook could not be saved. Check your connection and try again.'
      : 'Some phrases couldn’t be translated, so they weren’t saved. Try again in a minute.');
  }

  const done = feedback.status === 'done' ? feedback.feedback : null;
  return (
    <Page width="wide">
      {back}
      <PageHeader
        variant="v2"
        eyebrow={`Conversation with ${partner.name} · ${partner.situation}`}
        title="Bien joué. Here’s what to keep."
        aside={(
          <Box direction="row" gap="sm" wrap>
            <Button variant="solid" icon={RotateCcw} onClick={onTalkAgain}>Talk again</Button>
            <Button variant="secondary" icon={RefreshCw} onClick={onNewScenario}>New scenario</Button>
          </Box>
        )}
      />
      <CardGrid min="2xs">
        <StatTile label={`Turns with ${partner.name}`} value={yours.length} />
        <StatTile label="You spoke" value={spokenLabel(spoken)} note={typed ? `${typed} typed ${typed === 1 ? 'answer' : 'answers'}` : undefined} />
        {targets.length ? <StatTile label="Ideas used" value={`${Math.min(ideasUsed, targets.length)} of ${targets.length}`} /> : null}
      </CardGrid>
      {feedback.status === 'loading' ? <PageSkeleton label="Reading your conversation…" layout="rows" count={3} /> : null}
      {feedback.status === 'error' ? (
        <Box direction="column" gap="sm">
          <ErrorMessage message={feedback.error} />
          {feedback.retry ? (
            <Box direction="row">
              <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => void askFeedback()}>Try again</Button>
            </Box>
          ) : null}
        </Box>
      ) : null}
      <SpeakingFeedback variant="v2" wentWell={done?.what_went_well ?? []} needsWork={done?.needs_work ?? []} rewrites={rewrites} />
      {phrases.length ? (
        <Box direction="column" gap="sm">
          <Box direction="row" justify="space-between" align="center" gap="sm" wrap>
            <SectionHeader title={`${partner.name}’s phrases worth keeping`} />
            {preview ? null : (
              <Button variant="secondary" size="sm" icon={allSaved ? Check : BookmarkPlus} disabled={allSaved || save === 'saving'} onClick={() => void saveAll()}>
                {allSaved ? 'Saved to your notebook' : save === 'saving' ? 'Saving…' : 'Save all to notebook'}
              </Button>
            )}
          </Box>
          <CardGrid min="sm">
            {phrases.map(phrase => <PhraseCard key={phrase.french} french={phrase.french} english={englishFor(phrase)} />)}
          </CardGrid>
          {saveError ? <ErrorMessage message={saveError} /> : null}
          {allSaved ? (
            <Box direction="row">
              <Button variant="link" size="sm" href={`${viewPaths.library}?tab=notebook`} onNavigate={onNavigate}>Open your notebook</Button>
            </Box>
          ) : null}
        </Box>
      ) : null}
      <CollapsibleSection variant="v2" title={`Read the whole conversation (${turnsLabel(yours.length)})`}>
        <Box direction="column" gap="md">
          <Text variant="muted">{`The transcript, with each of ${partner.name}’s lines playable again.`}</Text>
          <ChatTranscript>
            <ChatBubble from="partner" text={partner.opener.french} translation={partner.opener.english} replay />
            {turns.map(turn => (turn.from === 'partner' ? (
              <ChatBubble key={turn.id} from="partner" text={turn.text} replay />
            ) : (
              <ChatBubble
                key={turn.id}
                from="you"
                text={turn.text}
                actions={turn.audioUrl ? <AudioPlayer compact label="Listen to yourself" src={turn.audioUrl} /> : null}
              />
            )))}
          </ChatTranscript>
        </Box>
      </CollapsibleSection>
    </Page>
  );
}
