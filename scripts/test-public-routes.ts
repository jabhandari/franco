import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { publicRoutes, renderLlmsTxt, renderPublicRoute, renderSitemap, routeFile, routeStructuredData, validatePublicRoutes } from './public-routes';
const fixture = { ...publicRoutes[0], path: '/guides/test-guide', title: 'Test guide & French', description: 'A unique guide description.' };
const routes = [...publicRoutes, fixture];
validatePublicRoutes(routes);
const html = renderPublicRoute(fixture, '', '');
assert.match(html, /<h1/);
assert.match(html, /<title>Test guide &amp; French<\/title>/);
assert.match(html, /name="description" content="A unique guide description\."/);
assert.match(html, /rel="canonical" href="https:\/\/franco-dsh.pages.dev\/guides\/test-guide"/);
const data = JSON.parse(html.match(/application\/ld\+json">(.*?)<\/script>/s)![1])['@graph'][0];
assert.equal(data['@type'], 'WebPage');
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
const React = (await import('react')).default;
const { renderToStaticMarkup } = await import('react-dom/server');
const { GuidePage } = await import('../src/components/ui/GuidePage');
const { guideGraph } = await import('./structured-data');
const { JSDOM } = await import('jsdom');
const comparisons = ['/guides/tef-vs-tcf-vs-delf-vs-dalf', '/guides/tef-vs-tcf-canada', '/guides/clb-7-nclc-7'];
const skillGuides = ['/guides/delf-b2-writing', '/guides/tef-canada-speaking', '/guides/tcf-canada-listening'];
assert.deepEqual(publicGuides.map(guide => guide.path), [...comparisons, ...skillGuides]);
// Official bodies (FEI, CCI, IRCC, Québec, Légifrance) and, for one fee example, the exam centre's own page.
const officialHosts = [
  'www.france-education-international.fr', 'france-education-international.fr', 'www.lefrancaisdesaffaires.fr', 'www.canada.ca', 'ircc.canada.ca',
  'www.quebec.ca', 'cdn-contenu.quebec.ca', 'www.legifrance.gouv.fr', 'www.uca.fr',
];
for (const guide of publicGuides) {
  const route = publicRoutes.find(candidate => candidate.path === guide.path);
  assert.ok(route);
  const document = new JSDOM(renderPublicRoute(route, '', '')).window.document;
  assert.equal(document.querySelectorAll('h1').length, 1);
  assert.equal(document.querySelector('h1')?.textContent, guide.heading);
  assert.equal(document.title, guide.title);
  assert.equal(document.querySelector('meta[name="description"]')?.getAttribute('content'), guide.description);
  assert.equal(document.querySelector('link[rel="canonical"]')?.getAttribute('href'), 'https://franco-dsh.pages.dev' + guide.path);
  const structured = JSON.parse(document.querySelector('script[type="application/ld+json"]')!.textContent!);
  const types = structured['@graph'].map(node => node['@type']);
  assert.deepEqual(types, ['WebPage', 'Article', 'FAQPage', 'BreadcrumbList']);
  const [page, article, faqPage, breadcrumb] = structured['@graph'];
  assert.equal(page.url, 'https://franco-dsh.pages.dev' + guide.path);
  assert.equal(page.isPartOf['@id'], 'https://franco-dsh.pages.dev/#website');
  assert.equal(article.headline, guide.heading);
  assert.equal(article.abstract, guide.answer.text);
  assert.equal(article.dateModified, guide.reviewed);
  assert.equal(article.author['@id'], 'https://franco-dsh.pages.dev/#organization');
  // Every cited URL is a real visible link on the page, and every visible source link is cited.
  const citedUrls = article.citation.map(source => source.url).sort();
  const visibleSourceUrls = [...new Set([...document.querySelectorAll('.guide-sources a')].map(link => link.getAttribute('href')))].sort();
  assert.deepEqual(citedUrls, visibleSourceUrls);
  // FAQ structured data must match the visible FAQ exactly (Google/Bing require on-page parity).
  assert.deepEqual(faqPage.mainEntity.map(question => question.name), guide.faq.map(item => item.question));
  for (const [index, question] of faqPage.mainEntity.entries()) {
    assert.equal(question.acceptedAnswer.text, guide.faq[index].answer.text);
    assert.equal(document.querySelectorAll('#faq h3')[index].textContent, question.name);
  }
  // The visible breadcrumb and BreadcrumbList agree.
  const crumbs = [...document.querySelectorAll('.public-breadcrumb li')].map(item => item.textContent);
  assert.deepEqual(crumbs, breadcrumb.itemListElement.map(item => item.name));
  assert.deepEqual(breadcrumb.itemListElement.map(item => item.item), ['https://franco-dsh.pages.dev/', 'https://franco-dsh.pages.dev/guides', 'https://franco-dsh.pages.dev' + guide.path]);
  // Share/answer-engine metadata.
  const meta = (attribute, value) => document.querySelector(`meta[${attribute}="${value}"]`)?.getAttribute('content');
  assert.equal(meta('property', 'og:type'), 'article');
  assert.equal(meta('property', 'og:title'), guide.title);
  assert.equal(meta('property', 'og:url'), 'https://franco-dsh.pages.dev' + guide.path);
  assert.equal(meta('property', 'article:modified_time'), guide.reviewed);
  assert.equal(meta('name', 'twitter:card'), 'summary_large_image');
  assert.match(meta('name', 'robots'), /max-snippet:-1/);
  const words = guide.answer.text.split(/\s+/).length;
  assert.ok(words >= 40 && words <= 60, `${guide.path}: ${words} quick-answer words`);
  const text = document.body.textContent || '';
  assert.ok(text.includes(guide.answer.text));
  assert.equal(document.querySelector('time')?.getAttribute('datetime'), guide.reviewed);
  // Template v2 (FRA-279): question h1, answer first, key facts, and a review line built only from real data.
  assert.ok(guide.heading.endsWith('?'), `${guide.path}: h1 is phrased as a question`);
  assert.equal(document.querySelector('article p')?.textContent?.startsWith(guide.answer.text), true, `${guide.path}: the first paragraph is the short answer`);
  const byline = document.querySelector('.guide-byline')?.textContent || '';
  assert.match(byline, /^By the Franco editorial teamChecked against (?:IRCC|France Éducation international|CCI Paris Île-de-France|the Québec government|Légifrance)(?:(?:, | and ).+)? on \d{1,2} [A-Z][a-z]+ \d{4}$/, byline);
  assert.doesNotMatch(byline, /Reviewed by/, 'no reviewer data, so no "Reviewed by"');
  assert.equal(structured['@graph'][0].lastReviewed, guide.reviewed);
  assert.equal(structured['@graph'][0].reviewedBy, undefined);
  assert.ok(guide.facts.length >= 3 && guide.facts.length <= 4, `${guide.path}: 3–4 key facts`);
  assert.deepEqual([...document.querySelectorAll('.public-key-facts dt')].map(item => item.textContent), guide.facts.map(fact => fact.label));
  const sourcedText = [guide.answer.text, ...guide.sections.flatMap(section => [...section.paragraphs, ...(section.list || [])].map(paragraph => paragraph.text).concat((section.table?.rows || []).flat()))].join(' ');
  for (const fact of guide.facts) for (const number of fact.value.match(/\d+(?:–\d+)?/g) || []) assert.ok(sourcedText.includes(number), `${guide.path}: key fact "${fact.value}" must restate sourced text`);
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
  for (const link of document.querySelectorAll('.guide-sources a')) {
    assert.ok(officialHosts.includes(new URL(link.getAttribute('href') || '').host), link.getAttribute('href') || '');
  }
  // Per-skill guides carry exactly one original sample task, its French tagged with the dialect; comparisons carry none.
  const samples = guide.sections.filter(section => section.sample);
  assert.equal(samples.length, skillGuides.includes(guide.path) ? 1 : 0, `${guide.path}: sample tasks`);
  const sample = samples[0]?.sample;
  if (sample) {
    assert.equal(document.querySelectorAll(`blockquote[lang="${sample.lang}"]`).length, 2);
    for (const line of [...sample.prompt, ...sample.answer]) assert.ok(text.includes(line));
    assert.match(text, /original, written by Franco/);
  }
  // Conversion point: the free practice entry in /app.
  assert.equal(document.querySelector('.guide-practice a')?.getAttribute('href'), '/app/practice');
  for (const link of document.querySelectorAll('a[href^="#"]')) {
    assert.ok(document.getElementById((link.getAttribute('href') || '#').slice(1)));
  }
  const related = [...document.querySelectorAll('.guide-related a')].map(link => link.getAttribute('href'));
  assert.deepEqual(related, publicGuides.filter(other => other.path !== guide.path).map(other => other.path));
  assert.equal(document.querySelectorAll('script:not([type="application/ld+json"])').length, 0);
}
const guideAt = (path: string) => { const guide = publicGuides.find(candidate => candidate.path === path); assert.ok(guide, path); return guide; };
const [delf, tef, tcf] = skillGuides.map(guideAt);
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
const nclc = guideAt('/guides/clb-7-nclc-7');
assert.deepEqual(nclc.sections.find(section => section.id === 'express-entry')?.table?.rows, [
  ['Listening', '249–279', '458–502'], ['Reading', '207–232', '453–498'],
  ['Writing', '310–348', '10–11'], ['Speaking', '310–348', '10–11'],
]);
assert.deepEqual(nclc.sections.find(section => section.id === 'new-tef')?.table?.rows, [
  ['Listening', '434–461'], ['Reading', '434–461'], ['Writing', '428–471'], ['Speaking', '456–493'],
]);
assert.match(nclc.sections.find(section => section.id === 'new-tef')!.table!.caption, /after 10 December 2023.*PGWP/);
// A named reviewer is the only way "Reviewed by" and reviewedBy appear.
const reviewed = { ...publicGuides[0], reviewer: { name: 'Test Reviewer', credential: 'certified examiner' } };
const reviewedHtml = renderToStaticMarkup(React.createElement(GuidePage, { guide: reviewed, related: [] }));
assert.match(reviewedHtml, /Reviewed by <strong>Test Reviewer<\/strong>, certified examiner/);
assert.deepEqual(guideGraph('https://franco-dsh.pages.dev', reviewed, reviewed.title)[0].reviewedBy, { '@type': 'Person', name: 'Test Reviewer', description: 'certified examiner' });
console.log('PASS: six complete source-linked guides, 40–60-word answers, structured data parity, dialect-tagged samples, practice links and exact score tables');

// Crawl graph: hub page, sitemap freshness, llms.txt, homepage link, lean HTML.
const hub = publicRoutes.find(route => route.path === '/guides');
assert.ok(hub, '/guides hub must be registered');
const hubDocument = new JSDOM(renderPublicRoute(hub, '', '')).window.document;
assert.deepEqual([...hubDocument.querySelectorAll('.guide-index h2 a')].map(link => link.getAttribute('href')), publicGuides.map(guide => guide.path));
const hubGraph = routeStructuredData(hub)['@graph'];
assert.equal(hubGraph[0]['@type'], 'CollectionPage');
assert.deepEqual(hubGraph[0].mainEntity.itemListElement.map(item => item.url), publicGuides.map(guide => 'https://franco-dsh.pages.dev' + guide.path));
const sitemap = renderSitemap(publicRoutes);
for (const guide of publicGuides) assert.match(sitemap, new RegExp(`<loc>https://franco-dsh.pages.dev${guide.path}</loc><lastmod>${guide.reviewed}</lastmod>`));
assert.match(sitemap, /<loc>https:\/\/franco-dsh.pages.dev\/<\/loc><lastmod>\d{4}-\d{2}-\d{2}<\/lastmod><\/url>/, 'every route, the homepage included, has a lastmod');
const llms = renderLlmsTxt(publicRoutes);
assert.match(llms, /^# franco\n\n> /);
for (const route of publicRoutes) assert.ok(llms.includes(`](https://franco-dsh.pages.dev${route.path}): ${route.description}`), `llms.txt lists ${route.path}`);
assert.match(await readFile('src/components/ui/LandingPage.tsx', 'utf8'), /href="\/guides"/, 'homepage must link the guide hub so guides are not orphans');
const { guideCss } = await import('./landing-css');
const fullCss = await readFile('src/styles.css', 'utf8');
const scopedCss = guideCss(fullCss);
assert.ok(scopedCss.length < fullCss.length / 4, `guide CSS subset should be small: ${scopedCss.length} of ${fullCss.length}`);
for (const selector of ['.guide-page', '.public-short-answer', '.public-key-facts', '.public-header', '.public-breadcrumb', '.guide-index', '.guide-table-scroll', '--color-ink']) assert.ok(scopedCss.includes(selector), `guide CSS keeps ${selector}`);
assert.ok(!scopedCss.includes('.landing-hero'), 'guide CSS excludes homepage rules');
console.log('PASS: Article/FAQPage/BreadcrumbList parity with visible text, OG/robots meta, /guides hub, sitemap lastmod, llms.txt, homepage link, scoped CSS');
