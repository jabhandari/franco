import React from 'react';
import { splitParagraphs } from '../../presenters/read-aloud.presenter';
import { ReadAloud } from './ReadAloud';

export type StoryPassageProps = {
  // The story text; blank lines split paragraphs.
  text: string;
  key?: React.Key;
};

// A story to read (FRA-282, the Library reader): the read-aloud control,
// then the French text one paragraph at a time. The sentence being read
// aloud is highlighted. Sentences come from the same splitter ReadAloud
// uses, so the highlighted index always matches the spoken sentence.
export function StoryPassage({ text }: StoryPassageProps) {
  const [reading, setReading] = React.useState<number | null>(null);
  const paragraphs = React.useMemo(() => {
    let offset = 0;
    return splitParagraphs(text).map((sentences) => {
      const start = offset;
      offset += sentences.length;
      return { sentences, start };
    });
  }, [text]);
  return (
    <div className="v2-story-passage">
      <ReadAloud text={text} onSentence={setReading} />
      <div className="v2-story-passage__text" lang="fr">
        {paragraphs.map(({ sentences, start }, paragraph) => (
          <p key={paragraph}>
            {sentences.map((sentence, index) => (
              <span key={index} className={start + index === reading ? 'v2-story-passage__sentence is-reading' : 'v2-story-passage__sentence'}>
                {sentence}{' '}
              </span>
            ))}
          </p>
        ))}
      </div>
    </div>
  );
}
