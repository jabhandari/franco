import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { LandingPage } from '../src/components/ui/LandingPage';
import { GuidePage } from '../src/components/ui/GuidePage';
import { GuidesIndexPage } from '../src/components/ui/GuidesIndexPage';
import { GrammarHubPage } from '../src/components/ui/GrammarHubPage';
import { GrammarLevelPage } from '../src/components/ui/GrammarLevelPage';
import { GrammarTopicPage } from '../src/components/ui/GrammarTopicPage';
import { LegalPage } from '../src/components/ui/LegalPage';
import { legalDocuments } from '../src/content/legal';
import { publicGuides } from '../src/content/public-guides';
import { grammarSnapshot } from '../src/content/public-grammar';
import type { GrammarSnapshot, GrammarTopic } from '../src/presenters/grammar-page.presenter';
import { clip, grammarCrumbs, grammarDescription, grammarLevelGroups, grammarLevelPath, grammarPageTitle, grammarTitle, grammarTopicPath, publishedGrammarTopics } from '../src/presenters/grammar-page.presenter';
import { breadcrumbNode, collectionGraph, grammarTopicGraph, guideGraph, guideIndexGraph, webPageNode } from './structured-data';
import type { JsonLdNode } from './structured-data';

// Register every indexable page here. HTML, sitemap and llms.txt all use this registry.
// Build-only imports deliberately avoid bundling the private app's UI barrel.
export type PublicRoute = {
  path: string;
  /** ≤ 60 characters, unique (FRA-275 audit). */
  title: string;
  /** ≤ 160 characters, unique. */
  description: string;
  component: React.ComponentType;
  /** YYYY-MM-DD the content last changed or was reviewed: sitemap lastmod, article:modified_time. */
  modified: string;
  ogType?: 'website' | 'article';
  /** llms.txt section; omitted routes are listed under "Site". */
  llmsSection?: string;
  /** schema.org nodes for this page; defaults to a single WebPage. */
  structuredData?: () => JsonLdNode[];
};
export const publicOrigin = 'https://franco-dsh.pages.dev';
const guidesHub = {
  path: '/guides',
  title: 'French exam guides: TEF, TCF, DELF, DALF and NCLC | Franco',
  description: 'Free, source-linked guides to choosing a French exam and reading its scores: TEF vs TCF vs DELF vs DALF, TEF Canada vs TCF Canada, and NCLC 7.',
};
const latestReview = publicGuides.map(guide => guide.reviewed).sort().at(-1) || '';
const latest = (topics: GrammarTopic[]) => topics.map(topic => topic.updated).sort().at(-1) || '';

/**
 * Grammar pages (FRA-280): /grammar, one page per level and one per topic, for
 * reviewed, published topics that pass the publish gate. No such topics, no routes.
 */
export function grammarRoutes(snapshot: GrammarSnapshot): PublicRoute[] {
  const topics = publishedGrammarTopics(snapshot);
  if (!topics.length) return [];
  const groups = grammarLevelGroups(topics);
  const hub = {
    path: '/grammar',
    title: 'French grammar by level, with examples | Franco',
    description: 'French grammar explained by CEFR level: each topic gives the rule, original examples, common mistakes and one question to try. Free, no account needed.',
  };
  const section = 'French grammar';
  return [{
    ...hub,
    component: () => React.createElement(GrammarHubPage, { groups }),
    modified: latest(topics),
    llmsSection: section,
    structuredData: () => collectionGraph(publicOrigin, hub.path, hub.title, hub.description,
      groups.map(group => ({ name: `${group.level} French grammar`, path: grammarLevelPath(group.level) })), grammarCrumbs()),
  }, ...groups.flatMap(({ level, topics: levelTopics }): PublicRoute[] => {
    const page = {
      path: grammarLevelPath(level),
      title: `${level} French grammar: ${levelTopics.length} topics explained | Franco`,
      description: clip(`${levelTopics.length} ${level} French grammar topics in course order, each with the rule, original examples and common mistakes: ${levelTopics.map(grammarTitle).join(', ')}.`, 160),
    };
    return [{
      ...page,
      component: () => React.createElement(GrammarLevelPage, { level, topics: levelTopics }),
      modified: latest(levelTopics),
      llmsSection: section,
      structuredData: () => collectionGraph(publicOrigin, page.path, page.title, page.description,
        levelTopics.map(topic => ({ name: grammarTitle(topic), path: grammarTopicPath(topic) })), grammarCrumbs(level)),
    }, ...levelTopics.map((topic): PublicRoute => {
      const title = grammarPageTitle(topic);
      const description = grammarDescription(topic);
      return {
        path: grammarTopicPath(topic),
        title,
        description,
        component: () => React.createElement(GrammarTopicPage, { topic, topics }),
        modified: topic.updated,
        ogType: 'article',
        llmsSection: section,
        structuredData: () => grammarTopicGraph(publicOrigin, topic, title, description),
      };
    })];
  })];
}

/** Bump when the homepage copy changes (FRA-278 redesign). Keep index.html's title, description and share tags in step with this entry. */
const landingModified = '2026-12-09';
export const publicRoutes: PublicRoute[] = [{
  path: '/',
  title: 'Learn French free: A1 to C2 lessons and exam prep | Franco',
  description: 'A free French course from A1 to C2: structured lessons, 50 stories, speaking practice and exam preparation for TCF Canada, TEF Canada and DELF.',
  component: () => React.createElement(LandingPage, { guides: publicGuides }),
  modified: landingModified,
}, {
  ...guidesHub,
  component: () => React.createElement(GuidesIndexPage, { guides: publicGuides }),
  modified: latestReview,
  llmsSection: 'French exam guides',
  structuredData: () => guideIndexGraph(publicOrigin, guidesHub.path, guidesHub.title, guidesHub.description, publicGuides),
}, ...publicGuides.map((guide): PublicRoute => ({
  path: guide.path,
  title: guide.title,
  description: guide.description,
  component: () => React.createElement(GuidePage, {
    guide,
    related: publicGuides.filter(other => other.path !== guide.path).map(other => ({ href: other.path, label: other.heading })),
  }),
  modified: guide.reviewed,
  ogType: 'article',
  llmsSection: 'French exam guides',
  structuredData: () => guideGraph(publicOrigin, guide, guide.title),
})), ...grammarRoutes(grammarSnapshot), ...legalDocuments.map((document): PublicRoute => ({
  path: document.path,
  title: document.title,
  description: document.description,
  component: () => React.createElement(LegalPage, { document }),
  modified: document.updated,
  structuredData: () => {
    const canonical = publicOrigin + document.path;
    return [
      webPageNode(publicOrigin, canonical, document.title, document.description, { breadcrumb: { '@id': `${canonical}#breadcrumb` } }),
      breadcrumbNode(publicOrigin, canonical, [{ name: 'Home', path: '/' }, { name: document.heading, path: document.path }]),
    ];
  },
}))];
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] || char));
export const routeFile = (path: string) => path === '/' ? 'index.html' : `${path.slice(1)}.html`;

export function validatePublicRoutes(routes: PublicRoute[]) {
  const keys: ('path' | 'title' | 'description')[] = ['path', 'title', 'description'];
  for (const key of keys) {
    const values = routes.map(route => route[key].trim().toLowerCase());
    if (values.some(value => !value) || new Set(values).size !== values.length) throw new Error(`Public routes require unique, nonempty ${key}`);
  }
  for (const route of routes) {
    if (route.path !== '/' && (!/^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(route.path) || /^\/(?:app|assets|404)(?:\/|$)/.test(route.path))) {
      throw new Error(`Unsupported public path: ${route.path}; reserve /app for the SPA`);
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(route.modified)) throw new Error(`${route.path}: modified must be YYYY-MM-DD`);
  }
}

/** The JSON-LD document a route publishes: one @graph, `<` escaped for inline script safety. */
export function routeStructuredData(route: PublicRoute) {
  const canonical = publicOrigin + route.path;
  const graph = route.structuredData ? route.structuredData() : [webPageNode(publicOrigin, canonical, route.title, route.description)];
  return { '@context': 'https://schema.org', '@graph': graph };
}

function headMeta(route: PublicRoute, canonical: string) {
  const title = escapeHtml(route.title);
  const description = escapeHtml(route.description);
  const image = `${publicOrigin}/og-image.png`;
  return [
    `<meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large">`,
    `<meta name="theme-color" content="#0b1728">`,
    `<link rel="icon" type="image/svg+xml" href="${publicOrigin}/favicon.svg">`,
    `<meta property="og:site_name" content="franco">`,
    `<meta property="og:type" content="${route.ogType || 'website'}">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${description}">`,
    `<meta property="og:url" content="${canonical}">`,
    `<meta property="og:image" content="${image}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${title}">`,
    route.ogType === 'article' ? `<meta property="article:modified_time" content="${route.modified}">` : '',
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${title}">`,
    `<meta name="twitter:description" content="${description}">`,
    `<meta name="twitter:image" content="${image}">`,
  ].join('');
}

export function renderPublicRoute(route: PublicRoute, homeTemplate: string, css: string) {
  const body = renderToStaticMarkup(React.createElement(route.component));
  if (route.path === '/') return homeTemplate.replace('<!--landing-css-->', `<style>${css}</style>`).replace('<!--landing-->', body);
  const canonical = publicOrigin + route.path;
  const data = JSON.stringify(routeStructuredData(route)).replace(/</g, '\\u003c');
  return `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${escapeHtml(route.title)}</title><meta name="description" content="${escapeHtml(route.description)}"><link rel="canonical" href="${canonical}">${headMeta(route, canonical)}<script type="application/ld+json">${data}</script><style>${css}</style></head><body>${body}</body></html>`;
}

export function renderSitemap(routes: PublicRoute[]) {
  validatePublicRoutes(routes);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${routes.map(route => `  <url><loc>${publicOrigin}${route.path}</loc><lastmod>${route.modified}</lastmod></url>`).join('\n')}\n</urlset>\n`;
}

/** llms.txt (llmstxt.org): a plain-Markdown map of the public site for AI crawlers and answer engines. */
export function renderLlmsTxt(routes: PublicRoute[]) {
  validatePublicRoutes(routes);
  const sections = new Map<string, PublicRoute[]>();
  for (const route of routes) {
    const name = route.llmsSection || 'Site';
    sections.set(name, [...(sections.get(name) || []), route]);
  }
  const entry = (route: PublicRoute) => `- [${route.title}](${publicOrigin}${route.path}): ${route.description} Last reviewed ${route.modified}.`;
  return [
    '# franco',
    '',
    '> Free French-learning app for CEFR A1–C2 with independent, practice-grade exam preparation. Public guides are static HTML and cite FEI, CCI, IRCC and Québec government sources beside each claim. Franco is not affiliated with any exam body.',
    '',
    ...[...sections].flatMap(([name, items]) => [`## ${name}`, '', ...items.map(entry), '']),
  ].join('\n');
}
