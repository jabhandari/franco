import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { publicOrigin, publicRoutes, renderLlmsTxt, renderPublicRoute, renderSitemap } from './public-routes';
import type { PublicRoute } from './public-routes';
import { auditPublicSite, descriptionLimit, formatViolations, isObject, isPastDate, parseJson, robotsAllows, titleLimit } from './seo-audit';
import type { PublicSite, SeoRule } from './seo-audit';

// FRA-275: every public route passes the SEO audit, and breaking any one rule on any route fails it.
const template = await readFile('index.html', 'utf8');
const site: PublicSite = {
  origin: publicOrigin,
  routes: publicRoutes,
  pages: new Map(publicRoutes.map(route => [route.path, renderPublicRoute(route, template, '')])),
  sitemap: renderSitemap(publicRoutes),
  llms: renderLlmsTxt(publicRoutes),
  robots: await readFile('public/robots.txt', 'utf8'),
};
const clean = auditPublicSite(site);
assert.equal(clean.length, 0, `public routes fail the SEO audit:\n${formatViolations(clean)}`);
for (const route of publicRoutes) {
  assert.ok(route.title.length <= titleLimit, route.path);
  assert.ok(route.description.length <= descriptionLimit, route.path);
}
console.log(`PASS: ${publicRoutes.length} public routes meet the SEO audit (title, description, canonical, OG, Twitter, JSON-LD, h1, sitemap lastmod, llms.txt, static text, placeholders, robots.txt)`);

// Rule mechanics.
assert.ok(isPastDate('2026-02-28', '2026-12-09'));
for (const value of ['2026-02-30', '2026-13-01', 'YYYY-MM-DD', '2026-12-10', '']) assert.ok(!isPastDate(value, '2026-12-09'), value);
const robots = 'User-agent: *\nDisallow: /app\nAllow: /$\n\nUser-agent: OtherBot\nDisallow: /\n';
for (const path of ['/', '/guides', '/guides/clb-7-nclc-7']) assert.ok(robotsAllows(robots, path), path);
for (const path of ['/app', '/app/practice', '/apple']) assert.ok(!robotsAllows(robots, path), path);
assert.ok(robotsAllows('User-agent: *\nDisallow: /\nAllow: /$\n', '/'), 'Allow wins a tie in length');
assert.ok(!robotsAllows('User-agent: *\nDisallow: /\nAllow: /$\n', '/guides'));
assert.ok(!robotsAllows('User-agent: *\nDisallow: /*.html$\n', '/guides.html'));

// Mutation matrix: each mutation breaks one rule on one route; the audit must report that rule there.
type Mutation = { rule: SeoRule; name: string; detail?: RegExp; apply: (site: PublicSite, route: PublicRoute, other: PublicRoute) => PublicSite };
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] || char));
const withPage = (input: PublicSite, path: string, edit: (html: string) => string): PublicSite => {
  const pages = new Map(input.pages);
  const html = pages.get(path) || '';
  const next = edit(html);
  assert.notEqual(next, html, `mutation changed nothing on ${path}`);
  pages.set(path, next);
  return { ...input, pages };
};
const withRoute = (input: PublicSite, path: string, change: Partial<PublicRoute>): PublicSite => ({
  ...input,
  routes: input.routes.map(route => route.path === path ? { ...route, ...change } : route),
});
// Change a route's title or description everywhere it is published: registry, HTML, llms.txt.
const rename = (input: PublicSite, route: PublicRoute, key: 'title' | 'description', value: string) => {
  const swap = (text: string) => text.replaceAll(escapeHtml(route[key]), escapeHtml(value)).replaceAll(route[key], value);
  const llmsLine = (title: string, description: string) => `- [${title}](${input.origin}${route.path}): ${description}`;
  const renamed = withPage(withRoute(input, route.path, key === 'title' ? { title: value } : { description: value }), route.path, swap);
  const [title, description] = key === 'title' ? [value, route.description] : [route.title, value];
  return { ...renamed, llms: renamed.llms.replace(llmsLine(route.title, route.description), llmsLine(title, description)) };
};
const sitemapLine = (input: PublicSite, route: PublicRoute) => new RegExp(`\\s*<url><loc>${(input.origin + route.path).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</loc>.*?</url>`);
const bodyInner = /(<body[^>]*>)[\s\S]*(<\/body>)/;
const mutations: Mutation[] = [
  { rule: 'title', name: 'title over the limit', detail: /limit 60/, apply: (input, route) => rename(input, route, 'title', `${route.title} ${'a'.repeat(titleLimit)}`) },
  { rule: 'title', name: 'duplicate title', detail: /duplicates/, apply: (input, route, other) => rename(input, route, 'title', other.title) },
  { rule: 'title', name: 'title differs from registry', detail: /differs/, apply: (input, route) => withPage(input, route.path, html => html.replace(/<title>[^<]*<\/title>/, '<title>Another page</title>')) },
  { rule: 'description', name: 'description over the limit', detail: /limit 160/, apply: (input, route) => rename(input, route, 'description', `${route.description} ${'a'.repeat(descriptionLimit)}`) },
  { rule: 'description', name: 'duplicate description', detail: /duplicates/, apply: (input, route, other) => rename(input, route, 'description', other.description) },
  { rule: 'canonical', name: 'no canonical', apply: (input, route) => withPage(input, route.path, html => html.replace(/<link rel="canonical"[^>]*>/, '')) },
  { rule: 'canonical', name: 'wrong canonical', apply: (input, route) => withPage(input, route.path, html => html.replace(/(<link rel="canonical" href=")[^"]*/, `$1${input.origin}/elsewhere`)) },
  { rule: 'open-graph', name: 'no og:title', apply: (input, route) => withPage(input, route.path, html => html.replace(/<meta property="og:title"[^>]*>/, '')) },
  { rule: 'open-graph', name: 'wrong og:url', apply: (input, route) => withPage(input, route.path, html => html.replace(/(<meta property="og:url" content=")[^"]*/, `$1${input.origin}/elsewhere`)) },
  { rule: 'open-graph', name: 'no og:image', apply: (input, route) => withPage(input, route.path, html => html.replace(/<meta property="og:image"[^>]*>/, '')) },
  { rule: 'twitter', name: 'no twitter:card', apply: (input, route) => withPage(input, route.path, html => html.replace(/<meta name="twitter:card"[^>]*>/, '')) },
  { rule: 'twitter', name: 'no twitter:title', apply: (input, route) => withPage(input, route.path, html => html.replace(/<meta name="twitter:title"[^>]*>/, '')) },
  { rule: 'robots-meta', name: 'noindex', apply: (input, route) => withPage(input, route.path, html => html.replace('</head>', '<meta name="robots" content="noindex"></head>')) },
  { rule: 'json-ld', name: 'JSON-LD does not parse', detail: /parse/, apply: (input, route) => withPage(input, route.path, html => html.replace(/(<script type="application\/ld\+json">)[\s\S]*?(<\/script>)/, '$1{"@context":$2')) },
  { rule: 'json-ld', name: 'JSON-LD node missing', detail: /graph types/, apply: (input, route) => withPage(input, route.path, html => html.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/, (_match, open, json, close) => {
    const data = parseJson(json);
    if (!isObject(data) || !Array.isArray(data['@graph'])) throw new Error(`${route.path}: JSON-LD has no @graph`);
    return open + JSON.stringify({ ...data, '@graph': data['@graph'].slice(0, -1) }) + close;
  })) },
  { rule: 'json-ld', name: 'dangling @id reference', detail: /not defined/, apply: (input, route) => withPage(input, route.path, html => html.replace(/\{\s*"@id"\s*:\s*"[^"]*"\s*\}/, `{"@id":"${input.origin}/#missing"}`)) },
  { rule: 'json-ld', name: 'second JSON-LD block', detail: /one JSON-LD/, apply: (input, route) => withPage(input, route.path, html => html.replace('</head>', '<script type="application/ld+json">{}</script></head>')) },
  { rule: 'h1', name: 'no h1', apply: (input, route) => withPage(input, route.path, html => html.replace(/<h1\b/, '<h2').replace('</h1>', '</h2>')) },
  { rule: 'h1', name: 'second h1', apply: (input, route) => withPage(input, route.path, html => html.replace(/<body[^>]*>/, match => `${match}<h1>Second heading</h1>`)) },
  { rule: 'static-content', name: 'client-rendered shell', apply: (input, route) => withPage(input, route.path, html => html.replace(bodyInner, '$1<div id="root"></div><script type="module" src="/assets/app.js"></script>$2')) },
  { rule: 'static-content', name: 'paragraph only rendered on the client', detail: /missing/, apply: (input, route) => withPage(input, route.path, html => html.replace(/<p\b[^>]*>(?:(?!<\/p>)[\s\S])*[a-z]{4}(?:(?!<\/p>)[\s\S])*<\/p>(?![\s\S]*<p\b)/, '')) },
  { rule: 'placeholder', name: 'reviewer placeholder', detail: /REVIEWER NAME/, apply: (input, route) => withPage(input, route.path, html => html.replace('</body>', '<p>Reviewed by [REVIEWER NAME]</p></body>')) },
  { rule: 'placeholder', name: 'templating placeholder in metadata', apply: (input, route) => withPage(input, route.path, html => html.replace(/(<meta property="og:description" content=")/, '$1{{description}} ')) },
  { rule: 'dates', name: 'impossible registry date', apply: (input, route) => withRoute(input, route.path, { modified: '2026-02-30' }) },
  { rule: 'dates', name: 'future registry date', apply: (input, route) => withRoute(input, route.path, { modified: '2999-01-01' }) },
  { rule: 'sitemap', name: 'no sitemap entry', apply: (input, route) => ({ ...input, sitemap: input.sitemap.replace(sitemapLine(input, route), '') }) },
  { rule: 'sitemap', name: 'no lastmod', apply: (input, route) => ({ ...input, sitemap: input.sitemap.replace(sitemapLine(input, route), line => line.replace(/<lastmod>[^<]*<\/lastmod>/, '')) }) },
  { rule: 'sitemap', name: 'placeholder lastmod', apply: (input, route) => ({ ...input, sitemap: input.sitemap.replace(sitemapLine(input, route), line => line.replace(/<lastmod>[^<]*<\/lastmod>/, '<lastmod>YYYY-MM-DD</lastmod>')) }) },
  { rule: 'llms', name: 'no llms.txt entry', apply: (input, route) => ({ ...input, llms: input.llms.split('\n').filter(line => !line.startsWith(`- [${route.title}](`)).join('\n') }) },
  { rule: 'robots-txt', name: 'robots.txt blocks the page', apply: (input, route) => ({ ...input, robots: `User-agent: *\nDisallow: ${route.path === '/' ? '/' : route.path}\n\nSitemap: ${input.origin}/sitemap.xml\n` }) },
];
let checked = 0;
for (const route of publicRoutes) {
  const other = publicRoutes.find(candidate => candidate.path !== route.path) || route;
  for (const mutation of mutations) {
    const mutated = mutation.apply(site, route, other);
    const violations = auditPublicSite(mutated);
    const caught = violations.some(item => item.rule === mutation.rule && (item.path === route.path || item.path === other.path) && (!mutation.detail || mutation.detail.test(item.detail)));
    assert.ok(caught, `${route.path}: "${mutation.name}" should fail [${mutation.rule}]; audit reported:\n${formatViolations(violations) || '  nothing'}`);
    checked += 1;
  }
}
console.log(`PASS: ${checked} single-rule mutations (${mutations.length} rules × ${publicRoutes.length} routes) each fail the SEO audit`);

// Site-level rules.
const siteMutations: { rule: SeoRule; name: string; site: PublicSite }[] = [
  { rule: 'robots-txt', name: '/app not disallowed', site: { ...site, robots: site.robots.replace(/^Disallow: \/app$/m, '') } },
  { rule: 'robots-txt', name: 'no Sitemap line', site: { ...site, robots: site.robots.replace(/^Sitemap:.*$/m, '') } },
  { rule: 'sitemap', name: 'sitemap lists /app', site: { ...site, sitemap: site.sitemap.replace('</urlset>', `  <url><loc>${publicOrigin}/app</loc><lastmod>2026-12-01</lastmod></url>\n</urlset>`) } },
  { rule: 'placeholder', name: 'llms.txt placeholder', site: { ...site, llms: `${site.llms}\nReviewed by [REVIEWER NAME].\n` } },
];
for (const mutation of siteMutations) {
  assert.notDeepEqual(mutation.site, site, mutation.name);
  assert.ok(auditPublicSite(mutation.site).some(item => item.rule === mutation.rule), `"${mutation.name}" should fail [${mutation.rule}]`);
}
console.log(`PASS: ${siteMutations.length} site-level mutations (robots.txt /app and Sitemap, sitemap scope, llms.txt placeholders) fail the SEO audit`);
