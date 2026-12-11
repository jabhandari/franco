// Run after build against vite preview or Wrangler Pages; curl receives raw HTML.
// Usage: tsx scripts/verify-public-guides.ts http://127.0.0.1:4173 /path/to/baseline/index.html
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { publicRoutes, publicOrigin, renderLlmsTxt, renderPublicRoute, renderSitemap, routeStructuredData } from './public-routes';

const base = process.argv[2] || 'http://127.0.0.1:4173';
function get(path: string) {
  const response = execFileSync('curl', ['--silent', '--show-error', '--location', '--max-time', '30', '--write-out', '\n%{http_code}', base + path], { encoding: 'utf8' });
  const split = response.lastIndexOf('\n');
  return { html: response.slice(0, split), status: Number(response.slice(split + 1)) };
}
for (const route of publicRoutes.filter(route => route.path !== '/')) {
  const response = get(route.path);
  assert.equal(response.status, 200, route.path);
  const document = new JSDOM(response.html).window.document;
  const expected = new JSDOM(renderPublicRoute(route, '', '')).window.document;
  assert.equal(document.body.textContent, expected.body.textContent, 'Full article must be in raw HTML');
  assert.equal(document.querySelectorAll('h1').length, 1);
  assert.equal(document.title, route.title);
  assert.equal(document.querySelector('meta[name="description"]')?.getAttribute('content'), route.description);
  assert.equal(document.querySelector('link[rel="canonical"]')?.getAttribute('href'), publicOrigin + route.path);
  assert.deepEqual(JSON.parse(document.querySelector('script[type="application/ld+json"]')!.textContent!), routeStructuredData(route));
  const bodyOffset = response.html.indexOf('<body');
  assert.ok(bodyOffset < 60000, `${route.path}: article starts at byte ${bodyOffset}; keep inline CSS scoped`);
  assert.equal(document.getElementById('root'), null);
  console.log(`PASS curl 200 + full text/h1/meta/canonical/JSON-LD graph, body at byte ${bodyOffset}: ${route.path}`);
}
const sitemap = get('/sitemap.xml');
assert.equal(sitemap.status, 200);
assert.equal(sitemap.html, renderSitemap(publicRoutes));
const llms = get('/llms.txt');
assert.equal(llms.status, 200);
assert.equal(llms.html, renderLlmsTxt(publicRoutes));
const sitemapDocument = new JSDOM(sitemap.html, { contentType: 'text/xml' }).window.document;
assert.deepEqual([...sitemapDocument.querySelectorAll('loc')].map(loc => loc.textContent), publicRoutes.map(route => publicOrigin + route.path));
const robots = get('/robots.txt');
assert.equal(robots.status, 200);
assert.deepEqual(robots.html.match(/^Disallow:.*$/gm), ['Disallow: /app']);
assert.match(robots.html, /^Allow: \/\$$/m);
const app = get('/app/login');
assert.equal(app.status, 200);
assert.match(app.html, /<div id="root"><\/div>/);
for (const path of ['/guides/no-such-guide', '/no-such-public-page']) assert.equal(get(path).status, 404, path);
const home = get('/');
assert.equal(home.status, 200);
if (process.argv[3]) {
  assert.equal(home.html, readFileSync(process.argv[3], 'utf8'), 'Homepage must remain byte-identical');
  console.log('PASS homepage byte-identical to baseline build');
}
console.log('PASS sitemap, robots, SPA /app/login 200, unknown public URLs 404');
