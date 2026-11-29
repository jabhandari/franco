import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { publicRoutes, renderPublicRoute, renderSitemap, routeFile, validatePublicRoutes } from './public-routes';
const fixture = { ...publicRoutes[0], path: '/guides/test-guide', title: 'Test guide & French', description: 'A unique guide description.' };
const routes = [...publicRoutes, fixture];
validatePublicRoutes(routes);
const html = renderPublicRoute(fixture, '', '');
assert.match(html, /<h1/);
assert.match(html, /<title>Test guide &amp; French<\/title>/);
assert.match(html, /name="description" content="A unique guide description\."/);
assert.match(html, /rel="canonical" href="https:\/\/franco-dsh.pages.dev\/guides\/test-guide"/);
const data = JSON.parse(html.match(/application\/ld\+json">(.*?)<\/script>/s)![1]);
assert.equal(data.url, 'https://franco-dsh.pages.dev/guides/test-guide');
assert.equal(data.name, fixture.title);
assert.equal(data.description, fixture.description);
assert.match(renderSitemap(routes), /<loc>https:\/\/franco-dsh.pages.dev\/guides\/test-guide<\/loc>/);
assert.equal(routeFile(fixture.path), 'guides/test-guide.html');
for (const path of ['/app', '/app/login', '/../secret', '/guides/test?x=1']) {
  assert.throws(() => validatePublicRoutes([{ ...fixture, path }]));
}
assert.throws(() => validatePublicRoutes([...routes, fixture]), /unique/);
assert.throws(() => validatePublicRoutes([publicRoutes[0], { ...fixture, title: publicRoutes[0].title }]), /unique/);
const malicious = renderPublicRoute({ ...fixture, title: '</script><script>alert(1)</script>' }, '', '');
assert.doesNotMatch(malicious, /<script>alert/);
assert.match(await readFile('public/404.html', 'utf8'), /noindex/);
assert.match(await readFile('vite.config.ts', 'utf8'), /appType: 'mpa'/);
console.log('PASS: future public route HTML, metadata, JSON-LD, sitemap, escaping, private paths and duplicate rejection');
