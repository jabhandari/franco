import React from 'react';
import { Languages } from 'lucide-react';
import type { CurriculumGloss } from '../../types';
import { passageSegments } from '../../presenters/curriculum.presenter';
import { Button } from './Button';
import { SpeakButton } from './SpeakButton';

export type GlossedPassageProps = {
  // The French passage.
  text: string;
  // Its English, behind the Translate toggle.
  translation: string;
  // Lesson glosses (FRA-249): their words are highlighted and open on focus.
  glosses?: readonly CurriculumGloss[];
  // Looks up a word without a lesson gloss (the translator). Called on a tap,
  // Enter or Space only, never on focus, so arrowing through costs nothing.
  lookup?: (word: string) => Promise<string>;
  key?: React.Key;
};

type WordNote =
  | { word: string; state: 'gloss'; gloss: CurriculumGloss }
  | { word: string; state: 'loading' }
  | { word: string; state: 'found'; translation: string }
  | { word: string; state: 'failed' };

const NO_GLOSSES: readonly CurriculumGloss[] = [];
const NOTE_EYEBROW: Record<WordNote['state'], string> = { gloss: 'From the lesson', loading: 'Quick translation', found: 'Quick translation', failed: 'Quick translation' };

// A reading passage where every word is a button (FRA-255, lesson Read).
// Tap, Enter or Space shows the word's note beside the passage; a lesson
// gloss also opens on keyboard focus. The note is a polite live region, so
// screen readers hear it. One tab stop: the arrow keys, Home and End move
// between words. Listen reads the passage; Translate shows the English.
export function GlossedPassage({ text, translation, glosses = NO_GLOSSES, lookup }: GlossedPassageProps) {
  const segments = React.useMemo(() => passageSegments(text, glosses), [text, glosses]);
  const words = React.useMemo(() => segments.flatMap((segment, index) => (segment.kind === 'word' ? [index] : [])), [segments]);
  const [active, setActive] = React.useState(-1);
  const [picked, setPicked] = React.useState<number | null>(null);
  const [note, setNote] = React.useState<WordNote | null>(null);
  const [translated, setTranslated] = React.useState(false);
  const request = React.useRef(0);
  const buttons = React.useRef(new Map<number, HTMLButtonElement>());
  const hintId = React.useId();
  const translationId = React.useId();
  const tabStop = words.includes(active) ? active : words[0];
  const glossed = segments.some(segment => segment.kind === 'word' && segment.gloss);

  function pick(index: number, lookUp: boolean) {
    const segment = segments[index];
    if (!segment || segment.kind !== 'word') return;
    if (segment.gloss) {
      request.current += 1;
      setPicked(index);
      setNote({ word: segment.text, state: 'gloss', gloss: segment.gloss });
      return;
    }
    if (!lookUp) return;
    setPicked(index);
    const id = ++request.current;
    if (!lookup) { setNote({ word: segment.text, state: 'failed' }); return; }
    setNote({ word: segment.text, state: 'loading' });
    lookup(segment.text).then(
      value => { if (id === request.current) setNote({ word: segment.text, state: 'found', translation: value }); },
      () => { if (id === request.current) setNote({ word: segment.text, state: 'failed' }); },
    );
  }
  function move(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    const at = words.indexOf(index);
    const target = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? words[at + 1]
      : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? words[at - 1]
        : event.key === 'Home' ? words[0]
          : event.key === 'End' ? words[words.length - 1]
            : undefined;
    if (target === undefined) return;
    event.preventDefault();
    buttons.current.get(target)?.focus();
  }

  const noteText = !note ? (glossed ? 'Tap a highlighted word for its note, or any other word for a quick translation.' : 'Tap any word to see what it means.')
    : note.state === 'gloss' ? note.gloss.gloss
      : note.state === 'found' ? note.translation
        : note.state === 'loading' ? 'Looking it up…'
          : 'No translation right now. Try Translate for the whole passage.';
  const lemma = note?.state === 'gloss' && note.gloss.lemma.trim() && note.gloss.lemma.trim().toLowerCase() !== note.word.toLowerCase() ? note.gloss.lemma.trim() : null;

  return (
    <div className="v2-glossed-passage">
      <div className="v2-glossed-passage__card">
        <span id={hintId} className="v2-visually-hidden">Arrow keys move between words.</span>
        <p className="v2-glossed-passage__text" lang="fr">
          {segments.map((segment, index) => segment.kind === 'text' ? <React.Fragment key={index}>{segment.text}</React.Fragment> : (
            <button
              key={index}
              ref={element => { if (element) buttons.current.set(index, element); else buttons.current.delete(index); }}
              type="button"
              className={`v2-glossed-passage__word${segment.gloss ? ' v2-glossed-passage__word--glossed' : ''}${picked === index ? ' v2-glossed-passage__word--picked' : ''}`}
              aria-pressed={picked === index}
              aria-describedby={hintId}
              tabIndex={index === tabStop ? 0 : -1}
              onFocus={() => { setActive(index); pick(index, false); }}
              onKeyDown={event => move(event, index)}
              onClick={() => pick(index, true)}
            >{segment.text}</button>
          ))}
        </p>
        <p id={translationId} className="v2-glossed-passage__translation" hidden={!translated}>{translation}</p>
        <span className="v2-glossed-passage__actions">
          <SpeakButton text={text} label="Listen" />
          <Button variant="secondary" icon={Languages} aria-expanded={translated} aria-controls={translationId} onClick={() => setTranslated(open => !open)}>
            {translated ? 'Hide translation' : 'Translate'}
          </Button>
        </span>
      </div>
      <section className="v2-glossed-passage__note" aria-label="Word note" aria-live="polite">
        <span className="v2-glossed-passage__eyebrow">{note ? NOTE_EYEBROW[note.state] : 'Word notes'}</span>
        {note ? <strong className="v2-glossed-passage__note-word" lang="fr">{note.word}</strong> : null}
        {lemma ? <span className="v2-glossed-passage__lemma">From <span lang="fr">{lemma}</span></span> : null}
        <span className="v2-glossed-passage__note-text">{noteText}</span>
      </section>
    </div>
  );
}
