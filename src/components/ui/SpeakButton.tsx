import React from 'react';
import { Volume2 } from 'lucide-react';

export type SpeakButtonProps = {
  text: string;
  language?: 'fr' | 'en';
  // A visible label ("Listen") beside the icon, for a whole passage; the
  // label then names the button.
  label?: string;
  key?: React.Key;
};

// Tiny icon-only pronunciation button (FRA-195): one tap plays just this
// word through the browser's speech synthesis (fr-FR by default, the same
// v1 path the language-tools diary already uses). Re-tap replays. No audio
// file, server call, or API key is involved — the pre-generated Piper /
// Kokoro audio recorded in the ticket stays a follow-up, not this change.
// While a word is playing the button shows its playing state; if speech
// synthesis is unavailable or fails, a short inline error replaces it.
export function SpeakButton({ text, language = 'fr', label }: SpeakButtonProps) {
  const [playing, setPlaying] = React.useState(false);
  const [error, setError] = React.useState(false);
  const generation = React.useRef(0);

  React.useEffect(() => {
    return () => {
      generation.current += 1;
      window.speechSynthesis?.cancel();
    };
  }, []);

  function speak() {
    if (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
      setError(true);
      return;
    }
    const request = ++generation.current;
    setError(false);
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language === 'fr' ? 'fr-FR' : 'en-US';
    utterance.onstart = () => {
      if (request === generation.current) setPlaying(true);
    };
    utterance.onend = () => {
      if (request === generation.current) setPlaying(false);
    };
    utterance.onerror = (event) => {
      // Ignore stale requests (e.g. an utterance superseded by a re-tap
      // on this same button). For the current request, always clear the
      // playing state — a cancelled/interrupted utterance never fires
      // onend, so without this the button would stay stuck playing when
      // another word's speak() cancels it — but only show the failure
      // text for genuine errors, not for cancellation.
      if (request !== generation.current) return;
      setPlaying(false);
      if (event.error !== 'canceled' && event.error !== 'interrupted') {
        setError(true);
      }
    };
    window.speechSynthesis.speak(utterance);
  }

  return (
    <span className="word-speak">
      <button
        type="button"
        className={`word-speak-button${label ? ' word-speak-button--labelled' : ''}${playing ? ' is-playing' : ''}`}
        aria-label={label ? undefined : `Hear pronunciation of ${text}`}
        onClick={speak}
      >
        <Volume2 size={label ? 18 : 16} aria-hidden="true" />
        {label}
      </button>
      {error && <span className="word-speak-error" role="status">Could not play.</span>}
    </span>
  );
}
