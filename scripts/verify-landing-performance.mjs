// Environment-supplied browser tooling; never shipped to visitors.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const phase = process.argv[2];
assert.ok(['before', 'after'].includes(phase));
const out = 'docs/performance/fra-219';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox', '--no-proxy-server'] });
try {
  for (const colorScheme of ['light', 'dark']) {
    for (const [size, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
      const context = await browser.newContext({ colorScheme, viewport: { width, height }, javaScriptEnabled: false });
      const page = await context.newPage();
      const requests = [];
      page.on('request', request => requests.push(request.url()));
      const response = await page.goto('http://127.0.0.1:4173/welcome');
      assert.equal(response.status(), 200);
      assert.match(await response.text(), /DELF and DALF exam-style practice/);
      assert.equal(await page.locator('script:not([type="application/ld+json"])').count(), 0);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      assert.ok(requests.every(url => url.startsWith('http://127.0.0.1:4173/')));
      assert.ok(!requests.some(url => /\/api\/|\.js(?:\?|$)/.test(url)));
      const styles = await page.locator('.landing, .landing *').evaluateAll(elements => elements.map(element => {
        const style = getComputedStyle(element);
        return Object.fromEntries(Array.from(style).filter(key => !key.startsWith('--')).map(key => [key, style.getPropertyValue(key)]));
      }));
      const name = `${colorScheme}-${size}`;
      if (phase === 'before') await writeFile(`${out}/${name}-styles.json`, JSON.stringify(styles));
      else assert.deepEqual(styles, JSON.parse(await readFile(`${out}/${name}-styles.json`, 'utf8')), `${name}: computed styles changed`);
      await page.screenshot({ path: `${out}/${phase}-${name}.png`, fullPage: true });
      await context.close();
      console.log('PASS', phase, name, 'static content, no executable scripts/API/third-party requests, no overflow, styles');
    }
  }
  if (phase === 'after') {
    const context = await browser.newContext();
    const page = await context.newPage();
    const learnerRequests = [];
    page.on('request', request => {
      if (/\/api\/(me|streak|practice|progress|exam|stories)/.test(request.url())) learnerRequests.push(request.url());
    });
    for (const path of ['/', '/learn', '/practice', '/progress', '/profile', '/session', '/conversation', '/past-questions', '/review', '/puzzles', '/stories', '/words', '/placement', '/question-types', '/content', '/pronunciation-spike']) {
      await page.goto('http://127.0.0.1:4173' + path, { waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { name: 'Welcome back', exact: true }).waitFor();
      assert.equal(await page.locator('.app-shell').count(), 0);
    }
    await page.goto('http://127.0.0.1:4173/signup', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Create your account', exact: true }).waitFor();
    assert.deepEqual(learnerRequests, []);
    await context.close();
    console.log('PASS: 16 learner route auth gates, signup mode, no learner data requests');
  }
} finally { await browser.close(); }
