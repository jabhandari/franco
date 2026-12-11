import React from 'react';
import type { GuideParagraph, GuideSample, GuideSource, GuideTable, PublicGuide } from '../../types';
import { checkedAgainst, guideDate } from '../../presenters/public-guide.presenter';
import { PublicBreadcrumb } from './PublicBreadcrumb';
import { PublicFooter } from './PublicFooter';
import { PublicHeader } from './PublicHeader';
import { ShortAnswer } from './ShortAnswer';

function Sources({ sources }: { sources: GuideSource[] }) {
  return <span className="guide-sources">{sources.map(source => <a key={source.href} href={source.href}>{source.label}</a>)}</span>;
}
function Paragraph({ paragraph }: { paragraph: GuideParagraph; key?: React.Key }) {
  return <p>{paragraph.text} <Sources sources={paragraph.sources} /></p>;
}
function Table({ table }: { table: GuideTable }) {
  return <>
    <div className="guide-table-scroll" role="region" aria-label={table.caption} tabIndex={0}>
      <table><caption>{table.caption}</caption><thead><tr>{table.headers.map(header => <th scope="col" key={header}>{header}</th>)}</tr></thead>
        <tbody>{table.rows.map(row => <tr key={row[0]}>{row.map((cell, index) => index === 0 ? <th scope="row" key={index}>{cell}</th> : <td key={index}>{cell}</td>)}</tr>)}</tbody>
      </table>
    </div><p className="guide-table-source">Table sources: <Sources sources={table.sources} /></p>
  </>;
}
/** French text carries its dialect tag so readers, screen readers and crawlers know the variant. */
function Sample({ sample }: { sample: GuideSample }) {
  return <div className="guide-sample">
    <h3>{sample.title}</h3>
    <Paragraph paragraph={sample.basis} />
    <p className="guide-label">Practice task — original, written by Franco in the exam’s format</p>
    <blockquote className="guide-sample-block" lang={sample.lang}>{sample.prompt.map(line => <p key={line}>{line}</p>)}</blockquote>
    <p className="guide-label">{sample.answerLabel}</p>
    <blockquote className="guide-sample-block guide-sample-answer" lang={sample.lang}>{sample.answer.map(line => <p key={line}>{line}</p>)}</blockquote>
    <h3>Why this answer works</h3>
    <ul>{sample.notes.map(note => <li key={note}>{note}</li>)}</ul>
  </div>;
}

/** Who checked the guide, against which authorities, and when. "Reviewed by" appears only with a real, named reviewer. */
function ReviewLine({ guide }: { guide: PublicGuide }) {
  const date = <time dateTime={guide.reviewed}>{guideDate(guide.reviewed)}</time>;
  return <div className="guide-byline">
    {guide.reviewer
      ? <span>Reviewed by <strong>{guide.reviewer.name}</strong>, {guide.reviewer.credential}</span>
      : <span>By the Franco editorial team</span>}
    <span>{checkedAgainst(guide)} {date}</span>
  </div>;
}

export const guideDisclaimer = 'Franco is an independent learning app. These guides are not issued by France Éducation international, CCI Paris Île-de-France, IRCC or the Gouvernement du Québec. Check the linked authority’s requirements before booking or applying.';

/** Exam guide template v2 (FRA-279). No client script: navigation, citations and tables work in raw HTML. */
export function GuidePage({ guide, related }: { guide: PublicGuide; related: GuideSource[] }) {
  return <div className="guide-page">
    <PublicHeader />
    <main id="public-content" className="guide-main">
      <PublicBreadcrumb trail={[{ label: 'Home', href: '/' }, { label: 'French exam guides', href: '/guides' }, { label: guide.heading }]} />
      <div className="guide-layout">
        <article className="guide-article">
          <header className="guide-heading">
            <span className="guide-region">{guide.region}</span>
            <h1>{guide.heading}</h1>
            <ReviewLine guide={guide} />
          </header>
          <ShortAnswer facts={guide.facts}><Paragraph paragraph={guide.answer} /></ShortAnswer>
          {guide.sections.map(section => <section className="guide-section" id={section.id} key={section.id}>
            <h2>{section.question}</h2>
            {section.paragraphs.map(paragraph => <Paragraph key={paragraph.text} paragraph={paragraph} />)}
            {section.list && <ul className="guide-list">{section.list.map(item => <li key={item.text}>{item.text} <Sources sources={item.sources} /></li>)}</ul>}
            {section.table && <Table table={section.table} />}
            {section.sample && <Sample sample={section.sample} />}
          </section>)}
          <section className="guide-section guide-faq" id="faq"><h2>What else do people ask? FAQ</h2>{guide.faq.map(item => <div className="guide-faq-item" key={item.question}><h3>{item.question}</h3><Paragraph paragraph={item.answer} /></div>)}</section>
        </article>
        <aside className="guide-aside" aria-label="Guide tools">
          <nav className="guide-contents" aria-label="On this page"><strong>On this page</strong><ul>
            <li><a href="#short-answer">The short answer</a></li>
            {guide.sections.map(section => <li key={section.id}><a href={`#${section.id}`}>{section.question}</a></li>)}
            <li><a href="#faq">Frequently asked questions</a></li>
          </ul></nav>
          <section className="guide-practice" aria-label="Practise with Franco"><span className="guide-practice-tag">Free</span><p>{guide.practice.text}</p><a href={guide.practice.href}>{guide.practice.label}</a></section>
          <nav className="guide-related" aria-label="Related guides"><h2>Which guide should I read next?</h2><ul>{related.map(link => <li key={link.href}><a href={link.href}>{link.label}</a></li>)}</ul></nav>
        </aside>
      </div>
    </main>
    <PublicFooter disclaimer={guideDisclaimer} />
  </div>;
}
