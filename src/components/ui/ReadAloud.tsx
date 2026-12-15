import React from 'react';
import { Pause, Play } from 'lucide-react';
import { splitSentences } from '../../presenters/read-aloud.presenter';
import { Button } from './Button';
import { ErrorMessage } from './Feedback';
import { Text } from './Text';

export type ReadAloudProps = {
  text: string;
  onSentence?: (index: number | null) => void;
  /** Accessible name of the start button. Defaults to the stories wording. */
  startLabel?: string;
  key?: React.Key;
};

type ReadAloudStatus = 'idle' | 'playing' | 'paused';

// Slower than the browser default (1.0): the default pace is too fast for
// learners following along in French.
const SPEECH_RATE = 0.8;

// Read-aloud control (FRA-198, browser-speech v1): reads a whole passage
// in French, one sentence per utterance, and reports the sentence being
// spoken so the caller can highlight it. Sentences come from the shared
// splitSentences presenter, never from a second local splitter.
// Pause is cancel + remembered sentence, not speechSynthesis.pause:
// Safari's pause/resume is unreliable, and restarting the current
// sentence is predictable on every browser. There is no Stop button:
// pause already holds the place, and finishing resets to the start.
// Leaving the page cancels playback via the cleanup below.
export function ReadAloud({ text, onSentence, startLabel = 'Read story aloud' }: ReadAloudProps) {
  const sentences = React.useMemo(() => splitSentences(text), [text]);
  const [status, setStatus] = React.useState<ReadAloudStatus>('idle');
  const [current, setCurrent] = React.useState<number | null>(null);
  const [error, setError] = React.useState(false);
  const indexRef = React.useRef(0);
  const generationRef = React.useRef(0);
  const callbackRef = React.useRef(onSentence);
  callbackRef.current = onSentence;

  React.useEffect(() => {
    indexRef.current = 0;
    setStatus('idle');
    setCurrent(null);
    setError(false);
    return () => {
      generationRef.current += 1;
      window.speechSynthesis?.cancel();
      callbackRef.current?.(null);
    };
  }, [text]);

  function speakFrom(index: number) {
    if (index >= sentences.length) {
      setStatus('idle');
      setCurrent(null);
      indexRef.current = 0;
      onSentence?.(null);
      return;
    }
    if (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
      setError(true);
      setStatus('idle');
      return;
    }
    const request = ++generationRef.current;
    indexRef.current = index;
    setCurrent(index);
    setError(false);
    setStatus('playing');
    onSentence?.(index);
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(sentences[index]);
    utterance.lang = 'fr-FR';
    utterance.rate = SPEECH_RATE;
    const voices = window.speechSynthesis.getVoices().filter((voice) => voice.lang.toLowerCase().startsWith('fr'));
    if (voices.length) utterance.voice = voices[0];
    utterance.onend = () => {
      if (request !== generationRef.current) return;
      speakFrom(index + 1);
    };
    utterance.onerror = (event) => {
      if (request !== generationRef.current) return;
      // Our own pause/unmount paths bump the generation first, so a cancel
      // that reaches the current request came from elsewhere (another
      // speech control on the page). Hold the place as paused, so the
      // control never shows Pause while nothing is playing.
      if (event.error === 'canceled' || event.error === 'interrupted') {
        setStatus('paused');
        return;
      }
      setError(true);
      setStatus('idle');
      setCurrent(null);
      onSentence?.(null);
    };
    window.speechSynthesis.speak(utterance);
  }

  function toggle() {
    if (status === 'playing') {
      generationRef.current += 1;
      window.speechSynthesis?.cancel();
      setStatus('paused');
      return;
    }
    if (status === 'paused') {
      speakFrom(indexRef.current);
      return;
    }
    speakFrom(0);
  }

  if (!sentences.length) return null;

  return (
    <div className="v2-read-aloud">
      <Button variant="secondary" icon={status === 'playing' ? Pause : Play} onClick={toggle} aria-label={status === 'playing' ? 'Pause read aloud' : status === 'paused' ? 'Resume read aloud' : startLabel}>
        {status === 'playing' ? 'Pause' : status === 'paused' ? 'Resume' : 'Read aloud'}
      </Button>
      {current !== null && <Text variant="muted" size="sm">Sentence {current + 1} of {sentences.length}</Text>}
      {error && <ErrorMessage message="Read aloud is unavailable on this browser or device." />}
    </div>
  );
}
