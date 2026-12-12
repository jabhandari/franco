// Local browser acceptance using a self-contained bundle of the real views.
// Start a Chrome debugging endpoint (REVIEW_CDP_URL); no web/API server needed.
// Synthetic data and an oscillator stream avoid production writes and microphones.
// EVIDENCE_DIR saves screenshots; BEFORE=1 captures the branch baseline.
import assert from 'node:assert/strict';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join, resolve, relative } from 'node:path';
import { build } from 'esbuild';
const cdpUrl=process.env.REVIEW_CDP_URL || 'http://127.0.0.1:9333';
for(const url of [cdpUrl]) assert.ok(['localhost','127.0.0.1'].includes(new URL(url).hostname),'Use local browser and app URLs only.');
const tabs=await (await fetch(`${cdpUrl}/json`)).json();
const socket=new WebSocket(tabs.find(tab=>tab.type==='page').webSocketDebuggerUrl);
await new Promise(resolve=>{socket.onopen=resolve;});
let sequence=0;
const pending=new Map();
socket.onmessage=event=>{const message=JSON.parse(event.data);if(message.id){pending.get(message.id)?.(message);pending.delete(message.id);}};
const send=(method,params={})=>new Promise((resolve,reject)=>{
  const id=++sequence;
  const timer=setTimeout(()=>{pending.delete(id);reject(new Error(`CDP timeout: ${method}`));},30000);
  pending.set(id,message=>{clearTimeout(timer);message.error?reject(new Error(JSON.stringify(message.error))):resolve(message.result);});
  socket.send(JSON.stringify({id,method,params}));
});
const evaluate=async(expression)=>{
  const result=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});
  if(result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
  return result.result.value;
};
const delay=()=>new Promise(resolve=>setTimeout(resolve,100));
async function until(expression){for(let i=0;i<150;i++){if(await evaluate(`Boolean(${expression})`))return;await delay();}throw new Error(`Not ready: ${expression}`);}
async function click(text){await evaluate(`(()=>{const button=[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===${JSON.stringify(text)});if(!button || button.disabled)throw new Error('Missing or disabled button: '+${JSON.stringify(text)});button.click();})()`);}
async function type(label,value){await evaluate(`(()=>{const input=document.querySelector('[aria-label='+${JSON.stringify(JSON.stringify(label))}+']');input.scrollIntoView({block:'center'});input.focus();})()`);await send('Input.insertText',{text:value});assert.equal(await evaluate(`document.activeElement.value`),value);}
async function screenshot(name){
  if(process.env.BEFORE!=='1')assert.equal(await evaluate('document.documentElement.scrollWidth>innerWidth'),false,`Overflow: ${name}`);
  if(!(process.env.EVIDENCE_DIR || '/tmp/fra234-evidence'))return;
  await mkdir((process.env.EVIDENCE_DIR || '/tmp/fra234-evidence'),{recursive:true});
  await evaluate('document.activeElement?.blur();window.scrollTo(0,0)');
  await new Promise(resolve=>setTimeout(resolve,350));
  const metrics=await send('Page.getLayoutMetrics');
  const result=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:0,width:metrics.cssContentSize.width,height:metrics.cssContentSize.height,scale:1}});
  await writeFile(join((process.env.EVIDENCE_DIR || '/tmp/fra234-evidence'),`${name}.png`),Buffer.from(result.data,'base64'));
}
// Bundle the local fixture into one document so screenshots need no browser
// network access. This also works in Cloud browsers that block loopback.
const fixture=await readFile('scripts/fixtures/loading.fixture','utf8');
const before=process.env.BEFORE==='1';
const source=fixture.split('<script type="module">')[1].split('</script>')[0].replace("import '/src/styles.css';",'');
const built=await build({stdin:{contents:source,resolveDir:process.cwd(),loader:'js'},bundle:true,write:false,format:'iife',define:{'import.meta.env':'{}','import.meta.url':JSON.stringify('https://franco.test/fixture.js')},plugins:[{name:'local-src',setup(builder){builder.onResolve({filter:/^\/src\//},args=>({path:resolve('.'+args.path)}));if(before)builder.onLoad({filter:/\/src\/.*\.[jt]sx?$/},args=>args.path.startsWith(resolve('src')+'/')?({contents:execFileSync('git',['show',`HEAD:${relative(process.cwd(),args.path)}`],{encoding:'utf8'}),loader:args.path.endsWith('tsx')?'tsx':args.path.endsWith('ts')?'ts':args.path.endsWith('jsx')?'jsx':'js'}):undefined);}}]});
let css=before?execFileSync('git',['show','HEAD:src/styles.css'],{encoding:'utf8'}):await readFile('src/styles.css','utf8');
for(const match of css.matchAll(/url\(['"]?(\/[^)'" ]+)['"]?\)/g)){
 try{const bytes=await readFile(join('public',match[1]));const mime=match[1].endsWith('.woff2')?'font/woff2':match[1].endsWith('.svg')?'image/svg+xml':'image/png';css=css.replaceAll(match[0],`url(data:${mime};base64,${bytes.toString('base64')})`);}catch{/* Optional unrelated assets are not part of these views. */}
}
const html=fixture.split('<script type="module">')[0]+`<style>${css}</style><script>${built.outputFiles[0].text.replaceAll('</script','<\\/script')}</script></body></html>`;
const priorHandler=socket.onmessage;
socket.onmessage=event=>{const message=JSON.parse(event.data);if(message.method==='Fetch.requestPaused'){
 void send('Fetch.fulfillRequest',{requestId:message.params.requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'text/html'}],body:Buffer.from(html).toString('base64')});
 }else priorHandler(event);};
await send('Page.enable');
await send('Fetch.enable',{patterns:[{urlPattern:'https://franco.test/*',resourceType:'Document'}]});
await send('Page.navigate',{url:'https://franco.test/loading'});
await until('window.ready');
if(before){
 for(const theme of ['light','dark'])for(const width of [1280,360]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width===360});
  for(const view of ['Today','Learn','Practice','Profile','Placement']){
   await evaluate(`window.theme='${theme}';window.mode='hold';window.renderView('${view}')`);
   await delay();
   if(view==='Placement')for(let i=0;i<10;i++){await evaluate('document.querySelector(".mcq-options button").click()');await delay();}
   await screenshot(`${view.toLowerCase()}-${theme}-${width}-before`);
   await evaluate('window.release("fail")');await delay();
  }
 }
 console.log('Baseline loading screenshots captured from HEAD.');socket.close();process.exit(0);
}
for(const theme of ['light','dark'])for(const width of [1280,360]){
 await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width===360});
 await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 for(const view of ['Today','Learn','Practice','Profile']){
  await evaluate(`window.theme='${theme}';window.mode='hold';window.renderView('${view}')`);
  await until('document.querySelector("[aria-busy=true]")');
  assert.equal(await evaluate('document.documentElement.dataset.theme'),theme);
  assert.equal(await evaluate('document.documentElement.scrollWidth>innerWidth'),false,`${view} ${theme} ${width} overflow`);
  await screenshot(`${view.toLowerCase()}-${theme}-${width}-cold`);
  if(process.env.SLOW!=='0'){await until('document.body.textContent.includes("taking longer")');
  await screenshot(`${view.toLowerCase()}-${theme}-${width}-slow`);}
  await evaluate('window.release("fail")');await until('document.querySelector("[role=alert]")');
  assert.equal(await evaluate('Boolean([...document.querySelectorAll("button")].find(b=>b.textContent==="Retry" && !b.disabled))'),true);
  if(view==='Profile'){
   await evaluate(`document.querySelector('[name=first_name]').focus();document.querySelector('[name=first_name]').select()`);
   await send('Input.insertText',{text:'Camille edited'});
  }
  await screenshot(`${view.toLowerCase()}-${theme}-${width}-failed`);
  await evaluate('window.mode="success";document.querySelector(".request-status button").click()');
  await until('!document.querySelector("[aria-busy=true]")');
  // Retry any other failed card.
  await evaluate('document.querySelectorAll(".request-status button").forEach(b=>b.click())');
  await until('!document.querySelector("[role=alert]")');
  if(view==='Profile')assert.equal(await evaluate('document.querySelector("[name=first_name]").value'),'Camille edited','Retry preserves edited name');
  await screenshot(`${view.toLowerCase()}-${theme}-${width}-data`);
  // A mounted profile with an accepted parent snapshot remains visible
  // while the independent resource revalidates.
  if(view==='Profile'){
   await evaluate(`window.mode='hold';window.renderView('${view}',true)`);
   await until('document.querySelector(".profile-stats")');
   await evaluate('window.release("fail")');await until('document.querySelector("[role=alert]")');
   assert.equal(await evaluate('Boolean(document.querySelector(".profile-stats"))'),true,'Cached data survives failed read');
  }
 }
 // Inventory failures and pagination must preserve the actual exercise tree.
 await evaluate('window.mode="success";window.renderView("Practice")');
 await until('document.querySelector("[aria-label^=Open][aria-label*=Writing]")');
 await evaluate('document.querySelector("[aria-label^=Open][aria-label*=Writing]").click()');
 await until('document.querySelector("[aria-label^=Start][aria-label*=A1]")');
 await screenshot(`practice-levels-${theme}-${width}`);
 await evaluate('window.mode="hold";document.querySelector("[aria-label^=Start][aria-label*=A1]").click()');
 await until('document.querySelector("[aria-busy=true]")');
 await screenshot(`practice-inventory-${theme}-${width}-cold`);
 await evaluate('window.release("fail")');await until('document.querySelector(".request-status button")');
 await evaluate('window.mode="success";document.querySelector(".request-status button").click()');
 await until('document.querySelector("textarea")');
 await evaluate('document.querySelector("textarea").focus();window.typedNode=document.querySelector("textarea");void 0');
 await send('Input.insertText',{text:'Bonjour, je garde mon brouillon.'});
 await evaluate('window.mode="hold"');await click('Next');
 await until('document.body.textContent.includes("Updating")');
 assert.equal(await evaluate('document.querySelector("textarea")===window.typedNode'),true);
 await evaluate('window.release("fail")');await until('document.querySelector(".request-status button")');
 assert.equal(await evaluate('document.querySelector("textarea").value'),'Bonjour, je garde mon brouillon.');
 await screenshot(`practice-draft-${theme}-${width}-failed`);
 await click('Record yourself');await click('Start recording');
 await until('document.body.textContent.includes("Finish recording")');
 await new Promise(resolve=>setTimeout(resolve,250));await click('Finish recording');
 await until('document.querySelector(".recording-playback audio")');
 const recording=await evaluate('document.querySelector(".recording-playback audio").src');
 await evaluate('window.mode="hold"');await click('Next');
 await until('document.body.textContent.includes("Updating")');
 await evaluate('window.release("fail")');await until('document.querySelector(".request-status button")');
 assert.equal(await evaluate('document.querySelector(".recording-playback audio").src'),recording,'Recorded blob survives failed pagination');
 await screenshot(`practice-recording-${theme}-${width}-failed`);
 // Placement holds its selected final answer, rejects duplicate posts and retries the same payload.
 await evaluate('window.mode="hold";window.renderView("Placement")');await until('document.querySelectorAll(".mcq-options button").length');
 for(let i=0;i<10;i++){await evaluate('document.querySelector(".mcq-options button").click()');await delay();}
 await until('document.querySelector("[aria-busy=true]")');
 assert.equal(await evaluate('document.querySelectorAll(".mcq-options button:not(:disabled)").length'),0);
 await screenshot(`placement-${theme}-${width}-saving`);
 await evaluate('window.release("fail")');await until('document.querySelector("[role=alert]")');
 const last=await evaluate('JSON.stringify(window.posts.at(-1).body)');
 await evaluate('window.mode="success";document.querySelector(".request-status button").click()');await until('document.body.textContent.includes("Placement complete")');
 assert.equal(await evaluate('JSON.stringify(window.posts.at(-1).body)'),last);
}
// Real ten-second slow feedback; reduced motion keeps static shapes informative.
await evaluate('window.mode="hold";window.renderView("Learn")');await until('document.body.textContent.includes("taking longer")');
await screenshot('learn-dark-360-slow');await evaluate('window.release("empty")');await until('document.body.textContent.includes("No topics")');
assert.equal(await evaluate('Boolean(document.querySelector("[aria-busy=true]"))'),false);
await screenshot('learn-dark-360-empty');
await evaluate('window.fixtureFetch=window.fetch;window.fetch=(...args)=>window.offline?Promise.reject(new TypeError("Failed to fetch")):window.fixtureFetch(...args)');
for(const theme of ['light','dark'])for(const width of [1280,360]){
 await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width===360});
 for(const view of ['Today','Learn','Practice','Profile']){
  await evaluate(`window.theme='${theme}';window.mode='success';window.offline=true;window.renderView('${view}',true)`);
  await until('document.querySelector("[role=alert]")');
  assert.equal(await evaluate('Boolean(document.querySelector(".request-status button"))'),true);
  await screenshot(`${view.toLowerCase()}-${theme}-${width}-offline`);
  await evaluate('window.offline=false');
  for(let attempt=0;attempt<3;attempt++){await evaluate('document.querySelectorAll(".request-status button").forEach(button=>button.click())');await delay();}
  await until('!document.querySelector("[role=alert]")');
 }
}
await evaluate('window.fetch=window.fixtureFetch');
console.log('Loading browser: cold, cached, failed/retry, empty, real slow, reduced motion, typed/recorded work preservation and placement retry; light/dark × desktop/360px passed.');
socket.close();
