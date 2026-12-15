import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { grammarSnapshot } from '../src/content/public-grammar';
import { grammarLevelPath, grammarLevels, grammarTopicErrors, grammarTopicPath, publishedGrammarTopics } from '../src/presenters/grammar-page.presenter';
import type { GrammarSnapshot } from '../src/presenters/grammar-page.presenter';
import { carryDates, draftSnapshot, snapshotModule, topicFromPack } from './public-grammar';
import { grammarRoutes, publicOrigin, publicRoutes, renderLlmsTxt, renderPublicRoute, renderSitemap, validatePublicRoutes } from './public-routes';
import { auditPublicSite, formatViolations, isObject, parseJson } from './seo-audit';

// FRA-280. The fixture is the repository's DRAFT B1 curriculum (review_status "generated"):
// it exercises the templates and the gate here, and is never published.
const updated = '2026-12-01';
const fixture = await draftSnapshot('B1', updated);
assert.equal(fixture.topics.length, 15, 'all 15 B1 packs are original content');
for (const topic of fixture.topics) assert.deepEqual(grammarTopicErrors(topic), [], topic.topicId);
const topics = publishedGrammarTopics(fixture);
assert.equal(topics.length, 15);
assert.deepEqual(topics.map(topic => topic.position), Array.from({ length: 15 }, (_, index) => index + 1));

// Routes: the hub, one level page and the 15 topics, with unique paths.
const routes = grammarRoutes(fixture);
assert.equal(routes.length, 17);
assert.equal(new Set(routes.map(route => route.path)).size, 17);
assert.deepEqual(routes.slice(0, 2).map(route => route.path), ['/grammar', '/grammar/b1']);
assert.equal(grammarTopicPath(topics[8]), '/grammar/b1/introduction-to-subjunctive');

// No reviewed topics, no routes: the committed snapshot alone decides what the build publishes.
assert.deepEqual(grammarRoutes({ topics: [] }), []);
assert.deepEqual(publicRoutes.filter(route => route.path.startsWith('/grammar')).map(route => route.path), grammarRoutes(grammarSnapshot).map(route => route.path));
const thin: GrammarSnapshot = { topics: fixture.topics.map(topic => topic.topicId === 'B1-09' ? { ...topic, mistakes: topic.mistakes.slice(0, 1) } : topic) };
assert.equal(grammarRoutes(thin).length, 16, 'a thin topic is left out');
assert.ok(!grammarRoutes(thin).some(route => route.path === '/grammar/b1/introduction-to-subjunctive'));
assert.deepEqual(grammarRoutes({ topics: fixture.topics.map(topic => ({ ...topic, explanation: 'Short.' })) }), []);

// FRA-281: every level. B1 and topics with authored practice (FRA-326, content/curriculum/practice)
// have common mistakes; the rest fail the gate, and the sitemap lists only the topics that pass it.
const drafts: GrammarSnapshot = { topics: (await Promise.all(grammarLevels.map(level => draftSnapshot(level, updated)))).flatMap(snapshot => snapshot.topics) };
assert.equal(drafts.topics.length, 90, 'all 90 packs, A1 across its two files');
for (const level of grammarLevels) assert.equal(drafts.topics.filter(topic => topic.level === level).length, 15, level);
const practiced = new Set((await readdir('content/curriculum/practice').catch(() => [])).filter(name => name.endsWith('.json')).map(name => name.replace(/\.json$/, '')));
for (const topic of drafts.topics.filter(topic => topic.level !== 'B1')) assert.deepEqual(grammarTopicErrors(topic), practiced.has(topic.topicId) ? [] : ['fewer than 2 common mistakes'], topic.topicId);
// Drafts never publish on their own (export-public-grammar takes reviewed lessons only); this checks the gate.
const draftRoutes = grammarRoutes({ topics: drafts.topics.filter(topic => !practiced.has(topic.topicId)) });
assert.deepEqual(draftRoutes.map(route => route.path), routes.map(route => route.path));
assert.doesNotMatch(renderSitemap(draftRoutes), /\/grammar\/(?:a1|a2|b2|c1|c2)\b/);
for (const topic of drafts.topics.filter(topic => practiced.has(topic.topicId))) assert.ok(grammarRoutes(drafts).some(route => route.path === grammarTopicPath(topic)), `${topic.topicId}: authored practice passes the gate`);
// With mistakes in place (test-only text, never published), all 90 topics and the six level hubs render.
const filled: GrammarSnapshot = { topics: drafts.topics.map(topic => topic.mistakes.length ? topic : { ...topic, mistakes: [1, 2].map(n => ({ wrong: `Fixture wrong ${n} (${topic.topicId}).`, right: `Fixture right ${n}.`, why: `Fixture reason ${n}.` })) }) };
const allRoutes = grammarRoutes(filled);
assert.equal(allRoutes.length, 1 + 6 + 90);
assert.deepEqual(allRoutes.filter(route => /^\/grammar\/[a-c][12]$/.test(route.path)).map(route => route.path), grammarLevels.map(grammarLevelPath));
validatePublicRoutes(allRoutes);

// The fixture site (real public routes plus every fixture grammar page) passes the FRA-275 SEO audit.
const template = await readFile('index.html', 'utf8');
const siteRoutes = [...publicRoutes.filter(route => !route.path.startsWith('/grammar')), ...allRoutes];
const pages = new Map(siteRoutes.map(route => [route.path, renderPublicRoute(route, template, '')]));
const violations = auditPublicSite({
  origin: publicOrigin, routes: siteRoutes, pages,
  sitemap: renderSitemap(siteRoutes), llms: renderLlmsTxt(siteRoutes), robots: await readFile('public/robots.txt', 'utf8'),
});
assert.equal(violations.length, 0, `grammar fixture fails the SEO audit:\n${formatViolations(violations)}`);
assert.match(renderLlmsTxt(siteRoutes), /## French grammar\n\n- \[French grammar by level/);

// Internal links: hub → level → topic → previous/next, and lessons into /app/path.
const documentOf = (path: string) => new JSDOM(pages.get(path) || '').window.document;
const links = (path: string) => new Set([...documentOf(path).querySelectorAll('main a[href]')].map(link => link.getAttribute('href') || ''));
const topicPaths = topics.map(grammarTopicPath);
const hub = links('/grammar');
for (const level of grammarLevels) assert.ok(hub.has(grammarLevelPath(level)), `hub links ${level}`);
for (const route of allRoutes.slice(7)) assert.ok(hub.has(route.path), `hub links ${route.path}`);
for (const path of topicPaths) assert.ok(hub.has(path), `hub links ${path}`);
for (const path of topicPaths) assert.ok(links('/grammar/b1').has(path), `level links ${path}`);
topicPaths.forEach((path, index) => {
  const page = documentOf(path);
  const previous = page.querySelector('a[rel="prev"]')?.getAttribute('href') || null;
  const next = page.querySelector('a[rel="next"]')?.getAttribute('href') || null;
  assert.equal(previous, topicPaths[index - 1] || null, `${path} previous`);
  assert.equal(next, topicPaths[index + 1] || null, `${path} next`);
  const own = links(path);
  for (const crumb of ['/', '/grammar', '/grammar/b1']) assert.ok(own.has(crumb), `${path} links ${crumb}`);
});
const subjunctive = documentOf('/grammar/b1/introduction-to-subjunctive');
const lessonLinks = [...subjunctive.querySelectorAll('.grammar-lessons a')].map(link => link.getAttribute('href'));
assert.equal(lessonLinks.length, 5);
assert.equal(lessonLinks[0], '/app/path?level=B1&topic=B1-09&subtopic=B1-09-1');
assert.equal(subjunctive.querySelector('.public-nav a[aria-current]'), null, 'only the hub marks Grammar as the current page');
assert.equal(documentOf('/grammar').querySelector('.public-nav a[aria-current="page"]')?.textContent, 'Grammar');

// The page itself: one h1, the short answer, a script-free question with exactly one right answer, the mistakes.
assert.equal(subjunctive.querySelector('h1')?.textContent, 'Introduction to Subjunctive: French B1 grammar');
assert.ok(subjunctive.querySelector('#short-answer .grammar-example [lang="fr"]'));
const inputs = [...subjunctive.querySelectorAll('.public-try input[type="radio"]')];
assert.ok(inputs.length >= 3);
assert.equal(inputs.filter(input => input.hasAttribute('data-correct')).length, 1);
assert.equal(subjunctive.querySelector('.public-try-prompt')?.getAttribute('lang'), 'fr');
assert.equal(subjunctive.querySelectorAll('.grammar-mistakes li').length, topics[8].mistakes.length);
assert.equal(subjunctive.querySelectorAll('body script:not([type="application/ld+json"])').length, 0);

// JSON-LD: the LearningResource describes the visible lesson.
const graphOf = (path: string) => {
  const data = parseJson(documentOf(path).querySelector('script[type="application/ld+json"]')?.textContent || '');
  return isObject(data) && Array.isArray(data['@graph']) ? data['@graph'].filter(isObject) : [];
};
const lesson = graphOf('/grammar/b1/introduction-to-subjunctive').find(node => node['@type'] === 'LearningResource');
assert.ok(lesson);
assert.equal(lesson.educationalLevel, 'CEFR B1');
assert.equal(lesson.isAccessibleForFree, true);
assert.equal(lesson.teaches, topics[8].outcome);
assert.equal(lesson.dateModified, updated);
const crumbs = graphOf('/grammar/b1/introduction-to-subjunctive').find(node => node['@type'] === 'BreadcrumbList');
const names = crumbs && Array.isArray(crumbs.itemListElement) ? crumbs.itemListElement.filter(isObject).map(item => item.name) : [];
assert.deepEqual(names, [...subjunctive.querySelectorAll('.public-breadcrumb li')].map(item => item.textContent));

// Export: only original Franco content; dates carry while a version is unchanged; the module is typed.
const pack = { topic_id: 'B1-90', level: 'B1', license_id: 'original', version: 2, explanation: 'E', outcome: 'O', example_items: [
  { french: 'Original.', english: 'Original.' },
  { french: 'Copié.', english: 'Copied.', provenance: { kind: 'tatoeba' } },
] };
const meta = { title: 'Test', position: 1, of: 1, subtopics: [] };
assert.equal(topicFromPack({ ...pack, license_id: 'cc-by' }, meta, updated), null);
assert.deepEqual(topicFromPack(pack, meta, updated)?.examples.map(item => item.french), ['Original.']);
const [kept] = carryDates([{ ...topics[0] }], { topics: [{ ...topics[0], updated: '2026-11-01' }] }, '2026-12-09');
assert.equal(kept.updated, '2026-11-01');
const [bumped] = carryDates([{ ...topics[0], version: topics[0].version + 1 }], { topics: [{ ...topics[0], updated: '2026-11-01' }] }, '2026-12-09');
assert.equal(bumped.updated, '2026-12-09');
const module = snapshotModule({ topics: [] });
assert.match(module, /export const grammarSnapshot: GrammarSnapshot = \{\n {2}"topics": \[\]\n\};/);
assert.equal(snapshotModule(grammarSnapshot), await readFile('src/content/public-grammar.ts', 'utf8'), 'the committed snapshot is the export\'s own output');

console.log(`PASS: grammar pages (FRA-280, FRA-281): ${allRoutes.length} fixture routes (six levels) pass the SEO audit; drafts publish B1 only; hub → level → topic → previous/next links; publish gate drops thin topics; no reviewed topics, no routes (committed: ${grammarRoutes(grammarSnapshot).length}); original-only export`);
