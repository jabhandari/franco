import React from 'react';
import { Mic, Send, Square } from 'lucide-react';
import { Button } from './Button';
import { Textarea } from './Field';

export type VoiceComposerProps = {
  // Read out as it changes: "Your turn: answer Léa.", "Recording · 12 s…".
  status: string;
  // The quiet limit under the controls ("Tap to talk, tap again to send · up to 2 minutes a turn").
  note?: string;
  // The microphone: tap to talk, tap again to send.
  canRecord: boolean;
  recording: boolean;
  // Waiting for microphone permission: the mode can't switch, or a recording
  // granted later would start with no stop control on screen.
  requesting?: boolean;
  // Sending the last turn.
  busy?: boolean;
  onTalk: () => void;
  // Type instead: the box replaces the microphone until it is switched off.
  typing: boolean;
  onTypingChange: (typing: boolean) => void;
  typed: string;
  onTypedChange: (value: string) => void;
  onSend: () => void;
  // Left of the microphone (Need a phrase?).
  extra?: React.ReactNode;
  // Above the controls when open (the phrases).
  children?: React.ReactNode;
  key?: React.Key;
};

// FRA-286: the learner's side of the conversation. A large tap-to-talk
// microphone, Type instead, and the status line. No timer: the recording's
// length cap is a quiet limit in the note.
export function VoiceComposer({
  status, note, canRecord, recording, requesting = false, busy = false, onTalk, typing, onTypingChange, typed, onTypedChange, onSend, extra, children,
}: VoiceComposerProps) {
  const noteId = React.useId();
  return (
    <div className="v2-voice-composer">
      {children}
      <p className="v2-voice-composer__status" role="status">{status}</p>
      {typing ? (
        <div className="v2-voice-composer__typing">
          <Textarea variant="v2" rows={3} value={typed} onChange={event => onTypedChange(event.target.value)} aria-label="Your answer in French" placeholder="Write what you would say…" />
          <div className="v2-voice-composer__row">
            <span className="v2-voice-composer__side">{extra}</span>
            <span className="v2-voice-composer__side v2-voice-composer__side--end">
              {canRecord ? <Button variant="ghost" size="sm" onClick={() => onTypingChange(false)}>Talk instead</Button> : null}
              <Button variant="solid" size="sm" icon={Send} iconPosition="after" disabled={busy || !typed.trim()} onClick={onSend}>Send</Button>
            </span>
          </div>
        </div>
      ) : (
        <div className="v2-voice-composer__row">
          <span className="v2-voice-composer__side">{extra}</span>
          {canRecord ? (
            <button
              type="button"
              className={recording ? 'v2-voice-composer__mic v2-voice-composer__mic--on' : 'v2-voice-composer__mic'}
              aria-label={recording ? 'Tap to send' : 'Tap to talk'}
              aria-pressed={recording}
              aria-describedby={note ? noteId : undefined}
              disabled={(busy || requesting) && !recording}
              onClick={onTalk}
            >
              {recording ? <Square size={24} aria-hidden="true" /> : <Mic size={26} aria-hidden="true" />}
            </button>
          ) : null}
          <span className="v2-voice-composer__side v2-voice-composer__side--end">
            <Button variant="link" size="sm" disabled={recording || requesting} onClick={() => onTypingChange(true)}>Type instead</Button>
          </span>
        </div>
      )}
      {note ? <p className="v2-voice-composer__note" id={noteId}>{note}</p> : null}
    </div>
  );
}
