import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import type { PublicRoute } from './public-routes';

// FRA-275: the SEO/AEO basics every public page keeps, enforced by a test instead of by review.
// One audit serves both `npm test` (an in-memory render of the registry) and the postbuild check (dist/).
export type SeoRule =
  | 'title' | 'description' | 'canonical' | 'open-graph' | 'twitter' | 'robots-meta'
  | 'json-ld' | 'h1' | 'sitemap' | 'llms' | 'static-content' | 'placeholder' | 'dates' | 'robots-txt';
export type SeoViolation = { rule: SeoRule; path: string; detail: string };
export type PublicSite = {
  origin: string;
  routes: PublicRoute[];
  /** Route path → the HTML a crawler receives for it. */
  pages: Map<string, string>;
  sitemap: string;
  llms: string;
  robots: string;
  /** YYYY-MM-DD; dates after it are rejected. Defaults to today (UTC). */
  today?: string;
};

export const titleLimit = 60;
export const descriptionLimit = 160;

// schema.org types each page family publishes. A new family without an entry
// gets the registry default (one WebPage) and must add a row here.
const homeTypes = ['Organization', 'WebSite', 'Course', 'FAQPage'];
const hubTypes = ['CollectionPage', 'BreadcrumbList'];
const guideTypes = ['WebPage', 'Article', 'FAQPage', 'BreadcrumbList'];
const grammarTopicTypes = ['WebPage', 'LearningResource', 'BreadcrumbList'];
const legalTypes = ['WebPage', 'BreadcrumbList'];
export function expectedSchemaTypes(path: string) {
  if (path === '/') return homeTypes;
  if (path === '/guides' || /^\/grammar(?:\/[a-c][12][a-z]?)?$/.test(path)) return hubTypes;
  if (/^\/guides\/[a-z0-9-]+$/.test(path)) return guideTypes;
  if (/^\/grammar\/[a-c][12][a-z]?\/[a-z0-9-]+$/.test(path)) return grammarTopicTypes;
  if (path === '/privacy' || path === '/terms') return legalTypes;
  return ['WebPage'];
}

// Editorial placeholders that must never reach a crawler: "[REVIEWER NAME]", "{{date}}", "TODO", "YYYY-MM-DD"…
const placeholders = [
  /\[[A-Z][A-Z0-9 _/-]+\]/,
  /\{\{[^}]*\}\}/,
  /\b(?:TODO|TBD|FIXME|XXX|YYYY|MM\/DD|DD\/MM)\b/,
  /\b(?:reviewer|author) name\b/i,
  /lorem ipsum/i,
  /\bundefined\b|\bNaN\b|\[object Object\]/,
];

export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
export type JsonObject = { [key: string]: Json };
// JSON.parse only ever produces JSON values, so its result is a Json.
export const parseJson = (text: string): Json => JSON.parse(text);
export const isObject = (value: Json): value is JsonObject => typeof value === 'object' && value !== null && !Array.isArray(value);
const asList = (value: Json | undefined): Json[] => value === undefined ? [] : Array.isArray(value) ? value : [value];
const squash = (value: string) => value.replace(/\s+/g, ' ').trim();
const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const todayUtc = () => new Date().toISOString().slice(0, 10);
/** A real calendar date in YYYY-MM-DD form, not after `today`. */
export function isPastDate(value: string, today: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value && value <= today;
}

/** Every node in a JSON-LD value, depth first. */
function* nodes(value: Json): Generator<JsonObject> {
  if (Array.isArray(value)) for (const item of value) yield* nodes(item);
  else if (isObject(value)) {
    yield value;
    for (const child of Object.values(value)) yield* nodes(child);
  }
}

/** A robots.txt rule set for `User-agent: *`, matched the way Google documents it (longest match, Allow wins ties). */
export function robotsAllows(robots: string, path: string) {
  const rules: { allow: boolean; pattern: string }[] = [];
  let agents: string[] = [];
  let inRules = false;
  for (const raw of robots.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const match = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!match) continue;
    const field = match[1].toLowerCase();
    if (field === 'user-agent') {
      if (inRules) agents = [];
      inRules = false;
      agents.push(match[2].trim());
    } else if (field === 'allow' || field === 'disallow') {
      inRules = true;
      if (agents.includes('*') && match[2]) rules.push({ allow: field === 'allow', pattern: match[2].trim() });
    }
  }
  const matching = rules.filter(rule => new RegExp('^' + rule.pattern.split('*').map(escapeRegExp).join('.*').replace(/\\\$$/, '$')).test(path));
  matching.sort((a, b) => b.pattern.length - a.pattern.length || Number(b.allow) - Number(a.allow));
  return matching.length === 0 || matching[0].allow;
}

// Parsed pages, most recent last. Audits of one site reuse the unchanged pages (the mutation test audits it 240 times).
const parsed = new Map<string, Document>();
function parseHtml(html: string) {
  const cached = parsed.get(html);
  parsed.delete(html);
  const document = cached || new JSDOM(html).window.document;
  parsed.set(html, document);
  if (parsed.size > 16) parsed.delete(parsed.keys().next().value || '');
  return document;
}

/** Text a crawler reads without running JavaScript: the route component rendered on the server. */
const renderedText = new WeakMap<PublicRoute['component'], string>();
export function staticText(route: PublicRoute) {
  const cached = renderedText.get(route.component);
  if (cached !== undefined) return cached;
  const text = squash(JSDOM.fragment(renderToStaticMarkup(React.createElement(route.component))).textContent || '');
  renderedText.set(route.component, text);
  return text;
}

export function auditPublicSite(site: PublicSite): SeoViolation[] {
  const violations: SeoViolation[] = [];
  const today = site.today || todayUtc();
  const fail = (rule: SeoRule, path: string, detail: string) => violations.push({ rule, path, detail });
  const definedIds = new Set<string>();
  const references: { path: string; id: string }[] = [];
  const seen = { title: new Map<string, string>(), description: new Map<string, string>() };
  const sitemapEntries = [...site.sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(match => ({
    loc: match[1].match(/<loc>([^<]*)<\/loc>/)?.[1] || '',
    lastmod: match[1].match(/<lastmod>([^<]*)<\/lastmod>/)?.[1],
  }));
  const llmsLines = site.llms.split('\n');
  const scanForPlaceholders = (path: string, where: string, text: string) => {
    for (const pattern of placeholders) {
      const found = text.match(pattern);
      if (found) {
        fail('placeholder', path, `${where} contains placeholder "${found[0]}"`);
        return;
      }
    }
  };

  for (const route of site.routes) {
    const { path } = route;
    const canonical = site.origin + path;
    const html = site.pages.get(path);
    if (html === undefined) {
      fail('static-content', path, 'no HTML page for this route');
      continue;
    }
    const document = parseHtml(html);
    const head = document.head;
    const meta = (attribute: 'name' | 'property', key: string) => [...head.querySelectorAll(`meta[${attribute}="${key}"]`)].map(tag => tag.getAttribute('content') || '');

    // Title and description: one each, matching the registry, within SERP limits, unique across the site.
    const titles = [...head.querySelectorAll('title')].map(tag => squash(tag.textContent || ''));
    if (titles.length !== 1) fail('title', path, `expected one <title>, found ${titles.length}`);
    const title = titles[0] || '';
    if (title !== route.title) fail('title', path, `<title> "${title}" differs from the registry title "${route.title}"`);
    if (!title) fail('title', path, 'empty <title>');
    if (title.length > titleLimit) fail('title', path, `title is ${title.length} characters (limit ${titleLimit})`);
    const descriptions = meta('name', 'description').map(squash);
    if (descriptions.length !== 1) fail('description', path, `expected one meta description, found ${descriptions.length}`);
    const description = descriptions[0] || '';
    if (description !== route.description) fail('description', path, 'meta description differs from the registry description');
    if (!description) fail('description', path, 'empty meta description');
    if (description.length > descriptionLimit) fail('description', path, `description is ${description.length} characters (limit ${descriptionLimit})`);
    const unique = (key: 'title' | 'description', value: string) => {
      const other = seen[key].get(value.toLowerCase());
      if (value && other) fail(key, path, `${key} duplicates ${other}`);
      seen[key].set(value.toLowerCase(), path);
    };
    unique('title', title);
    unique('description', description);

    const canonicals = [...head.querySelectorAll('link[rel~="canonical"]')].map(link => link.getAttribute('href') || '');
    if (canonicals.length !== 1 || canonicals[0] !== canonical) fail('canonical', path, `expected one canonical ${canonical}, found ${JSON.stringify(canonicals)}`);

    // Share cards (Open Graph, Twitter) repeat the page's own title, description and URL.
    const ogType = route.ogType || 'website';
    const expectOne = (rule: SeoRule, attribute: 'name' | 'property', key: string, check: (value: string) => boolean, want: string) => {
      const values = meta(attribute, key);
      if (values.length !== 1 || !check(values[0])) fail(rule, path, `${key}: expected ${want}, found ${JSON.stringify(values)}`);
    };
    const absolute = (value: string) => value.startsWith(site.origin + '/');
    expectOne('open-graph', 'property', 'og:title', value => value === title, JSON.stringify(title));
    expectOne('open-graph', 'property', 'og:description', value => value === description, 'the meta description');
    expectOne('open-graph', 'property', 'og:url', value => value === canonical, canonical);
    expectOne('open-graph', 'property', 'og:type', value => value === ogType, ogType);
    expectOne('open-graph', 'property', 'og:image', absolute, `an image URL on ${site.origin}`);
    if (ogType === 'article') expectOne('open-graph', 'property', 'article:modified_time', value => value === route.modified, route.modified);
    expectOne('twitter', 'name', 'twitter:card', value => value === 'summary_large_image', 'summary_large_image');
    expectOne('twitter', 'name', 'twitter:title', value => value === title, JSON.stringify(title));
    expectOne('twitter', 'name', 'twitter:description', value => value === description, 'the meta description');
    expectOne('twitter', 'name', 'twitter:image', absolute, `an image URL on ${site.origin}`);
    for (const robots of meta('name', 'robots')) {
      if (/\b(?:noindex|nofollow|none)\b/i.test(robots)) fail('robots-meta', path, `meta robots "${robots}" blocks a public page`);
    }

    // JSON-LD: one parseable schema.org graph of this family's types, its main node naming this page.
    const blocks = [...document.querySelectorAll('script[type="application/ld+json"]')].map(script => script.textContent || '');
    if (blocks.length !== 1) fail('json-ld', path, `expected one JSON-LD block, found ${blocks.length}`);
    let graph: JsonObject[] = [];
    try {
      const data = parseJson(blocks[0] || '');
      if (!isObject(data) || data['@context'] !== 'https://schema.org' || !Array.isArray(data['@graph'])) {
        fail('json-ld', path, 'JSON-LD must be {"@context": "https://schema.org", "@graph": [...]}');
      } else {
        graph = data['@graph'].filter(isObject);
        scanForPlaceholders(path, 'JSON-LD', blocks[0]);
      }
    } catch (error) {
      fail('json-ld', path, `JSON-LD does not parse: ${error instanceof Error ? error.message : String(error)}`);
    }
    const types = graph.map(node => node['@type']);
    const expected = expectedSchemaTypes(path);
    if (graph.length && JSON.stringify(types) !== JSON.stringify(expected)) fail('json-ld', path, `graph types ${JSON.stringify(types)}, expected ${JSON.stringify(expected)}`);
    if (graph.length && !graph.some(node => node.url === canonical)) fail('json-ld', path, `no node has url ${canonical}`);
    const page = graph.find(node => node['@id'] === canonical);
    if (page && (page.name !== title || page.description !== description)) fail('json-ld', path, 'the page node\'s name and description must match the title and meta description');
    const pageIds = new Set<string>();
    for (const node of graph.flatMap(top => [...nodes(top)])) {
      const id = node['@id'];
      const keys = Object.keys(node);
      if (typeof id === 'string' && keys.length === 1) {
        references.push({ path, id });
        continue;
      }
      if (typeof node['@type'] !== 'string' || !node['@type']) fail('json-ld', path, `node without a @type: ${JSON.stringify(node).slice(0, 80)}`);
      if (id !== undefined) {
        if (typeof id !== 'string' || !absolute(id)) fail('json-ld', path, `@id ${JSON.stringify(id)} is not a URL on ${site.origin}`);
        else if (pageIds.has(id)) fail('json-ld', path, `duplicate @id ${id}`);
        else {
          pageIds.add(id);
          definedIds.add(id);
        }
      }
      for (const key of ['url', 'item', 'image']) {
        for (const value of asList(node[key])) if (typeof value !== 'string' || !/^https?:\/\//.test(value)) fail('json-ld', path, `${key} ${JSON.stringify(value)} is not an absolute URL`);
      }
      for (const key of ['datePublished', 'dateModified', 'lastReviewed']) {
        const value = node[key];
        if (value === undefined) continue;
        if (typeof value !== 'string' || !isPastDate(value, today)) fail('dates', path, `${key} ${JSON.stringify(value)} is not a real past date`);
        else if (key === 'dateModified' && value !== route.modified) fail('dates', path, `dateModified ${value} differs from the registry date ${route.modified}`);
      }
    }

    // Exactly one h1, and the page's words are in the HTML itself (no client-rendered shell).
    const h1s = [...document.querySelectorAll('h1')];
    if (h1s.length !== 1 || !squash(h1s[0].textContent || '')) fail('h1', path, `expected one nonempty <h1>, found ${h1s.length}`);
    const body = document.body;
    const bodyText = squash(body.textContent || '');
    if (document.querySelector('#root')) fail('static-content', path, 'page contains a client-side mount point (#root)');
    for (const script of body.querySelectorAll('script')) {
      if (script.getAttribute('type') !== 'application/ld+json') fail('static-content', path, `body runs a script (${script.getAttribute('src') || 'inline'}); public pages are static HTML`);
    }
    const expectedText = staticText(route);
    if (!expectedText || !bodyText.includes(expectedText)) fail('static-content', path, 'the server-rendered page text is missing from the static HTML');
    if (bodyText.split(' ').length < 50) fail('static-content', path, `only ${bodyText.split(' ').length} words of static text`);

    // Visible text and every meta value stay free of placeholders; displayed dates are real.
    scanForPlaceholders(path, 'page text', bodyText);
    scanForPlaceholders(path, '<head> metadata', [title, ...[...head.querySelectorAll('meta[content]')].map(tag => tag.getAttribute('content'))].join('\n'));
    for (const time of document.querySelectorAll('time')) {
      const value = time.getAttribute('datetime') || '';
      if (!isPastDate(value, today)) fail('dates', path, `<time datetime="${value}"> is not a real past date`);
    }

    // Crawl graph: one sitemap entry with a real lastmod, and an llms.txt entry.
    const entries = sitemapEntries.filter(entry => entry.loc === canonical);
    if (entries.length !== 1) fail('sitemap', path, `expected one sitemap <loc>${canonical}</loc>, found ${entries.length}`);
    else if (!entries[0].lastmod || !isPastDate(entries[0].lastmod, today) || entries[0].lastmod !== route.modified) {
      fail('sitemap', path, `sitemap lastmod ${JSON.stringify(entries[0].lastmod)} must be the registry date ${route.modified}`);
    }
    if (!isPastDate(route.modified, today)) fail('dates', path, `registry date ${JSON.stringify(route.modified)} is not a real past date`);
    if (!llmsLines.some(line => line.startsWith(`- [${route.title}](${canonical}): ${route.description}`))) fail('llms', path, 'no llms.txt entry "- [title](url): description"');
    if (!robotsAllows(site.robots, path)) fail('robots-txt', path, 'robots.txt disallows this public page');
  }

  // Site level: references resolve, the sitemap lists only public pages, robots.txt keeps /app private.
  for (const { path, id } of references) if (!definedIds.has(id)) fail('json-ld', path, `@id reference ${id} is not defined on any public page`);
  const registered = new Set(site.routes.map(route => site.origin + route.path));
  for (const entry of sitemapEntries) if (!registered.has(entry.loc)) fail('sitemap', entry.loc, 'sitemap lists a page that is not in the public registry');
  scanForPlaceholders('llms.txt', 'llms.txt', site.llms);
  for (const path of ['/app', '/app/practice', '/app/login']) if (robotsAllows(site.robots, path)) fail('robots-txt', path, 'robots.txt must disallow /app');
  if (!site.robots.split(/\r?\n/).some(line => line.trim() === `Sitemap: ${site.origin}/sitemap.xml`)) fail('robots-txt', '/robots.txt', `missing "Sitemap: ${site.origin}/sitemap.xml"`);
  return violations;
}

export const formatViolations = (violations: SeoViolation[]) => violations.map(item => `  [${item.rule}] ${item.path}: ${item.detail}`).join('\n');
