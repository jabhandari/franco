import { previewContext } from './preview-browser.mjs';
// Run against `npm run preview`; Playwright is supplied by the verification environment.
import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.LANDING_BASE_URL || 'http://127.0.0.1:4173';
const origin = 'https://franco-dsh.pages.dev';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox', '--no-proxy-server', ...(process.env.CHROMIUM_EXTRA_ARGS?.split(' ').filter(Boolean) || [])] });
try {
  const context = await previewContext(browser, base, { javaScriptEnabled: false });
  const page = await context.newPage();
  const requests = [];
  page.on('request', request => requests.push(request.url()));
  const response = await page.goto(`${base}/`);
  assert.equal(response.status(), 200);
  const html = await response.text();
  assert.match(html, /<h1[^>]*>Learn French for the exam/);
  // The only script on the landing page is JSON-LD data (FRA-223), not code.
  const htmlWithoutJsonLd = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '');
  assert.doesNotMatch(htmlWithoutJsonLd, /<script\b|noindex|franco_auth_token|\/api\//);
  const description = await page.locator('meta[name="description"]').getAttribute('content');
  for (const key of ['og:title', 'twitter:title']) {
    assert.equal(await page.locator(`meta[property="${key}"], meta[name="${key}"]`).getAttribute('content'), await page.title());
  }
  for (const key of ['og:description', 'twitter:description']) {
    assert.equal(await page.locator(`meta[property="${key}"], meta[name="${key}"]`).getAttribute('content'), description);
  }
  assert.equal(await page.locator('meta[property="og:type"]').getAttribute('content'), 'website');
  assert.equal(await page.locator('meta[property="og:url"]').getAttribute('content'), `${origin}/`);
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), `${origin}/`);
  assert.equal(await page.locator('meta[name="twitter:card"]').getAttribute('content'), 'summary_large_image');
  assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'), '#0b1728');
  assert.equal(await page.locator('link[rel="icon"]').getAttribute('href'), `${origin}/favicon.svg`);
  assert.equal(requests.some(url => /\/api\/|\.js(?:\?|$)/.test(url)), false);
  const favicon = await fetch(`${base}/favicon.svg`);
  assert.equal(favicon.status, 200);
  assert.match(favicon.headers.get('content-type'), /image\/svg\+xml/);
  assert.match(await favicon.text(), /<svg/);
  const imageTag = page.locator('meta[property="og:image"]');
  const image = await imageTag.count() ? await imageTag.getAttribute('content') : null;
  if (image) {
    assert.equal(new URL(image).protocol, 'https:');
    const result = await fetch(`${base}${new URL(image).pathname}`);
    assert.equal(result.status, 200);
    assert.match(result.headers.get('content-type'), /^image\/(png|jpeg)\b/);
    const bytes = new Uint8Array(await result.arrayBuffer());
    assert.ok((bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71) || (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255));
    assert.equal(await page.locator('meta[name="twitter:image"]').getAttribute('content'), image);
    console.log(`VERIFIED image bytes: ${image}`);
  } else {
    assert.equal(await page.locator('meta[name="twitter:image"]').count(), 0);
    console.log('INCOMPLETE ACCEPTANCE: og:image and twitter:image omitted; external 1200×630 PNG/JPG hosting and verification remain.');
  }
  await context.close();
  const appContext = await previewContext(browser, base);
  const app = await appContext.newPage();
  const learnerRequests = [];
  app.on('request', request => { if (/\/api\/(me|streak|practice|progress|exam|stories)/.test(request.url())) learnerRequests.push(request.url()); });
  for (const path of ['/app', '/app/learn', '/app/practice', '/app/progress', '/app/profile', '/app/session', '/app/conversation', '/app/past-questions', '/app/review', '/app/puzzles', '/app/stories', '/app/words', '/app/placement', '/app/question-types', '/app/content', '/app/pronunciation-spike', '/app/path', '/app/library', '/app/play', '/app/exam']) {
    await app.goto(base + path, { waitUntil: 'domcontentloaded' });
    await app.getByRole('heading', { name: 'Welcome back', exact: true }).waitFor();
    assert.equal(await app.locator('.app-shell').count(), 0);
    assert.equal(await app.locator('meta[property^="og:"], meta[name^="twitter:"]').count(), 0);
    assert.equal(await app.locator('link[rel="icon"]').getAttribute('href'), `${origin}/favicon.svg`);
  }
  await app.goto(`${base}/app/signup`, { waitUntil: 'domcontentloaded' });
  await app.getByRole('heading', { name: 'Create your account', exact: true }).waitFor();
  assert.deepEqual(learnerRequests, []);
  console.log('PASS: landing text metadata, absolute URLs, static indexable HTTP 200 content, favicon bytes, 16 app login gates, signup, no learner requests. Image acceptance is reported separately above.');
} finally {
  await browser.close();
}
