import { previewContext } from './preview-browser.mjs';
// Environment-supplied browser tooling; never shipped to visitors.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = 'http://127.0.0.1:4173';
const phase = process.argv[2];
assert.ok(['before', 'after', 'verify'].includes(phase));
const out = process.env.PERFORMANCE_DIR || '/tmp/fra-225-performance';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox', '--no-proxy-server', ...(process.env.CHROMIUM_EXTRA_ARGS?.split(' ').filter(Boolean) || [])] });
try {
  for (const colorScheme of ['light', 'dark']) {
    for (const [size, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
      const context = await previewContext(browser, base, { colorScheme, viewport: { width, height }, javaScriptEnabled: false });
      const page = await context.newPage();
      const requests = [];
      page.on('request', request => requests.push(request.url()));
      const response = await page.goto('http://127.0.0.1:4173/');
      assert.equal(response.status(), 200);
      assert.match(await response.text(), /Independent practice\. Not an official exam/);
      assert.equal(await page.locator('script:not([type="application/ld+json"])').count(), 0);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      // Absolute first-party favicon metadata points at production during
      // local/branch previews. Permit that exact icon, never other resources.
      const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
      const favicon = new URL('/favicon.svg', canonical).href;
      assert.ok(requests.every(url => url.startsWith(base + '/') || url === favicon), JSON.stringify(requests));
      assert.ok(!requests.some(url => /\/api\/|\.js(?:\?|$)/.test(url)));
      const styles = await page.locator('.landing, .landing *').evaluateAll(elements => elements.map(element => {
        const style = getComputedStyle(element);
        return Object.fromEntries(Array.from(style).filter(key => !key.startsWith('--')).map(key => [key, style.getPropertyValue(key)]));
      }));
      const name = `${colorScheme}-${size}`;
      if (phase === 'before') await writeFile(`${out}/${name}-styles.json`, JSON.stringify(styles));
      else if (phase === 'after') assert.deepEqual(styles, JSON.parse(await readFile(`${out}/${name}-styles.json`, 'utf8')), `${name}: computed styles changed`);
      await page.screenshot({ path: `${out}/${phase}-${name}.png`, fullPage: true });
      await context.close();
      console.log('PASS', phase, name, 'static content, no executable scripts/API/font requests; canonical favicon allowed, no overflow, styles');
    }
  }
  if (phase !== 'before') {
    const context = await previewContext(browser, base);
    const page = await context.newPage();
    const learnerRequests = [];
    page.on('request', request => {
      if (/\/api\/(me|streak|practice|progress|exam|stories)/.test(request.url())) learnerRequests.push(request.url());
    });
    for (const path of ['/app', '/app/learn', '/app/practice', '/app/progress', '/app/profile', '/app/session', '/app/conversation', '/app/past-questions', '/app/review', '/app/puzzles', '/app/stories', '/app/words', '/app/placement', '/app/question-types', '/app/content', '/app/pronunciation-spike', '/app/path', '/app/library', '/app/play', '/app/exam']) {
      await page.goto('http://127.0.0.1:4173' + path, { waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { name: 'Welcome back', exact: true }).waitFor();
      assert.equal(await page.locator('.app-shell').count(), 0);
    }
    await page.goto('http://127.0.0.1:4173/app/signup', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Create your account', exact: true }).waitFor();
    assert.deepEqual(learnerRequests, []);
    await context.close();
    console.log('PASS: 16 learner route auth gates, signup mode, no learner data requests');
  }
} finally { await browser.close(); }
