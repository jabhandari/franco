// Repeat the CSS-delivery comparison serially, without concurrent checks.
// Requires environment-supplied Lighthouse and chrome-launcher modules.
import { readFile, writeFile } from 'node:fs/promises';
const { default: lighthouse } = await import(process.env.LIGHTHOUSE_MODULE);
const { launch } = await import(process.env.CHROME_LAUNCHER_MODULE);
const target = 'dist/index.html';
const optimized = await readFile(target, 'utf8');
// Discover the emitted app stylesheet instead of pinning a historical hash.
const app = await readFile('dist/app.html', 'utf8');
const css = app.match(/href="(\/assets\/[^"]+\.css)"/)?.[1];
if (!css) throw new Error('Missing app stylesheet in dist/app.html');
const baseline = optimized.replace(/<style>[\s\S]*?<\/style>/, `<link rel="stylesheet" crossorigin href="${css}">`);
try {
  for (const [phase, html] of [['before-repeat', baseline], ['after-repeat', optimized]]) {
    await writeFile(target, html);
    for (const run of [1, 2]) {
      const chrome = await launch({ chromePath: process.env.CHROMIUM_PATH, chromeFlags: ['--headless', '--no-sandbox', '--disable-dev-shm-usage', '--no-proxy-server'] });
      try {
        const result = await lighthouse('http://127.0.0.1:4173/', { port: chrome.port, onlyCategories: ['performance'], logLevel: 'error' });
        if (!result || result.lhr.runtimeError) throw new Error(JSON.stringify(result?.lhr.runtimeError));
        await writeFile(`docs/performance/fra-219/${phase}-mobile-${run}.json`, JSON.stringify(result.lhr, null, 2));
        console.log(phase, run, result.lhr.categories.performance.score, result.lhr.audits['largest-contentful-paint'].numericValue, result.lhr.audits['total-blocking-time'].numericValue);
      } finally { await chrome.kill(); }
    }
  }
} finally { await writeFile(target, optimized); }
