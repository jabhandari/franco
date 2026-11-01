// Mocked browser regressions: navigation and handoff plumbing, no real accounts.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { previewContext } from './preview-browser.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.LANDING_BASE_URL || 'http://127.0.0.1:4173';
const out = process.env.SCREENSHOT_DIR || '/tmp/fra-225-screenshots';
await mkdir(out, { recursive:true });
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
const user = { id:'routing-fixture', email:'test@example.com', name:'Test Learner', first_name:'Test', last_name:'Learner' };
const snapshot = { user, profile:null, progress:[], mistakes:[], attempts:[], skill_progress:[] };
try {
 for (const colorScheme of ['light','dark']) {
  const context = await previewContext(browser, base, {colorScheme,viewport:{width:390,height:844}});
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await context.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    const body = path === '/api/auth/login' ? {...snapshot, token:'fixture-session'}
      : path === '/api/auth/google/exchange' ? {token:'fixture-session'}
      : path === '/api/me' ? snapshot
      : path === '/api/auth/google/status' ? {available:false}
      : path.startsWith('/api/auth/') ? {message:'Request completed.'}
      : null;
    return route.fulfill({status:body ? 200 : 503, contentType:'application/json',body:JSON.stringify(body || {error:'Fixture endpoint unavailable'})});
  });
  await page.goto(base+'/app/login');
  await page.getByRole('heading',{name:'Welcome back',exact:true}).waitFor();
  await page.getByRole('button',{name:'Continue with Google',exact:true}).click();
  await page.getByText('Google sign-in is not available yet. Please use email and password.',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Create account',exact:true}).click();
  assert.equal(new URL(page.url()).pathname,'/app/signup');
  await page.getByRole('heading',{name:'Create your account',exact:true}).waitFor();
  await page.screenshot({path:`${out}/signup-${colorScheme}-mobile.png`,fullPage:true});
  await page.goBack();
  await page.getByRole('heading',{name:'Welcome back',exact:true}).waitFor();
  await page.getByRole('button',{name:'Forgot password?',exact:true}).click();
  assert.equal(new URL(page.url()).pathname,'/app/forgot-password');
  await page.getByLabel('Email',{exact:true}).fill('test@example.com');
  await page.getByRole('button',{name:'Send reset link',exact:true}).click();
  await page.getByText('Request completed.',{exact:true}).waitFor();
  await page.goto(base+'/app/verify-email/?token=fixture-token');
  await page.getByRole('heading',{name:'Email verified',exact:true}).waitFor();
  assert.equal(new URL(page.url()).search,'');
  await page.goto(base+'/app/reset-password/?token=fixture-token');
  await page.getByLabel('New password',{exact:true}).fill('FixturePassword1');
  await page.getByLabel('Confirm new password',{exact:true}).fill('FixturePassword1');
  await page.getByRole('button',{name:'Reset password',exact:true}).click();
  await page.waitForURL(base+'/app');
  await page.getByRole('heading',{name:'Welcome back',exact:true}).waitFor();
  await page.getByLabel('Email',{exact:true}).fill('test@example.com');
  await page.getByLabel('Password',{exact:true}).fill('FixturePassword1');
  await page.locator('form').getByRole('button',{name:'Log in',exact:true}).click();
  await page.locator('.app-shell').waitFor();
  assert.equal(new URL(page.url()).pathname,'/app');
  await page.setViewportSize({width:1280,height:900});
  await page.getByRole('button',{name:'Log out',exact:true}).click();
  await page.getByRole('heading',{name:'Welcome back',exact:true}).waitFor();
  // The tab-bound fragment reaches the SPA and is scrubbed before exchange.
  await page.evaluate(() => sessionStorage.setItem('franco_oauth_return_state','fixture-state'));
  await page.goto(base+'/app/login#auth_code=fixture-code&auth_state=fixture-state');
  await page.locator('.app-shell').waitFor();
  assert.equal(new URL(page.url()).pathname,'/app');
  assert.equal(new URL(page.url()).hash,'');
  await page.goto(base+'/app/verify-email/?token=fixture-token');
  await page.getByRole('heading',{name:'Email verified',exact:true}).waitFor();
  await page.getByRole('button',{name:'Back to login',exact:true}).click();
  await page.waitForURL(base+'/app');
  await page.locator('.app-shell').waitFor();
  assert.deepEqual(errors,[]);
  console.log('PASS',colorScheme,'mobile signup/back/forgot, verification, reset, password login/logout, Google exchange, fragment scrub, /app redirects');
  await context.close();
 }
} finally {await browser.close();}
