import React from 'react';
import type { GrammarTopic } from '../../presenters/grammar-page.presenter';
import { grammarTitle, grammarTopicPath } from '../../presenters/grammar-page.presenter';
import { GrammarBreadcrumb, grammarDisclaimer } from './GrammarTopicPage';
import { PublicFooter } from './PublicFooter';
import { PublicHeader } from './PublicHeader';
import { ShortAnswer } from './ShortAnswer';

/** One CEFR level's published grammar topics, in course order (FRA-280). */
export function GrammarLevelPage({ level, topics }: { level: string; topics: GrammarTopic[] }) {
  return <div className="guide-page">
    <PublicHeader />
    <main id="public-content" className="guide-main">
      <GrammarBreadcrumb level={level} />
      <header className="guide-heading">
        <span className="guide-region">CEFR {level}</span>
        <h1>{level} French grammar</h1>
      </header>
      <ShortAnswer>
        <p>These {topics.length} {level} topics follow the order of Franco’s course. Each page explains one rule, shows original examples and the mistakes learners make most, and ends with a question you can try without an account.</p>
      </ShortAnswer>
      <ol className="guide-index grammar-index">
        {topics.map(topic => <li key={topic.topicId}>
          <span className="grammar-index-number">Topic {topic.position} of {topic.of}</span>
          <h2><a href={grammarTopicPath(topic)}>{grammarTitle(topic)}</a></h2>
          <p>{topic.outcome}</p>
          <span className="guide-index-date">{topic.lessons.length} lessons</span>
        </li>)}
      </ol>
    </main>
    <PublicFooter disclaimer={grammarDisclaimer} />
  </div>;
}
