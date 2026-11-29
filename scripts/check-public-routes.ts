import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { publicRoutes, renderSitemap, routeFile } from './public-routes';
const sitemap = await readFile('dist/sitemap.xml', 'utf8');
assert.equal(sitemap, renderSitemap(publicRoutes));
for (const route of publicRoutes) {
  const html = await readFile(`dist/${routeFile(route.path)}`, 'utf8');
  assert.match(html, /<h1\b/);
  assert.doesNotMatch(html, /<div id="root">/);
  const blocks = [...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.ok(blocks.length, `${route.path}: missing JSON-LD`);
  for (const block of blocks) assert.equal(JSON.parse(block[1])['@context'], 'https://schema.org');
}
assert.match(await readFile('dist/404.html', 'utf8'), /noindex/);
console.log(`PASS: ${publicRoutes.length} prerendered public routes, generated sitemap, JSON-LD and 404 artifact`);
