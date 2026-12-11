// Optional browser check: supply an installed Playwright module without adding a runtime dependency.
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
const page=await browser.newPage({viewport:{width:1280,height:1000}});
await page.addInitScript(()=>{sessionStorage.setItem('franco_auth_token','fixture');localStorage.setItem('franco_theme','light');});
let exam=null;let failAnswer=false;let recordingChunks=0;
const silence=Buffer.alloc(16044);silence.write('RIFF');silence.writeUInt32LE(16036,4);silence.write('WAVEfmt ',8);silence.writeUInt32LE(16,16);silence.writeUInt16LE(1,20);silence.writeUInt16LE(1,22);silence.writeUInt32LE(8000,24);silence.writeUInt32LE(16000,28);silence.writeUInt16LE(2,32);silence.writeUInt16LE(16,34);silence.write('data',36);silence.writeUInt32LE(16000,40);
await page.route('**/fixture.webm',route=>route.fulfill({status:200,contentType:'audio/wav',body:silence}));
const sections=[{key:'CO',label:'Compréhension orale',seconds:1200},{key:'CE',label:'Compréhension écrite',seconds:1800},{key:'PE',label:'Production écrite',seconds:1800},{key:'PREP',label:'Préparation de la production orale',seconds:600},{key:'PO',label:'Production orale',seconds:420}];
await page.route('**/api/**',async route=>{
 const path=new URL(route.request().url()).pathname;
 if(!path.startsWith('/api/'))return route.continue();
 let data={};
 if(path==='/api/me')data={user:{id:'fixture',name:'Camille',email:'fixture@example.test'},profile:{current_level:'A1'},skill_estimates:[],attempts:[],mistakes:[]};
 if(path==='/api/exam/sessions/latest')data=exam;
 if(path==='/api/exam/sessions' && route.request().method()==='POST'){exam={id:'fixture',level:'A1',variant:'france',identity:'DELF',sections,sectionIndex:0,oralTaskIndex:0,oralTaskCount:1,status:'ready',deadline:null,serverNow:Date.now(),tasks:{},answers:{}};data=exam;}
 if(path==='/api/exam/sessions/fixture/start'){exam.status='active';exam.serverNow=Date.now();exam.deadline=Date.now()+1200000;exam.tasks={CO:[{id:'co',prompt:'Écoutez le document puis choisissez la bonne réponse.',context:'Dans une gare en France.',instructions:'Deux écoutes maximum.',audioUrl:'/fixture.webm',order:1,count:1,choices:[{key:'a',label:'Le train part à neuf heures.'},{key:'b',label:'Le train part à dix heures.'}]}]};data=exam;}
 if(path==='/api/exam/sessions/fixture/finish'){
   exam.sectionIndex++;exam.status=exam.sectionIndex===5?'completed':'between_sections';exam.deadline=null;exam.tasks={};exam.serverNow=Date.now();data=exam;
 }
 if(path==='/api/exam/sessions/fixture/answer'){
   if(failAnswer)return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Connexion interrompue.'})});
   const payload=route.request().postDataJSON();exam.answers[payload.taskId]=payload.answer;data=exam;
 }
 if(path==='/api/exam/sessions/fixture/recording'){recordingChunks++;data=exam;}
 if(path==='/api/exam/sessions/fixture'){exam.serverNow=Date.now();data=exam;}
 await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:5188/app/mock-exam');
await page.getByText('Préparer votre examen').waitFor();
await page.screenshot({path:'docs/screenshots/fra-188/setup-light.png',fullPage:true});
await page.evaluate(()=>document.documentElement.setAttribute('data-theme','dark'));
await page.screenshot({path:'docs/screenshots/fra-188/setup-dark.png',fullPage:true});
await page.getByRole('button',{name:'Créer ma session'}).click();
await page.getByRole('button',{name:'Commencer l’épreuve'}).click();
await page.getByText('Temps restant :',{exact:false}).waitFor();
await page.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(b=>b.textContent.includes('Terminer définitivement')&&!b.disabled));
await page.screenshot({path:'docs/screenshots/fra-188/session-dark.png',fullPage:true});
await page.evaluate(()=>document.documentElement.setAttribute('data-theme','light'));
await page.screenshot({path:'docs/screenshots/fra-188/session-light.png',fullPage:true});
const text=await page.locator('body').innerText();
for(const english of ['Main navigation','Practice','Settings','Loading','Submit','Replay','Theme'])assert.equal(text.includes(english),false,english);
assert.equal(await page.locator('audio[controls]').count(),0);
assert.equal(await page.locator('main').count(),1); // the exam view sets lang="fr" on <html> (checked below)
assert.equal(await page.title(),'Franco — Examen blanc');
assert.equal(await page.locator('html').getAttribute('lang'),'fr');
await page.reload();await page.getByText('Temps restant :',{exact:false}).waitFor();
await page.setViewportSize({width:390,height:844});
await page.screenshot({path:'docs/screenshots/fra-188/session-mobile.png',fullPage:true});
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
assert.deepEqual(errors,[]);
// Written autosave, failure, explicit retry, then reload with stored responses.
await page.setViewportSize({width:1280,height:1000});
exam.sectionIndex=2;exam.deadline=Date.now()+1800000;exam.tasks={PE:[{id:'pe',prompt:'Écrivez un message à votre ami.',context:null,instructions:'Présentez votre projet.',audioUrl:null,order:1,count:1,choices:[]}]};
await page.reload();await page.getByRole('textbox',{name:'Votre réponse'}).waitFor();
await page.getByRole('textbox',{name:'Votre réponse'}).fill('Bonjour ! Nous partons demain.');
await page.waitForResponse(response=>response.url().endsWith('/answer')&&response.status()===200);
assert.equal(exam.answers.pe,'Bonjour ! Nous partons demain.');
failAnswer=true;
await page.getByRole('textbox',{name:'Votre réponse'}).fill('Bonjour ! Nous partons ce soir.');
await page.getByText('Réponse non enregistrée.',{exact:false}).waitFor();
failAnswer=false;
await Promise.all([page.waitForResponse(response=>response.url().endsWith('/answer')&&response.status()===200),page.getByRole('button',{name:'Enregistrer',exact:true}).click()]);
await page.screenshot({path:'docs/screenshots/fra-188/writing-light.png',fullPage:true});
await page.evaluate(()=>document.documentElement.setAttribute('data-theme','dark'));
await page.screenshot({path:'docs/screenshots/fra-188/writing-dark.png',fullPage:true});
await page.reload();assert.equal(await page.getByRole('textbox',{name:'Votre réponse'}).inputValue(),'Bonjour ! Nous partons ce soir.');
// Separate preparation state and clock.
exam.sectionIndex=3;exam.deadline=Date.now()+600000;exam.tasks={PREP:[{id:'prep',prompt:'Préparez votre présentation.',context:null,instructions:null,audioUrl:null,order:1,count:1,choices:[]}]};
await page.reload();await page.getByRole('button',{name:'Terminer la préparation'}).waitFor();
assert.equal(await page.getByRole('textbox').count(),0);
await page.screenshot({path:'docs/screenshots/fra-188/preparation-light.png',fullPage:true});
await page.evaluate(()=>document.documentElement.setAttribute('data-theme','dark'));
await page.screenshot({path:'docs/screenshots/fra-188/preparation-dark.png',fullPage:true});
// Microphone capture uses the browser's fake device. No external provider.
exam.sectionIndex=4;exam.deadline=Date.now()+420000;exam.tasks={PO:[{id:'po',prompt:'Présentez-vous en français.',context:null,instructions:null,audioUrl:null,order:1,count:1,choices:[]}]};
await page.context().grantPermissions(['microphone'],{origin:'http://127.0.0.1:5188'});
await page.reload();await page.getByRole('button',{name:'Enregistrer ma réponse orale'}).click();
await page.getByRole('button',{name:'Arrêter et enregistrer'}).waitFor();
await page.waitForResponse(response=>response.url().endsWith('/recording')&&response.status()===200);
await page.getByRole('button',{name:'Arrêter et enregistrer'}).click();
await page.getByRole('button',{name:'Enregistrer ma réponse orale'}).waitFor();
assert.ok(recordingChunks>0);
assert.equal(await page.getByRole('button',{name:'Terminer définitivement cette épreuve'}).isEnabled(),true);
await page.screenshot({path:'docs/screenshots/fra-188/speaking-light.png',fullPage:true});
await page.evaluate(()=>document.documentElement.setAttribute('data-theme','dark'));
await page.screenshot({path:'docs/screenshots/fra-188/speaking-dark.png',fullPage:true});
await page.getByRole('button',{name:'Terminer définitivement cette épreuve'}).click();
await page.getByText('Examen terminé',{exact:true}).waitFor();
await page.screenshot({path:'docs/screenshots/fra-188/completed-dark.png',fullPage:true});
await page.evaluate(()=>document.documentElement.setAttribute('data-theme','light'));
await page.screenshot({path:'docs/screenshots/fra-188/completed-light.png',fullPage:true});
assert.deepEqual(errors,[]);
console.log('Visual check passed: French setup/listening/writing/speaking, light/dark/mobile, reload, text autosave/failure/retry, microphone chunk upload, no English shell/native audio controls or page errors. API responses are fixtures.');
await browser.close();
