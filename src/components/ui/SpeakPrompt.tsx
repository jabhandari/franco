import React from 'react';
import { Mic } from 'lucide-react';
import { Button } from './Button';
import { Panel } from './Panel';
import { SectionHeader } from './SectionHeader';
import { Tag } from './Tag';
import type { LinkAction } from './ActionLink';

export type SpeakPromptProps = {
  heading?: React.ReactNode;
  meta?: React.ReactNode;
  prompt: React.ReactNode;
  hint?: React.ReactNode;
  // What the prompt practises, when it targets a weak concept.
  focus?: React.ReactNode;
  // Opens the speaking screen ("Record").
  action: LinkAction;
  key?: React.Key;
};

// "Say it out loud" (FRA-254, Today everyday): one speaking prompt and a
// link to record it.
export function SpeakPrompt({ heading = 'Say it out loud', meta, prompt, hint, focus, action }: SpeakPromptProps) {
  const headingId = React.useId();
  return (
    <Panel tone="plain" aria-labelledby={headingId}>
      <SectionHeader id={headingId} title={heading} meta={meta} />
      <p className="v2-speak-prompt__prompt">{prompt}</p>
      {focus ? <Tag tone="primary">{focus}</Tag> : null}
      {hint ? <p className="v2-speak-prompt__hint">{hint}</p> : null}
      <div className="v2-card-footer">
        <Button variant="secondary" wide href={action.href} onNavigate={action.onNavigate} icon={Mic}>{action.label}</Button>
      </div>
    </Panel>
  );
}
