import React from 'react';
import type { GrammarLevelGroup } from '../../presenters/grammar-page.presenter';
import { grammarLevelPath, grammarTitle, grammarTopicPath } from '../../presenters/grammar-page.presenter';
import { GrammarBreadcrumb, grammarDisclaimer } from './GrammarTopicPage';
import { PublicFooter } from './PublicFooter';
import { PublicHeader } from './PublicHeader';
import { ShortAnswer } from './ShortAnswer';

/** /grammar: every level with published topics, and every topic link, so crawlers reach each page (FRA-280). */
export function GrammarHubPage({ groups }: { groups: GrammarLevelGroup[] }) {
  return <div className="guide-page">
    <PublicHeader current="grammar" />
    <main id="public-content" className="guide-main">
      <GrammarBreadcrumb />
      <header className="guide-heading">
        <h1>French grammar, explained by level</h1>
      </header>
      <ShortAnswer>
        <p>Pick your CEFR level, then a topic. Each page comes from a reviewed lesson in Franco’s course: the rule in plain English, original examples, the mistakes learners make most, and one question to try. A level appears here once its lessons have been reviewed.</p>
      </ShortAnswer>
      <ul className="guide-index">
        {groups.map(group => <li key={group.level}>
          <h2><a href={grammarLevelPath(group.level)}>{group.level} French grammar</a></h2>
          <p>{group.topics.length} topics, in course order.</p>
          <ol className="grammar-level-list">{group.topics.map(topic => <li key={topic.topicId}><a href={grammarTopicPath(topic)}>{grammarTitle(topic)}</a></li>)}</ol>
        </li>)}
      </ul>
    </main>
    <PublicFooter disclaimer={grammarDisclaimer} />
  </div>;
}
