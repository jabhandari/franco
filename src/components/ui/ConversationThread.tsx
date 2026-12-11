import React from 'react';
import { Check } from 'lucide-react';
import { Button } from './Button';
import { SpeakButton } from './SpeakButton';
import type { FeedbackPoint } from './SpeakingAnswer';
import type { TurnRewrite } from '../../types';

export type ConversationThreadProps = {
  // The partner: name (the page's h1), avatar letter and the line under it
  // ("Your friend in Lyon · Plan a weekend together · B1").
  name: string;
  initial: string;
  meta: string;
  // Header buttons (Hide the partner's words, New scenario).
  actions?: React.ReactNode;
  // The turns, as ChatBubbles.
  children?: React.ReactNode;
  // Under the turns: the VoiceComposer.
  composer?: React.ReactNode;
  key?: React.Key;
};

// FRA-286: the speaking partner as a chat. A header naming the partner, the
// turns in order (announced as they arrive), and the composer at the foot.
export function ConversationThread({ name, initial, meta, actions, children, composer }: ConversationThreadProps) {
  const id = React.useId();
  return (
    <section className="v2-thread" aria-labelledby={id}>
      <header className="v2-thread__header">
        <div className="v2-thread__who">
          <span className="v2-thread__avatar" aria-hidden="true">{initial}</span>
          <div className="v2-thread__names">
            <h1 className="v2-thread__name" id={id}>{name}</h1>
            <p className="v2-thread__meta">{meta}</p>
          </div>
        </div>
        {actions ? <div className="v2-thread__actions">{actions}</div> : null}
      </header>
      <ol className="v2-thread__turns" aria-label="Conversation" aria-live="polite">{children}</ol>
      {composer ? <div className="v2-thread__composer">{composer}</div> : null}
    </section>
  );
}

export type ChatTranscriptProps = {
  // The list's accessible name.
  label?: string;
  // The turns, as ChatBubbles.
  children?: React.ReactNode;
  key?: React.Key;
};

// FRA-288: a finished conversation's turns, outside the live thread (the
// review's transcript): the same bubbles, without the header or composer.
export function ChatTranscript({ label = 'Conversation', children }: ChatTranscriptProps) {
  return <ol className="v2-thread__turns v2-chat-transcript" aria-label={label}>{children}</ol>;
}

export type ChatBubbleProps = {
  // partner: left, on the surface, with Replay and Translate. you: right, in
  // the primary colour.
  from: 'partner' | 'you';
  // The words. French unless lang says otherwise.
  text: string;
  lang?: string;
  // Listening practice: the partner's words are hidden; Replay still reads them.
  hidden?: boolean;
  hiddenText?: string;
  // Partner bubbles: Replay reads the words with the browser's French voice.
  replay?: boolean;
  // English for Translate; leave out for no Translate button.
  translation?: string | null;
  // While the words aren't known yet ("Listening to what you said…").
  pending?: string | null;
  // Extra actions under the words (Listen to yourself).
  actions?: React.ReactNode;
  // Under the bubble: the TurnNote.
  children?: React.ReactNode;
  key?: React.Key;
};

// One turn of the conversation.
export function ChatBubble({ from, text, lang = 'fr', hidden = false, hiddenText, replay = false, translation = null, pending = null, actions, children }: ChatBubbleProps) {
  const [translated, setTranslated] = React.useState(false);
  const showTools = replay || Boolean(translation) || Boolean(actions);
  return (
    <li className={`v2-chat-bubble v2-chat-bubble--${from}`}>
      <div className="v2-chat-bubble__body">
        {pending ? <p className="v2-chat-bubble__pending" role="status">{pending}</p>
          : hidden ? <p className="v2-chat-bubble__hidden">{hiddenText ?? 'Words hidden. Replay to listen.'}</p>
            : <p className="v2-chat-bubble__text" lang={lang}>{text}</p>}
        {translated && translation && !hidden && !pending ? <p className="v2-chat-bubble__translation" lang="en">{translation}</p> : null}
        {showTools && !pending ? (
          <div className="v2-chat-bubble__tools">
            {replay ? <SpeakButton text={text} label="Replay" /> : null}
            {translation && !hidden ? (
              <Button variant="link" size="sm" aria-pressed={translated} onClick={() => setTranslated(value => !value)}>{translated ? 'Hide translation' : 'Translate'}</Button>
            ) : null}
            {actions}
          </div>
        ) : null}
      </div>
      {children}
    </li>
  );
}

export type TurnNoteProps = {
  // "Used: le futur proche": the goals this turn covered.
  used?: string | null;
  wentWell?: readonly FeedbackPoint[];
  needsWork?: readonly FeedbackPoint[];
  // The partner's rewrite of the turn when it had a clear mistake (FRA-287).
  better?: TurnRewrite | null;
  // While feedback is on its way.
  busy?: boolean;
  key?: React.Key;
};

// Feedback on one of the learner's turns, under their bubble: what went
// well and what to try next time, each with the learner's own words.
export function TurnNote({ used = null, wentWell = [], needsWork = [], better = null, busy = false }: TurnNoteProps) {
  if (busy) return <p className="v2-turn-note v2-turn-note--busy" role="status">Getting feedback…</p>;
  if (!used && !wentWell.length && !needsWork.length && !better) return null;
  return (
    <div className="v2-turn-note">
      {used ? <p className="v2-turn-note__used"><Check size={14} aria-hidden="true" />{used}</p> : null}
      {wentWell.length ? <NoteList title="Went well" tone="well" points={wentWell} /> : null}
      {needsWork.length ? <NoteList title="Try next time" tone="fix" points={needsWork} /> : null}
      {better ? (
        <div className="v2-turn-note__group v2-turn-note__group--better">
          <p className="v2-turn-note__title">Say it like this</p>
          <p className="v2-turn-note__better" lang="fr">{better.better}</p>
          <p className="v2-turn-note__why">{better.why}</p>
        </div>
      ) : null}
    </div>
  );
}

function NoteList({ title, tone, points }: { title: string; tone: 'well' | 'fix'; points: readonly FeedbackPoint[] }) {
  return (
    <div className={`v2-turn-note__group v2-turn-note__group--${tone}`}>
      <p className="v2-turn-note__title">{title}</p>
      <ul className="v2-turn-note__points">
        {points.map((row, index) => (
          <li key={`${index}:${row.point}`}>
            {row.quote ? <q className="v2-turn-note__quote" lang="fr">{row.quote}</q> : null}
            <span>{row.point}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
