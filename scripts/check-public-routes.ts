import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { publicOrigin, publicRoutes, renderLlmsTxt, renderSitemap, routeFile } from './public-routes';
import { auditPublicSite, formatViolations } from './seo-audit';
const sitemap = await readFile('dist/sitemap.xml', 'utf8');
assert.equal(sitemap, renderSitemap(publicRoutes));
assert.equal(await readFile('dist/llms.txt', 'utf8'), renderLlmsTxt(publicRoutes));
for (const route of publicRoutes) {
  const html = await readFile(`dist/${routeFile(route.path)}`, 'utf8');
  assert.match(html, /<h1\b/);
  assert.doesNotMatch(html, /<div id="root">/);
  const blocks = [...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.ok(blocks.length, `${route.path}: missing JSON-LD`);
  for (const block of blocks) assert.equal(JSON.parse(block[1])['@context'], 'https://schema.org');
}
assert.match(await readFile('dist/404.html', 'utf8'), /noindex/);
// FRA-275: the built pages a crawler receives pass the same SEO audit as `npm test`.
const pages = new Map<string, string>();
for (const route of publicRoutes) pages.set(route.path, await readFile(`dist/${routeFile(route.path)}`, 'utf8'));
const violations = auditPublicSite({ origin: publicOrigin, routes: publicRoutes, pages, sitemap, llms: await readFile('dist/llms.txt', 'utf8'), robots: await readFile('dist/robots.txt', 'utf8') });
assert.equal(violations.length, 0, `dist/ fails the SEO audit:\n${formatViolations(violations)}`);
console.log(`PASS: ${publicRoutes.length} prerendered public routes, generated sitemap, llms.txt, JSON-LD, 404 artifact and the SEO audit`);
