import React from 'react';
import type { GrammarTopic } from '../../presenters/grammar-page.presenter';
import { grammarCrumbs, grammarHeading, grammarLessonHref, grammarLevelPath, grammarTitle, grammarTopicPath, lessonTitle, neighbours, questionParts } from '../../presenters/grammar-page.presenter';
import { guideDate } from '../../presenters/public-guide.presenter';
import { PublicBreadcrumb } from './PublicBreadcrumb';
import { PublicFooter } from './PublicFooter';
import { PublicHeader } from './PublicHeader';
import { ShortAnswer } from './ShortAnswer';
import { TryQuestion } from './TryQuestion';

export const grammarDisclaimer = 'Franco is an independent learning app. Its grammar pages are written by Franco from its own course and are not issued by an exam provider. Examples are original.';

/** Breadcrumb from the shared trail: every crumb links except the current page. */
export function GrammarBreadcrumb({ level, topic }: { level?: string; topic?: GrammarTopic }) {
  const crumbs = grammarCrumbs(level, topic);
  return <PublicBreadcrumb trail={crumbs.map((crumb, index) => index === crumbs.length - 1 ? { label: crumb.name } : { label: crumb.name, href: crumb.path })} />;
}

function Question({ topic }: { topic: GrammarTopic }) {
  const question = topic.question;
  if (!question) return null;
  const parts = questionParts(question);
  const answer = question.choices.find(choice => choice.id === question.correct);
  // The choice text carries its own full stop, so none follows the closing quote.
  const meaning = answer && (parts.french ? <>It means “{answer.text}”</> : <>The answer is “{answer.text}”</>);
  return <TryQuestion
    name="grammar-try" heading="Try it" note="One question. No account needed."
    eyebrow={parts.french ? parts.instruction : undefined}
    prompt={parts.french || parts.instruction} lang={parts.french ? 'fr' : undefined}
    legend="Choose an answer" columns={1}
    options={question.choices.map(choice => ({ text: choice.text, correct: choice.id === question.correct }))}
    right={<><strong>Right.</strong> <span>{meaning}</span></>}
    wrong={<><strong>Not quite.</strong> <span>{meaning}</span></>}
  >
    <a className="grammar-try-more" href={grammarLessonHref(topic)}>Practise {grammarTitle(topic).toLowerCase()} in Franco</a>
  </TryQuestion>;
}

/** Public grammar topic page (FRA-280): static, built from one reviewed, published lesson. */
export function GrammarTopicPage({ topic, topics }: { topic: GrammarTopic; topics: GrammarTopic[] }) {
  const { previous, next } = neighbours(topics, topic);
  const levelTopics = topics.filter(other => other.level === topic.level);
  const patterns = topic.lessons.filter(lesson => lesson.example);
  const [first] = topic.examples;
  return <div className="guide-page">
    <PublicHeader />
    <main id="public-content" className="guide-main">
      <GrammarBreadcrumb level={topic.level} topic={topic} />
      <div className="guide-layout">
        <article className="guide-article">
          <header className="guide-heading">
            <ul className="grammar-chips" aria-label="About this topic">
              <li className="grammar-chip-level">CEFR {topic.level}</li>
              <li>Topic {topic.position} of {topic.of}</li>
              <li>{topic.lessons.length} lessons</li>
            </ul>
            <h1>{grammarHeading(topic)}</h1>
            <div className="guide-byline">
              <span>By the Franco editorial team</span>
              <span>Updated <time dateTime={topic.updated}>{guideDate(topic.updated)}</time></span>
            </div>
          </header>
          <ShortAnswer>
            <p>{topic.explanation}</p>
            {first && <p className="grammar-example"><span lang="fr">{first.french}</span><span>{first.english}</span></p>}
          </ShortAnswer>
          <section className="guide-section" id="when">
            <h2>When do you use it?</h2>
            <p>{topic.outcome}</p>
            <div className="guide-table-scroll" role="region" aria-label="Uses, with examples" tabIndex={0}>
              <table>
                <caption>Uses, with an original example of each</caption>
                <thead><tr><th scope="col">Use</th><th scope="col">French</th><th scope="col">English</th></tr></thead>
                <tbody>{patterns.map(lesson => <tr key={lesson.id}>
                  <th scope="row">{lessonTitle(lesson)}</th><td lang="fr">{lesson.example?.french}</td><td>{lesson.example?.english}</td>
                </tr>)}</tbody>
              </table>
            </div>
          </section>
          <section className="guide-section" id="examples">
            <h2>Examples</h2>
            <ul className="grammar-examples">{topic.examples.map(example => <li key={example.french}><span lang="fr">{example.french}</span><span>{example.english}</span></li>)}</ul>
          </section>
          <Question topic={topic} />
          <section className="guide-section" id="mistakes">
            <h2>Common mistakes</h2>
            <ul className="grammar-mistakes">{topic.mistakes.map(mistake => <li key={mistake.wrong}>
              <p className="grammar-wrong"><span className="grammar-mark">Not</span> <s lang="fr">{mistake.wrong}</s></p>
              <p className="grammar-right"><span className="grammar-mark">But</span> <span lang="fr">{mistake.right}</span></p>
              <p>{mistake.why}</p>
            </li>)}</ul>
          </section>
          <nav className="grammar-pager" aria-label="Previous and next topic">
            {previous && <a rel="prev" href={grammarTopicPath(previous)}><span>Previous topic</span>{grammarTitle(previous)}</a>}
            {next && <a rel="next" href={grammarTopicPath(next)}><span>Next topic</span>{grammarTitle(next)}</a>}
          </nav>
        </article>
        <aside className="guide-aside" aria-label="Topic tools">
          <section className="guide-practice" aria-labelledby="grammar-lessons-title">
            <span className="guide-practice-tag">Free</span>
            <h2 id="grammar-lessons-title" className="grammar-lessons-title">Learn this in {topic.lessons.length} short lessons</h2>
            <ol className="grammar-lessons">{topic.lessons.map(lesson => <li key={lesson.id}><a href={grammarLessonHref(topic, lesson)}>{lessonTitle(lesson)}</a></li>)}</ol>
            <a href="/app/signup">Start free</a>
          </section>
          <nav className="guide-related" aria-labelledby="grammar-level-title">
            <h2 id="grammar-level-title"><a href={grammarLevelPath(topic.level)}>All {topic.level} grammar</a></h2>
            <ol className="grammar-level-list">{levelTopics.map(other => <li key={other.topicId}>
              {other.topicId === topic.topicId
                ? <span aria-current="page">{grammarTitle(other)}</span>
                : <a href={grammarTopicPath(other)}>{grammarTitle(other)}</a>}
            </li>)}</ol>
          </nav>
        </aside>
      </div>
    </main>
    <PublicFooter disclaimer={grammarDisclaimer} />
  </div>;
}
