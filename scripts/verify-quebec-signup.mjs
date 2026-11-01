// Browser regression with mocked OAuth/API; never contacts Google or creates users.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { previewContext } from './preview-browser.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.LANDING_BASE_URL || 'http://127.0.0.1:4173';
const out = 'docs/screenshots/quebec-fix-pass';
await mkdir(out, {recursive:true});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
try {
  for (const colorScheme of ['light','dark']) {
    const context = await previewContext(browser,base,{colorScheme,viewport:{width:1280,height:1000}});
    const page = await context.newPage();
    page.on('pageerror',error=>console.error(error.message));
    page.on('requestfailed',request=>console.error(request.url(),request.failure()));
    const exchanges = [];
    await context.route('**/api/**',async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/auth/google') {
        await route.fulfill({status:302,headers:{location:`${base}/app/login#auth_code=fixture-code&auth_state=${url.searchParams.get('return_state')}`}});
        return;
      }
      if (url.pathname === '/api/auth/google/exchange') exchanges.push(route.request().postDataJSON());
      const body = url.pathname === '/api/auth/google/status' ? {available:true}
        : url.pathname === '/api/auth/google/exchange' ? {token:'fixture-session'}
        : url.pathname === '/api/me' ? {user:{id:'fixture',email:'test@example.com',name:'Test Learner'},profile:null,progress:[],mistakes:[],attempts:[],skill_progress:[]}
        : {};
      await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
    });
    await page.goto(base+'/app/signup');
    await page.getByRole('heading',{name:'Create your account',exact:true}).waitFor();
    await page.getByRole('radio',{name:'Québec',exact:true}).check();
    assert.equal(await page.locator('form input[name="dialect_variant"]').inputValue(),'quebec');
    await page.screenshot({path:`${out}/signup-${colorScheme}.png`,fullPage:true});
    await page.getByRole('button',{name:'Continue with Google',exact:true}).click();
    await page.locator('.app-shell').waitFor();
    assert.deepEqual(exchanges,[{code:'fixture-code',dialect_variant:'quebec'}]);
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('franco_oauth_dialect_variant')),null);
    console.log('PASS',colorScheme,'Québec picker → Google redirect → exchange; email field and one-use cleanup');
    await context.close();
  }
} finally {await browser.close();}
