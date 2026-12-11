import React from 'react';

export type TryOption = { text: string; correct: boolean };

type Props = {
  /** Radio group name and id prefix; unique on the page. */
  name: string;
  heading: string;
  /** "sticker": a raised card with a tilted lime label (landing hero). "inline": a bordered card with a heading row and an optional note. */
  headingStyle?: 'sticker' | 'inline';
  note?: string;
  eyebrow?: string;
  /** The question line. With `blank`, a gap follows it and fills with the answer once one is chosen; `promptEnd` follows the gap. */
  prompt: string;
  blank?: string;
  promptEnd?: string;
  /** Language of the prompt, and of the options when it differs from English. */
  lang?: 'fr';
  optionsLang?: 'fr';
  translation?: string;
  /** Screen-reader label for the options. */
  legend: string;
  options: TryOption[];
  /** Options per row: 2 for single words, 1 for sentences. */
  columns?: 1 | 2;
  right: React.ReactNode;
  wrong: React.ReactNode;
  /** Shown under the card, e.g. a link to practise more. */
  children?: React.ReactNode;
};

/** One static, script-free question for public pages (FRA-278, FRA-280): radio inputs and CSS :has() reveal the feedback. */
export function TryQuestion({ name, heading, headingStyle = 'inline', note, eyebrow, prompt, blank, promptEnd, lang, optionsLang, translation, legend, options, columns = 2, right, wrong, children }: Props) {
  return <section className={`public-try public-try-${headingStyle}`} aria-labelledby={`${name}-title`}>
    {headingStyle === 'sticker'
      ? <h2 id={`${name}-title`} className="public-try-tag">{heading}</h2>
      : <div className="public-try-head"><h2 id={`${name}-title`}>{heading}</h2>{note && <span>{note}</span>}</div>}
    {eyebrow && <p className="public-try-eyebrow">{eyebrow}</p>}
    <p className="public-try-prompt" lang={lang}>{prompt}{blank && <> <span className="public-try-blank"><span className="public-try-fill" aria-hidden="true">{blank}</span><span className="public-sr">blank</span></span></>}{promptEnd}</p>
    {translation && <p className="public-try-translation">{translation}</p>}
    <fieldset className={`public-try-options public-try-columns-${columns}`}>
      <legend className="public-sr">{legend}</legend>
      {options.map((option, index) => <React.Fragment key={option.text}>
        <input className="public-try-input" type="radio" name={name} id={`${name}-${index}`} value={option.text} data-correct={option.correct ? 'true' : undefined} />
        <label htmlFor={`${name}-${index}`} lang={optionsLang}>{option.text}</label>
      </React.Fragment>)}
    </fieldset>
    <p className="public-try-feedback public-try-right">{right}</p>
    <p className="public-try-feedback public-try-wrong">{wrong}</p>
    {children}
  </section>;
}
