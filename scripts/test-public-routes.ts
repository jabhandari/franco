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

// Guide acceptance: full editorial content, sources and samples must survive static rendering.
const { publicGuides } = await import('../src/content/public-guides');
const { JSDOM } = await import('jsdom');
assert.deepEqual(publicGuides.map(guide => guide.path), [
  '/guides/delf-b2-writing', '/guides/tef-canada-speaking', '/guides/tcf-canada-listening',
]);
const officialHosts = ['www.france-education-international.fr', 'www.lefrancaisdesaffaires.fr', 'www.canada.ca', 'www.quebec.ca', 'cdn-contenu.quebec.ca'];
for (const guide of publicGuides) {
  const route = publicRoutes.find(candidate => candidate.path === guide.path);
  assert.ok(route);
  const document = new JSDOM(renderPublicRoute(route, '', '')).window.document;
  assert.equal(document.querySelectorAll('h1').length, 1);
  assert.equal(document.querySelector('h1')?.textContent, guide.heading);
  assert.equal(document.title, guide.title);
  assert.equal(document.querySelector('meta[name="description"]')?.getAttribute('content'), guide.description);
  assert.equal(document.querySelector('link[rel="canonical"]')?.getAttribute('href'), 'https://franco-dsh.pages.dev' + guide.path);
  const structured = JSON.parse(document.querySelector('script[type="application/ld+json"]')?.textContent || '{}');
  assert.equal(structured['@type'], 'WebPage');
  assert.equal(structured.url, 'https://franco-dsh.pages.dev' + guide.path);
  const words = guide.answer.text.split(/\s+/).length;
  assert.ok(words >= 40 && words <= 60, `${guide.path}: ${words} quick-answer words`);
  const text = document.body.textContent || '';
  assert.ok(text.includes(guide.answer.text));
  assert.equal(document.querySelector('time')?.getAttribute('datetime'), guide.reviewed);
  assert.match(document.querySelector('.guide-byline')?.textContent || '', /^By .+ Last reviewed/);
  assert.ok(document.querySelector('#faq h3'));
  assert.ok(document.querySelectorAll('table').length > 0);
  for (const section of guide.sections) {
    assert.ok(section.question.endsWith('?'), `${section.id}: question-shaped H2`);
    assert.ok(document.getElementById(section.id));
    for (const paragraph of [...section.paragraphs, ...(section.list || [])]) {
      assert.ok(text.includes(paragraph.text));
      assert.ok(paragraph.sources.length > 0, `${guide.path}: unsourced claim: ${paragraph.text}`);
    }
    for (const row of section.table?.rows || []) for (const cell of row) assert.ok(text.includes(cell));
  }
  for (const item of guide.faq) assert.ok(text.includes(item.answer.text) && item.answer.sources.length > 0);
  // Every citation is an official FEI, CCI, IRCC or Québec URL.
  for (const link of document.querySelectorAll('.guide-sources a')) {
    assert.ok(officialHosts.includes(new URL(link.getAttribute('href') || '').host), link.getAttribute('href') || '');
  }
  // Exactly one original sample task with its dialect tag on the French text.
  const samples = guide.sections.filter(section => section.sample);
  assert.equal(samples.length, 1);
  const sample = samples[0].sample;
  assert.ok(sample);
  const tagged = document.querySelectorAll(`blockquote[lang="${sample.lang}"]`);
  assert.equal(tagged.length, 2);
  for (const line of [...sample.prompt, ...sample.answer]) assert.ok(text.includes(line));
  assert.match(text, /original, written by Franco/);
  // Conversion point: the free practice entry in /app.
  assert.equal(document.querySelector('.guide-practice a')?.getAttribute('href'), '/app/practice');
  for (const link of document.querySelectorAll('a[href^="#"]')) {
    assert.ok(document.getElementById((link.getAttribute('href') || '#').slice(1)));
  }
  const related = [...document.querySelectorAll('.guide-related a')].map(link => link.getAttribute('href'));
  assert.deepEqual(related, publicGuides.filter(other => other.path !== guide.path).map(other => other.path));
  assert.equal(document.querySelectorAll('script:not([type="application/ld+json"])').length, 0);
}
const [delf, tef, tcf] = publicGuides;
// DELF B2: the sample answer meets the 250-word minimum it teaches (title and lone punctuation excluded).
const delfSample = delf.sections.find(section => section.id === 'sample')?.sample;
assert.equal(delfSample?.answer.slice(1).join(' ').split(/\s+/).filter(token => /[\p{L}\p{N}]/u.test(token)).length, 271);
assert.match(delf.answer.text, /250 words.*out of 25.*50\/100.*5\/25/);
// TEF Canada: Section A/B timings and both NCLC columns stay exact and labelled.
assert.deepEqual(tef.sections.find(section => section.id === 'sections')?.table?.rows.map(row => row[1]), ['5 minutes', '10 minutes']);
assert.deepEqual(tef.sections.find(section => section.id === 'nclc')?.table?.rows.find(row => row[0] === 'NCLC 7'), ['NCLC 7', '456–493', '310–348']);
assert.match(tef.sections.find(section => section.id === 'nclc')?.table?.headers[2] || '', /Équivalence ancien score.*Express Entry/);
// TCF Canada: listening format, CEFR bands and NCLC table stay exact.
assert.deepEqual(tcf.sections.find(section => section.id === 'cefr')?.table?.rows.map(row => row[1].split(' ')[0]), ['0–99', '100–199', '200–299', '300–399', '400–499', '500–599', '600–699']);
assert.deepEqual(tcf.sections.find(section => section.id === 'nclc')?.table?.rows.map(row => row[1]), ['549–699', '523–548', '503–522', '458–502', '398–457', '369–397', '331–368']);
assert.match(tcf.answer.text, /39 multiple-choice questions in 35 minutes/);
console.log('PASS: three complete source-linked Tier 2 guides, 40–60-word answers, dialect-tagged original samples, practice links and exact score tables');
