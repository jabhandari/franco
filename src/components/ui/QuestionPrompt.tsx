import React from 'react';
import { SpeakButton } from './SpeakButton';

export type QuestionPromptProps = {
  // The sentence a question is about.
  text: string;
  // French gets lang="fr" and a listen button; English is shown as is.
  lang?: 'fr' | 'en' | null;
  // An English meaning under a French sentence.
  meaning?: string | null;
  key?: React.Key;
};

// The sentence a lesson question asks about (FRA-253), large on a tinted
// card. A blank ("___") is read aloud as a pause.
export function QuestionPrompt({ text, lang = null, meaning = null }: QuestionPromptProps) {
  return (
    <div className="v2-question-prompt">
      {lang === 'fr' ? <SpeakButton text={text.replace(/_{2,}/g, '…')} /> : null}
      <span className="v2-question-prompt__body">
        <span className="v2-question-prompt__text" lang={lang ?? undefined}>{text}</span>
        {meaning ? <span className="v2-question-prompt__meaning">{meaning}</span> : null}
      </span>
    </div>
  );
}
