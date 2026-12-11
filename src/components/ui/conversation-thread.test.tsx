// Render tests for the FRA-286 speaking partner chat: the thread, its
// bubbles, the feedback note and the voice composer. Static markup only.
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChatBubble, ChatTranscript, ConversationThread, TurnNote } from './ConversationThread';
import { SpeakingFeedback } from './SpeakingAnswer';
import { VoiceComposer } from './VoiceComposer';

const html = (node: React.ReactElement): string => renderToStaticMarkup(node);
const count = (text: string, pattern: RegExp) => (text.match(pattern) ?? []).length;
const noop = () => {};

// The thread: a labelled section, the partner's name is the h1, turns are an
// ordered list announced as they arrive, the composer sits at the foot.
const thread = html(
  <ConversationThread name="Léa" initial="L" meta="Your friend in Lyon · B1" actions={<span>act</span>} composer={<span>composer</span>}>
    <ChatBubble from="partner" text="Salut !" />
  </ConversationThread>,
);
const labelled = thread.match(/^<section class="v2-thread" aria-labelledby="([^"]+)">/);
assert.ok(labelled, 'the thread is a labelled section');
assert.match(thread, new RegExp(`<h1 class="v2-thread__name" id="${labelled[1]}">Léa</h1>`));
assert.match(thread, /<span class="v2-thread__avatar" aria-hidden="true">L<\/span>/);
assert.match(thread, /<p class="v2-thread__meta">Your friend in Lyon · B1<\/p>/);
assert.match(thread, /<div class="v2-thread__actions"><span>act<\/span><\/div>/);
assert.match(thread, /<ol class="v2-thread__turns" aria-label="Conversation" aria-live="polite"><li class="v2-chat-bubble v2-chat-bubble--partner">/);
assert.match(thread, /<div class="v2-thread__composer"><span>composer<\/span><\/div><\/section>$/);
const bare = html(<ConversationThread name="Karim" initial="K" meta="m" />);
assert.equal(count(bare, /v2-thread__actions|v2-thread__composer/g), 0, 'no empty slots');

// Partner bubble: French words, Replay and Translate (a toggle, off at first).
const partner = html(<ChatBubble from="partner" text="On fait quoi ?" replay translation="What shall we do?" />);
assert.match(partner, /<p class="v2-chat-bubble__text" lang="fr">On fait quoi \?<\/p>/);
assert.match(partner, /Replay/);
assert.match(partner, /aria-pressed="false"[^>]*>Translate<\/button>/);
assert.doesNotMatch(partner, /v2-chat-bubble__translation/, 'translation stays hidden until asked');

// Hidden words: listening practice keeps Replay, drops the words and Translate.
const hidden = html(<ChatBubble from="partner" text="On fait quoi ?" replay translation="What?" hidden />);
assert.doesNotMatch(hidden, /On fait quoi/);
assert.match(hidden, /<p class="v2-chat-bubble__hidden">Words hidden. Replay to listen.<\/p>/);
assert.match(hidden, /Replay/);
assert.doesNotMatch(hidden, /Translate/);

// Your bubble while transcribing: a status line, no tools yet; then the words and the note.
const pending = html(<ChatBubble from="you" text="" pending="Listening to what you said…" actions={<span>listen</span>} />);
assert.match(pending, /^<li class="v2-chat-bubble v2-chat-bubble--you"><div class="v2-chat-bubble__body"><p class="v2-chat-bubble__pending" role="status">Listening to what you said…<\/p><\/div><\/li>$/);
const mine = html(<ChatBubble from="you" text="On va au parc." actions={<span>listen</span>}><TurnNote busy /></ChatBubble>);
assert.match(mine, /<div class="v2-chat-bubble__tools"><span>listen<\/span><\/div><\/div><p class="v2-turn-note v2-turn-note--busy" role="status">Getting feedback…<\/p><\/li>$/);

// TurnNote: goals used, then Went well and Try next time with the learner's words quoted.
const note = html(<TurnNote used="Used: le futur proche" wentWell={[{ point: 'Clear plan.', quote: 'On va aller' }]} needsWork={[{ point: 'Use samedi without le.', quote: null }]} />);
assert.match(note, /^<div class="v2-turn-note"><p class="v2-turn-note__used"><svg[^>]*aria-hidden="true"[^>]*>.*<\/svg>Used: le futur proche<\/p>/);
assert.match(note, /<div class="v2-turn-note__group v2-turn-note__group--well"><p class="v2-turn-note__title">Went well<\/p><ul class="v2-turn-note__points"><li><q class="v2-turn-note__quote" lang="fr">On va aller<\/q><span>Clear plan.<\/span><\/li><\/ul><\/div>/);
assert.match(note, /<div class="v2-turn-note__group v2-turn-note__group--fix"><p class="v2-turn-note__title">Try next time<\/p><ul class="v2-turn-note__points"><li><span>Use samedi without le.<\/span><\/li><\/ul><\/div>/);
assert.equal(html(<TurnNote />), '', 'nothing to say renders nothing');
// FRA-287: the partner's rewrite of the turn, on its own or with the feedback.
const better = html(<TurnNote better={{ better: 'On va aller au parc samedi.', why: 'Use aller + infinitive for plans.' }} />);
assert.match(better, /class="v2-turn-note__group v2-turn-note__group--better"><p class="v2-turn-note__title">Say it like this<\/p><p class="v2-turn-note__better" lang="fr">On va aller au parc samedi\.<\/p><p class="v2-turn-note__why">Use aller \+ infinitive for plans\.<\/p>/);
assert.equal(html(<TurnNote better={null} />), '', 'no rewrite, nothing to say');

// VoiceComposer: the mic is a labelled toggle described by the note; Type instead beside it.
const idle = html(<VoiceComposer status="Your turn: answer Léa." note="Up to 2 minutes a turn" canRecord recording={false} onTalk={noop} typing={false} onTypingChange={noop} typed="" onTypedChange={noop} onSend={noop} extra={<span>phrase</span>} />);
assert.match(idle, /<p class="v2-voice-composer__status" role="status">Your turn: answer Léa.<\/p>/);
const mic = idle.match(/<button type="button" class="v2-voice-composer__mic" aria-label="Tap to talk" aria-pressed="false" aria-describedby="([^"]+)">/);
assert.ok(mic, 'idle mic is a labelled toggle');
assert.match(idle, new RegExp(`<p class="v2-voice-composer__note" id="${mic[1]}">Up to 2 minutes a turn</p>`));
assert.match(idle, /<span class="v2-voice-composer__side"><span>phrase<\/span><\/span>/);
assert.match(idle, />Type instead<\/button>/);
const live = html(<VoiceComposer status="Recording · 12 s" canRecord recording onTalk={noop} typing={false} onTypingChange={noop} typed="" onTypedChange={noop} onSend={noop} busy />);
assert.match(live, /class="v2-voice-composer__mic v2-voice-composer__mic--on" aria-label="Tap to send" aria-pressed="true">/, 'recording mic stays enabled while busy');
assert.doesNotMatch(live, /aria-describedby/, 'no note, no description');
assert.match(live, /disabled=""[^>]*>Type instead<\/button>/, 'no typing mid-recording');
const noMic = html(<VoiceComposer status="s" canRecord={false} recording={false} onTalk={noop} typing={false} onTypingChange={noop} typed="" onTypedChange={noop} onSend={noop} />);
assert.doesNotMatch(noMic, /v2-voice-composer__mic/, 'no microphone, no mic button');
const typing = html(<VoiceComposer status="s" canRecord={false} recording={false} onTalk={noop} typing onTypingChange={noop} typed="  " onTypedChange={noop} onSend={noop} />);
assert.match(typing, /<textarea[^>]*aria-label="Your answer in French"/);
assert.doesNotMatch(typing, /Talk instead|Cancel/, 'without a microphone typing is the only way');
assert.match(typing, /<button[^>]*disabled=""[^>]*>Send/, 'blank answers do not send');
const typingMic = html(<VoiceComposer status="s" canRecord recording={false} onTalk={noop} typing onTypingChange={noop} typed="Bonjour" onTypedChange={noop} onSend={noop} extra={<span>phrase</span>} />);
assert.match(typingMic, />Talk instead<\/button>/);
assert.match(typingMic, /<span class="v2-voice-composer__side"><span>phrase<\/span><\/span>/, 'Need a phrase? stays while typing');
assert.doesNotMatch(typingMic, /<button[^>]*disabled=""[^>]*>Send/, 'a written answer can be sent');

// FRA-288: the review's transcript is the same turn list, labelled, without
// the thread's header or composer.
const transcript = html(<ChatTranscript><ChatBubble from="you" text="Oui" /></ChatTranscript>);
assert.match(transcript, /^<ol class="v2-thread__turns v2-chat-transcript" aria-label="Conversation"><li class="v2-chat-bubble v2-chat-bubble--you">/);
assert.doesNotMatch(transcript, /<h1|v2-thread__composer/);
assert.match(html(<ChatTranscript label="Transcript" />), /aria-label="Transcript"/);

// SpeakingFeedback v2: two cards; rewrites sit under Fix next time, what was
// said struck through, with words for screen readers.
const review = html(<SpeakingFeedback variant="v2" wentWell={[{ point: 'A clean futur proche.', quote: 'je vais aller' }]} needsWork={[]} rewrites={[{ said: 'un comédie', better: 'une comédie', why: 'Comédie is feminine.' }]} />);
assert.match(review, /<section class="v2-speaking-feedback" aria-label="Feedback" aria-live="polite">/);
assert.match(review, /v2-speaking-feedback__card--well.*<h2 class="v2-speaking-feedback__title">What went well<\/h2>.*<q class="v2-speaking-feedback__quote" lang="fr">je vais aller<\/q>/);
assert.match(review, /v2-speaking-feedback__card--fix.*Fix next time.*You said: <\/span><s class="v2-speaking-feedback__said" lang="fr">un comédie<\/s><span aria-hidden="true"> → <\/span><span class="v2-visually-hidden">Better: <\/span><strong class="v2-speaking-feedback__better" lang="fr">une comédie<\/strong>.*Comédie is feminine\./);
assert.equal(html(<SpeakingFeedback variant="v2" wentWell={[]} needsWork={[]} />), '', 'nothing to say, nothing shown');
assert.doesNotMatch(html(<SpeakingFeedback variant="v2" wentWell={[{ point: 'p', quote: 'q' }]} needsWork={[]} />), /Fix next time/);
assert.match(html(<SpeakingFeedback wentWell={[]} needsWork={[]} />), /^<div class="content-feedback"/, 'the legacy look stays the default');

console.log('conversation thread render tests passed');
