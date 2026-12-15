import React from 'react';
import { Eye, EyeOff, Headphones } from 'lucide-react';
import type { TextbookListeningLine } from '../../types';
import { plainRichText } from '../../presenters/rich-text.presenter';
import { Button } from './Button';
import { ReadAloud } from './ReadAloud';
import { SpeakButton } from './SpeakButton';
import { RichText } from './Textbook';

export type ListeningScriptProps = {
  lines: TextbookListeningLine[];
  // Start with the transcript shown (the review studio reads it, not listens).
  transcriptOpen?: boolean;
  key?: React.Key;
};

// Listening practice for a textbook lesson (Content Redesign, FRA-297), in
// library v2. Listen first: the whole script plays through browser speech
// (the same free fr-FR path as stories), and the transcript stays hidden
// until the learner asks for it. Each transcript line can then be replayed
// alone; replaying a line pauses the script, which can be resumed.
// Speaker labels are shown but never read aloud.
export function ListeningScript({ lines, transcriptOpen = false }: ListeningScriptProps) {
  const [open, setOpen] = React.useState(transcriptOpen);
  const id = React.useId();
  const script = lines.map(line => plainRichText(line.text)).join(' ');
  return <div className="v2-listening-script">
    <div className="v2-listening-script__intro">
      <span className="v2-listening-script__icon" aria-hidden="true"><Headphones size={18} /></span>
      <p>Listen first and try to catch the key details. Then read the transcript to check.</p>
    </div>
    <div className="v2-listening-script__controls">
      <ReadAloud text={script} startLabel="Play the listening script" />
      <Button variant="ghost" size="sm" icon={open ? EyeOff : Eye} aria-expanded={open} aria-controls={id} onClick={() => setOpen(value => !value)}>{open ? 'Hide transcript' : 'Show transcript'}</Button>
    </div>
    {/* Always mounted, hidden until asked: unmounting the line buttons would
        run their cleanup, which cancels speech and cuts off script playback. */}
    <ol id={id} className="v2-listening-script__transcript" hidden={!open} lang="fr">{lines.map((line, index) => <li key={index} className={line.speaker ? 'v2-listening-script__line v2-listening-script__line--speaker' : 'v2-listening-script__line'}>
      {line.speaker && <span className="v2-listening-script__speaker">{line.speaker}</span>}
      <RichText as="span" text={line.text} />
      <SpeakButton text={plainRichText(line.text)} />
    </li>)}</ol>
  </div>;
}
