import { previewContext } from './preview-browser.mjs';
// Requires Playwright supplied by the verification environment (no app dependency).
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox', '--no-proxy-server', ...(process.env.CHROMIUM_EXTRA_ARGS?.split(' ').filter(Boolean) || [])]});
const base=process.env.LANDING_BASE_URL || 'http://127.0.0.1:4173';
const out=process.env.SCREENSHOT_DIR || '/tmp/fra-225-screenshots';
await mkdir(out,{recursive:true});
for(const colorScheme of ['light','dark']) {
 for(const [size,width,height] of [['desktop',1440,1000],['mobile',390,844]]) {
  const context=await previewContext(browser, base, {colorScheme,viewport:{width,height},javaScriptEnabled:false});
  const page=await context.newPage(); const requests=[]; page.on('request',r=>requests.push(r.url()));
  const response=await page.goto(base+'/');
  assert.equal(response.status(),200);
  assert.match(await response.text(),/Independent practice\. Not an official exam/);
  assert.equal(await page.locator('form').count(), 0);
  assert.equal(await page.locator('script:not([type="application/ld+json"])').count(), 0);
  assert.equal(await page.locator('h1').innerText(),'Learn French for the exam. Or for life.');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.equal(requests.some(url=>url.includes('/api/')||url.endsWith('.js')),false);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({animations: 'disabled', path:`${out}/${colorScheme}-${size}.png`,fullPage:true});
  await context.close();
 }
}
const context=await previewContext(browser, base); const page=await context.newPage();
const learnerRequests=[];page.on('request',r=>{if(/\/api\/(me|streak|practice|progress|exam|stories)/.test(r.url()))learnerRequests.push(r.url());});
for(const path of ['/app','/app/learn','/app/practice','/app/progress','/app/profile','/app/session','/app/conversation','/app/past-questions','/app/review','/app/puzzles','/app/stories','/app/words','/app/placement','/app/question-types','/app/content','/app/pronunciation-spike','/app/path','/app/library','/app/play','/app/exam']) {
 await page.goto(base+path,{waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'Welcome back',exact:true}).waitFor();
 assert.equal(await page.locator('.app-shell, .auth-b-rail, .auth-landing, .product-tour, .welcome-highlights').count(),0);
 assert.equal(await page.getByText('Learn French for the exam.', {exact:false}).count(),0);console.log('GATED',path);
}
await page.goto(base+'/app/signup',{waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'Create your account',exact:true}).waitFor();
assert.deepEqual(learnerRequests,[]);
for(const colorScheme of ['light','dark']) {
 await page.emulateMedia({colorScheme});await page.goto(base+'/app/login',{waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'Welcome back',exact:true}).waitFor();
 await page.evaluate(() => document.fonts.ready);
 await page.waitForTimeout(2000); // Let the existing auth entrance animation finish.
 await page.screenshot({path:`${out}/login-${colorScheme}.png`,fullPage:true});
}
console.log('PASS: static landing with JavaScript disabled, 4 screenshots, app auth gates, signup, no learner requests');
await browser.close();
