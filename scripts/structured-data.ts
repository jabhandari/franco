import type { PublicGuide } from '../src/types';
import type { GrammarTopic } from '../src/presenters/grammar-page.presenter';
import { grammarCrumbs, grammarHeading, grammarTopicPath } from '../src/presenters/grammar-page.presenter';
import { guideSources } from '../src/presenters/public-guide.presenter';

export { guideSources };

// schema.org JSON-LD for static public pages. Every claim here mirrors text
// that is visible on the page (headline, FAQ answers, breadcrumbs, sources),
// so search engines and answer engines can trust and quote it.
type JsonLdValue = string | number | boolean | JsonLdNode | JsonLdValue[];
export type JsonLdNode = { [key: string]: JsonLdValue };

export type Crumb = { name: string; path: string };

const ref = (id: string): JsonLdNode => ({ '@id': id });

/** Ids already published by the homepage graph in index.html. */
export const siteIds = (origin: string) => ({
  organization: `${origin}/#organization`,
  website: `${origin}/#website`,
});

export function breadcrumbNode(origin: string, canonical: string, crumbs: Crumb[]): JsonLdNode {
  return {
    '@type': 'BreadcrumbList',
    '@id': `${canonical}#breadcrumb`,
    itemListElement: crumbs.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      item: origin + crumb.path,
    })),
  };
}

export function webPageNode(origin: string, canonical: string, title: string, description: string, extra: JsonLdNode = {}): JsonLdNode {
  return {
    '@type': 'WebPage',
    '@id': canonical,
    url: canonical,
    name: title,
    description,
    inLanguage: 'en',
    isPartOf: ref(siteIds(origin).website),
    ...extra,
  };
}

export const guideCrumbs = (guide: PublicGuide): Crumb[] => [
  { name: 'Home', path: '/' },
  { name: 'French exam guides', path: '/guides' },
  { name: guide.heading, path: guide.path },
];

export function guideGraph(origin: string, guide: PublicGuide, title: string): JsonLdNode[] {
  const canonical = origin + guide.path;
  const ids = siteIds(origin);
  return [
    webPageNode(origin, canonical, title, guide.description, {
      breadcrumb: ref(`${canonical}#breadcrumb`),
      mainEntity: ref(`${canonical}#article`),
      dateModified: guide.reviewed,
      lastReviewed: guide.reviewed,
      // schema.org puts reviewedBy on WebPage. Only a real, named reviewer is published.
      ...(guide.reviewer ? { reviewedBy: { '@type': 'Person', name: guide.reviewer.name, description: guide.reviewer.credential } } : {}),
    }),
    {
      '@type': 'Article',
      '@id': `${canonical}#article`,
      headline: guide.heading,
      description: guide.description,
      abstract: guide.answer.text,
      inLanguage: 'en',
      datePublished: guide.reviewed,
      dateModified: guide.reviewed,
      author: ref(ids.organization),
      publisher: ref(ids.organization),
      mainEntityOfPage: ref(canonical),
      image: `${origin}/og-image.png`,
      articleSection: guide.sections.map(section => section.question),
      citation: guideSources(guide).map(source => ({ '@type': 'CreativeWork', name: source.label, url: source.href })),
    },
    {
      '@type': 'FAQPage',
      '@id': `${canonical}#faq`,
      url: `${canonical}#faq`,
      isPartOf: ref(canonical),
      mainEntity: guide.faq.map(item => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: { '@type': 'Answer', text: item.answer.text },
      })),
    },
    breadcrumbNode(origin, canonical, guideCrumbs(guide)),
  ];
}

/** A hub page: a CollectionPage listing its pages, and its breadcrumb. */
export function collectionGraph(origin: string, path: string, title: string, description: string, items: Crumb[], crumbs: Crumb[]): JsonLdNode[] {
  const canonical = origin + path;
  return [
    {
      ...webPageNode(origin, canonical, title, description, { breadcrumb: ref(`${canonical}#breadcrumb`) }),
      '@type': 'CollectionPage',
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: items.map((item, index) => ({ '@type': 'ListItem', position: index + 1, url: origin + item.path, name: item.name })),
      },
    },
    breadcrumbNode(origin, canonical, crumbs),
  ];
}

export function guideIndexGraph(origin: string, path: string, title: string, description: string, guides: PublicGuide[]): JsonLdNode[] {
  return collectionGraph(origin, path, title, description, guides.map(guide => ({ name: guide.heading, path: guide.path })), [{ name: 'Home', path: '/' }, { name: 'French exam guides', path }]);
}

/** A grammar topic page (FRA-280): the page, the lesson it teaches, and its breadcrumb. */
export function grammarTopicGraph(origin: string, topic: GrammarTopic, title: string, description: string): JsonLdNode[] {
  const canonical = origin + grammarTopicPath(topic);
  const ids = siteIds(origin);
  return [
    webPageNode(origin, canonical, title, description, {
      breadcrumb: ref(`${canonical}#breadcrumb`),
      mainEntity: ref(`${canonical}#lesson`),
      dateModified: topic.updated,
    }),
    {
      '@type': 'LearningResource',
      '@id': `${canonical}#lesson`,
      name: grammarHeading(topic),
      description,
      abstract: topic.explanation,
      teaches: topic.outcome,
      educationalLevel: `CEFR ${topic.level}`,
      learningResourceType: 'Grammar explanation',
      inLanguage: 'en',
      isAccessibleForFree: true,
      dateModified: topic.updated,
      author: ref(ids.organization),
      publisher: ref(ids.organization),
      mainEntityOfPage: ref(canonical),
    },
    breadcrumbNode(origin, canonical, grammarCrumbs(topic.level, topic)),
  ];
}
