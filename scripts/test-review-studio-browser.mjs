// Manual browser acceptance test. Start Vite and a local Chrome debugging
// endpoint first. All API calls are intercepted with synthetic data; no keys
// or production writes are used. EVIDENCE_DIR optionally saves screenshots.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const baseUrl=process.env.REVIEW_BASE_URL || 'http://127.0.0.1:5173';
const cdpUrl=process.env.REVIEW_CDP_URL || 'http://127.0.0.1:9222';
for(const url of [baseUrl,cdpUrl]) assert.ok(['localhost','127.0.0.1'].includes(new URL(url).hostname),'Use local browser and app URLs only.');
const tabs=await (await fetch(`${cdpUrl}/json`)).json();
const socket=new WebSocket(tabs.find(tab=>tab.type==='page').webSocketDebuggerUrl);
await new Promise(resolve=>{socket.onopen=resolve;});
let sequence=0;
const pending=new Map();
socket.onmessage=event=>{const message=JSON.parse(event.data);if(message.id){pending.get(message.id)?.(message);pending.delete(message.id);}};
const send=(method,params={})=>new Promise((resolve,reject)=>{
  const id=++sequence;
  const timer=setTimeout(()=>{pending.delete(id);reject(new Error(`CDP timeout: ${method}`));},15000);
  pending.set(id,message=>{clearTimeout(timer);message.error?reject(new Error(JSON.stringify(message.error))):resolve(message.result);});
  socket.send(JSON.stringify({id,method,params}));
});
const evaluate=async(expression)=>{
  const result=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
  if(result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
  return result.result.value;
};
const delay=()=>new Promise(resolve=>setTimeout(resolve,100));
async function until(expression){for(let i=0;i<150;i++){if(await evaluate(`Boolean(${expression})`))return;await delay();}throw new Error(`Not ready: ${expression}`);}
async function click(text){await evaluate(`(()=>{const button=[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===${JSON.stringify(text)});if(!button || button.disabled)throw new Error('Missing or disabled button: '+${JSON.stringify(text)});button.click();})()`);}
async function type(label,value){await evaluate(`(()=>{const input=document.querySelector('[aria-label='+${JSON.stringify(JSON.stringify(label))}+']');input.scrollIntoView({block:'center'});input.focus();})()`);await send('Input.insertText',{text:value});assert.equal(await evaluate(`document.activeElement.value`),value);}
async function screenshot(name){
  if(!process.env.EVIDENCE_DIR)return;
  await mkdir(process.env.EVIDENCE_DIR,{recursive:true});
  await evaluate('document.activeElement?.blur();window.scrollTo(0,0)');
  await new Promise(resolve=>setTimeout(resolve,350));
  const metrics=await send('Page.getLayoutMetrics');
  const result=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:0,width:metrics.cssContentSize.width,height:metrics.cssContentSize.height,scale:1}});
  await writeFile(join(process.env.EVIDENCE_DIR,`${name}.png`),Buffer.from(result.data,'base64'));
}
const reviews=[{stage:1,verdict:'approve',model:'one',findings:[]},{stage:2,verdict:'reject',model:'two',findings:[{question_id:'salutation',issue:'Contexte ambigu',reason:'Précisez si la rencontre commence ou se termine.'}]}];
const fixture={kind:'content',id:'salutation',version:'1:0:9be24892092730b309fec',level:'A1',status:'pending_review',
  questions:[{id:'salutation',prompt:'Choisissez la bonne salutation.',context:'Vous rencontrez une amie dans la rue.',choices:[{id:'a',text:'Bonjour !'},{id:'b',text:'Merci !'},{id:'c',text:'Au revoir !'}],answer:'Bonjour !'}],reviews,
  duplicates:[{question_id:'salutation',other_kind:'exam',other_id:'exam-1',other_prompt:'Comment saluer une amie ?',other_answer:'Bonjour',other_status:'pending_review',kind:'near',similarity:.86}],
  audit:[],lesson:null,revision_json:JSON.stringify({prompt:'Choisissez la bonne salutation.',context:'Vous rencontrez une amie dans la rue.',response:{choices:[{id:'a',text:'Bonjour !'},{id:'b',text:'Merci !'}],answer:'a'},evaluation:{mode:'choice'}},null,2)};
await send('Page.enable');
const {identifier}=await send('Page.addScriptToEvaluateOnNewDocument',{source:`
 sessionStorage.setItem('franco_auth_token','fixture');localStorage.setItem('franco_review_key','fixture');localStorage.setItem('franco_review_name','Samyak');
 window.reviewFixture=${JSON.stringify(fixture)};window.emptyQueue=false;window.actionRequests=[];
 window.fetch=async(url,options)=>{
  if(options?.method==='POST'){window.actionRequests.push({url,body:JSON.parse(options.body)});if(window.actionSuccess)return new Response('{}',{headers:{'Content-Type':'application/json'}});return new Response(JSON.stringify({error:'Version changed. Reload the review queue.'}),{status:409,headers:{'Content-Type':'application/json'}});}
  const payload=String(url).includes('/api/me')?{user:{id:'fixture',name:window.sessionReviewer || ''},profile:{current_level:'A1',onboarding_completed_at:'2026-11-29T09:00:00Z'},attempts:[],concepts:[]}:window.emptyQueue?{total:0,items:[]}:{total:1,items:[window.reviewFixture]};
  return new Response(JSON.stringify(payload),{headers:{'Content-Type':'application/json'}});
 };`});
try {
  await send('Page.navigate',{url:`${baseUrl}/app/review?stage=needs_fixes`});
  await until(`document.querySelector('article.v2-review-entry')`);
  for(const [name,width,height] of [['desktop',1440,1080],['mobile',390,844]])for(const theme of ['light','dark']){
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:name==='mobile'});
    await evaluate(`document.documentElement.dataset.theme=${JSON.stringify(theme)}`);await delay();
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'),'No document overflow');
    const input=await evaluate(`(()=>{const s=getComputedStyle(document.querySelector('[aria-label="Reviewer name"]'));return [s.color,s.backgroundColor];})()`);
    assert.notEqual(input[0],input[1],'Reviewer name text is visible on its field');
    await screenshot(`${name}-${theme}`);
  }
  assert.equal(await evaluate(`document.querySelector('[aria-label="Reviewer name"]').value`),'Samyak','Stored reviewer name is prefilled');
  assert.equal(await evaluate(`document.querySelector('[aria-label="Review evidence"]').value`),'');
  assert.equal(await evaluate(`document.querySelector('[aria-label^="Override reason"]')`),null);
  assert.equal(await evaluate(`[...document.querySelectorAll('button')].find(e=>e.textContent==='Return for revision').disabled`),false);
  assert.ok(await evaluate(`document.body.innerText.includes('Only your name is required')`));
  async function expectError(button,path){
    const before=await evaluate('window.actionRequests.length');await click(button);
    await until(`document.querySelector('[role="alert"]')?.textContent.includes('Version changed.')`);
    assert.equal(await evaluate('window.actionRequests.length'),before+1);
    assert.ok((await evaluate('window.actionRequests.at(-1).url')).endsWith(path));
    const body=await evaluate('window.actionRequests.at(-1).body');
    if(path==='/reject') assert.equal(body.note,'Samyak');
    else { assert.equal(body.reviewer,'Samyak');assert.equal(body.note,''); }
    if(path==='/force-publish') assert.equal(body.override_note,null);
    assert.ok(await evaluate(`(()=>{const r=document.querySelector('[role="alert"]').getBoundingClientRect();return r.bottom>0 && r.top<innerHeight;})()`),'Error scrolled into view');
    if(path==='/force-publish') await screenshot('action-error-mobile-dark');
    await click('Refresh');await until(`!document.querySelector('[role="alert"]')`);
  }
  await expectError('Return for revision','/return');
  await evaluate(`[...document.querySelectorAll('details.v2-disclosure')].at(-1).open=true`);
  await expectError('Force publish this version','/force-publish');
  await type('Review evidence','Verified the answer and context.');
  await evaluate('window.actionSuccess=true');
  await click('Force publish this version');
  await until(`window.actionRequests.at(-1)?.body.override_note==='Verified the answer and context.' && !document.querySelector('[role="alert"]')`);
  assert.equal(await evaluate('window.actionRequests.at(-1).body.note'),'Verified the answer and context.');
  assert.equal(await evaluate(`localStorage.getItem('franco_review_name')`),'Samyak');
  await evaluate('window.actionSuccess=false');
  await evaluate(`document.querySelector('[aria-label="Review evidence"]').focus();document.querySelector('[aria-label="Review evidence"]').select()`);
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});
  await evaluate(`window.reviewFixture.status='revision_needed';window.reviewFixture.audit=[{version:window.reviewFixture.version,action:'return',reviewer:'Samyak',note:'Returned for revision: Clarify the beginning of the conversation.',created_at:'2026-11-15T12:00:00Z',overridden_reviews:window.reviewFixture.reviews}];window.reviewFixture.reviews=[];`);
  await click('Refresh');await until(`document.body.innerText.includes('Review history')`);
  await evaluate(`document.querySelector('details.v2-disclosure').open=true`);
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1080,deviceScaleFactor:1,mobile:false});
  await screenshot('revision-editor-dark');
  await expectError('Resubmit revised question','/resubmit');
  const proposal={id:'proposal-fixture',type:'revision',fixed_by:'muse',created_at:'2026-11-15T20:00:00Z',findings:[{finding:reviews[1].findings[0],verdict:'addressed',reason:'The context now explicitly says the encounter begins.'}]};
  await evaluate(`window.reviewFixture.fix_proposal=${JSON.stringify(proposal)};window.reviewFixture.fix_diff=[{field:'context',before:'Vous rencontrez une amie dans la rue.',after:'Vous arrivez et rencontrez une amie dans la rue.'}];window.reviewFixture.audit.unshift({version:window.reviewFixture.version,action:'fix_proposed',reviewer:'muse-ai-review',note:'Proposal proposal-fixture: Context addressed with arrival.',created_at:'2026-11-15T20:00:00Z',overridden_reviews:[]});`);
  await click('Refresh');await until(`document.body.innerText.includes('Proposed fix')`);
  const acceptLabel='Send to AI review — restart AI review 1 → AI review 2 → Final from scratch';
  assert.ok(await evaluate(`document.body.innerText.includes('By Muse') && document.body.innerText.includes('addressed') && document.body.innerText.includes('fixing agent excluded')`));
  assert.equal(await evaluate(`[...document.querySelectorAll('article .v2-surface')].find(e=>e.textContent.includes('Proposed fix'))?.querySelector('textarea') ?? null`),null,'Proposal diff is read-only');
  await evaluate(`document.querySelector('details.v2-disclosure').open=false`);
  for(const [name,width,height] of [['desktop',1440,1080],['mobile',390,844]])for(const theme of ['light','dark']){
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:name==='mobile'});
    await evaluate(`document.documentElement.dataset.theme=${JSON.stringify(theme)}`);await delay();
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'),'Proposal does not overflow');
    await screenshot(`proposal-${name}-${theme}`);
  }
  await expectError(acceptLabel,'/accept-fix');
  assert.equal(await evaluate('window.actionRequests.at(-1).body.proposal_id'),'proposal-fixture');
  await expectError('Reject fix','/reject-fix');
  await evaluate(`window.actionSuccess=true;window.reviewFixture.fix_proposal=null;window.reviewFixture.fix_diff=[];window.reviewFixture.status='pending_review';window.reviewFixture.version='2:0:revised';window.reviewFixture.audit.unshift({version:'2:0:revised',action:'fix_accepted',reviewer:'Samyak',note:'Proposal proposal-fixture: Checked arrival.',created_at:'2026-11-15T20:01:00Z',overridden_reviews:[]});`);
  await click(acceptLabel);await until(`!document.body.innerText.includes('Proposed fix') && document.body.innerText.includes('Fix accepted')`);
  await evaluate(`window.actionSuccess=false;window.reviewFixture.status='revision_needed';window.reviewFixture.fix_proposal={...${JSON.stringify(proposal)},type:'assessment',fixed_by:'codex',findings:[{finding:${JSON.stringify(reviews[1].findings[0])},verdict:'disputed',reason:'The original wording is correct French; recommend force publish.'}]};`);
  await click('Refresh');await until(`document.body.innerText.includes('This assessment recommends')`);
  assert.ok(await evaluate(`document.body.innerText.includes('By Codex') && document.body.innerText.includes('disputed')`));
  assert.equal(await evaluate(`document.querySelector('.v2-review-diff')`),null);
  assert.equal(await evaluate(`[...document.querySelectorAll('button')].some(button=>button.textContent.startsWith('Send to AI review'))`),false);
  for(const theme of ['light','dark']){
    await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1080,deviceScaleFactor:1,mobile:false});
    await evaluate(`document.documentElement.dataset.theme=${JSON.stringify(theme)}`);await screenshot(`assessment-${theme}`);
  }
  await evaluate(`window.reviewFixture.fix_proposal=null;window.reviewFixture.audit.unshift({version:window.reviewFixture.version,action:'fix_rejected',reviewer:'Juhi',note:'Proposal proposal-fixture: Needs a clearer explanation.',created_at:'2026-11-15T20:02:00Z',overridden_reviews:[]});`);
  await evaluate(`window.reviewFixture.status='pending_review';window.reviewFixture.reviews=[{stage:1,verdict:'approve',model:'one',findings:[]},{stage:2,verdict:'approve',model:'two',findings:[]}]`);
  await click('Final review');await until(`document.body.innerText.includes('Select for publication')`);
  await click('Select for publication');await expectError('Publish 1 selected','/finalize');
  await evaluate(`document.documentElement.dataset.theme='light'`);await screenshot('final-light');
  await evaluate(`window.reviewFixture.status='published';window.reviewFixture.audit.unshift({version:window.reviewFixture.version,action:'force_publish',reviewer:'Samyak',note:'Checked the answer and context.',override_note:'The finding does not apply to this greeting.',created_at:'2026-11-15T13:00:00Z',overridden_reviews:${JSON.stringify(reviews)}})`);
  await click('Published');await until(`document.body.innerText.includes('Take offline')`);
  assert.ok(await evaluate(`document.body.innerText.includes('Override reason:') && document.body.innerText.includes('Overridden AI 2: reject')`));
  await expectError('Take offline','/reject');
  await evaluate(`document.documentElement.dataset.theme='dark'`);await screenshot('published-dark');
  await evaluate('window.emptyQueue=true');await click('Refresh');await until(`document.body.innerText.includes('Nothing in this stage')`);
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await evaluate(`document.documentElement.dataset.theme='light'`);await screenshot('empty-mobile-light');
  await click('Remove key');await until(`document.querySelector('input[type="password"]')`);
  await evaluate(`document.querySelector('input[type="password"]').focus()`);await send('Input.insertText',{text:'fixture-key'});
  assert.equal(await evaluate(`document.querySelector('input[type="password"]').value`),'fixture-key');
  const sessionScript=await send('Page.addScriptToEvaluateOnNewDocument',{source:"window.sessionReviewer='Session Reviewer';"});
  await send('Page.navigate',{url:`${baseUrl}/app/review?stage=needs_fixes`});
  await until(`document.querySelector('[aria-label="Reviewer name"]')`);
  assert.equal(await evaluate(`document.querySelector('[aria-label="Reviewer name"]').value`),'Session Reviewer','Session name takes priority over stored name');
  await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:sessionScript.identifier});
  console.log('Review studio browser checks passed: typed fields/key, light/dark desktop/mobile, overflow, stored name prefill and optional evidence, all seven action errors, read-only proposal diff, accepted fix refresh, assessment recommendation, fix audit, override history and empty state.');
} finally {await send('Page.removeScriptToEvaluateOnNewDocument',{identifier});socket.close();}
