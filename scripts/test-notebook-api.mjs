// FRA-263: /api/me/notebook against real Postgres and the real API (CI
// Integration B). Covers save and list, re-saving in another letter case,
// importing the same local notebook twice (no duplicates), an older import
// never overwriting a newer save, validation, and ownership: a learner can
// neither read nor delete another learner's entries.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {Pool} from 'pg';
import {hashPassword} from '../server/passwords.js';
const url=process.env.TEST_DATABASE_URL;
if(!url || !['localhost','127.0.0.1'].includes(new URL(url).hostname)) throw new Error('TEST_DATABASE_URL must point to local PostgreSQL.');
const db=new Pool({connectionString:url});
const port=32000+Math.floor(Math.random()*10000), root=`http://127.0.0.1:${port}`;
const api=spawn(process.execPath,['server/index.js'],{env:{...process.env,DATABASE_URL:url,PORT:String(port),HOST:'127.0.0.1'},stdio:['ignore','pipe','pipe']});
let log='';api.stdout.on('data',c=>log+=c);api.stderr.on('data',c=>log+=c);
const id=`notebook-test-${randomUUID()}`;
const ana={id:`${id}-ana`,token:randomUUID()}, ben={id:`${id}-ben`,token:randomUUID()};
const ids=[ana.id,ben.id];
async function call(path,{body,token,method}={}) {
  const r=await fetch(root+path,{method:method??(body?'POST':'GET'),headers:{...(token?{authorization:`Bearer ${token}`}:{}),'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  return {status:r.status,body:await r.json()};
}
const list=who=>call('/api/me/notebook',{token:who.token});
const save=(who,entries)=>call('/api/me/notebook',{token:who.token,body:{entries}});
const remove=(who,entryId)=>call(`/api/me/notebook/${encodeURIComponent(entryId)}`,{token:who.token,method:'DELETE'});
async function addUser(who) {
  const p=hashPassword(randomUUID());
  await db.query('INSERT INTO users(id,email,name,password_hash,password_salt,email_verified) VALUES($1,$2,$3,$4,$5,TRUE)',[who.id,`${who.id}@example.test`,'Notebook Test',p.hash,p.salt]);
  await db.query("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES($1,$2,$3,NOW()+INTERVAL '1 hour')",[randomUUID(),who.id,createHash('sha256').update(who.token).digest('hex')]);
}
const bonjour={text:'bonjour',translation:'hello',source:'fr',target:'en'};
// A browser's local notebook, as useNotebook kept it before FRA-263.
const local=[
  {id:'local-1',text:'au revoir',translation:'goodbye',source:'fr',target:'en',saved_at:'2026-11-02T10:00:00.000Z'},
  {id:'local-2',text:'the train',translation:'le train',source:'en',target:'fr',saved_at:'2026-11-01T09:00:00.000Z'},
  {id:'local-3',text:'Bonjour',translation:'good morning',source:'fr',target:'en',saved_at:'2026-10-01T08:00:00.000Z'},
];
try {
  let healthy=false;for(let i=0;i<150;i++){if(api.exitCode!==null)break;try{if((await fetch(root+'/api/health')).ok){healthy=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}assert(healthy,log);
  await addUser(ana);await addUser(ben);

  // A session is required.
  assert.equal((await call('/api/me/notebook')).status,401);
  assert.equal((await call('/api/me/notebook',{body:{entries:[bonjour]}})).status,401);
  assert.equal((await call('/api/me/notebook/anything',{method:'DELETE'})).status,401);

  // Empty to start; a live save is stamped by the server.
  assert.deepEqual((await list(ana)).body,{entries:[]});
  let res=await save(ana,[bonjour]);
  assert.equal(res.status,200);
  assert.equal(res.body.entries.length,1);
  const first=res.body.entries[0];
  assert.deepEqual([first.text,first.translation,first.source,first.target],['bonjour','hello','fr','en']);
  assert.ok(first.id && Math.abs(Date.parse(first.saved_at)-Date.now())<60000,'saved now');

  // Saving the same phrase in another case updates the row, keeping its id.
  res=await save(ana,[{...bonjour,text:'BONJOUR',translation:'hi'}]);
  assert.deepEqual([res.body.entries[0].id,res.body.entries[0].text,res.body.entries[0].translation],[first.id,'BONJOUR','hi']);
  assert.equal((await list(ana)).body.entries.length,1);

  // Importing a local notebook: older copies never overwrite a newer save,
  // and running the same import again adds nothing.
  res=await save(ana,local);
  assert.equal(res.status,200);
  assert.equal(res.body.entries.length,3,'one stored row per imported entry');
  assert.equal(res.body.entries[2].translation,'hi','an older local "Bonjour" keeps the newer server row');
  const once=(await list(ana)).body.entries;
  assert.equal(once.length,3);
  assert.deepEqual(once.map(row=>row.text),['BONJOUR','au revoir','the train'],'newest first');
  assert.equal(once[1].saved_at,'2026-11-02T10:00:00.000Z','an import keeps when it was saved');
  assert.ok(!once.some(row=>row.id.startsWith('local-')),'the server assigns ids');
  await save(ana,local);
  const twice=(await list(ana)).body.entries;
  assert.deepEqual(twice,once,'importing twice creates no duplicates and changes nothing');
  const count=(await db.query('SELECT count(*)::int AS n FROM learner_notebook_entries WHERE user_id=$1',[ana.id])).rows[0].n;
  assert.equal(count,3);

  // A future saved_at is clamped to now.
  res=await save(ana,[{text:'demain',translation:'tomorrow',source:'fr',target:'en',saved_at:'2099-01-01T00:00:00Z'}]);
  assert.ok(Date.parse(res.body.entries[0].saved_at)<=Date.now()+1000,'no entries pinned to the future');

  // Validation.
  for(const [entries,message] of [
    [[],/1 to 500/],
    [[{...bonjour,text:'   '}],/text must be 1 to 240/],
    [[{...bonjour,text:'x'.repeat(241)}],/text must be 1 to 240/],
    [[{...bonjour,translation:''}],/translation must be 1 to 1200/],
    [[{...bonjour,target:'fr'}],/one of each/],
    [[{...bonjour,source:'de'}],/one of each/],
    [[bonjour,{...bonjour,saved_at:'yesterday'}],/Entry 2: Entry saved_at must be an ISO date-time/],
    [Array.from({length:501},()=>bonjour),/1 to 500/],
  ]) {
    res=await save(ana,entries);
    assert.equal(res.status,400,JSON.stringify(res.body));
    assert.equal(res.body.code,'invalid_notebook_entry');
    assert.match(res.body.error,message);
  }
  assert.equal((await call('/api/me/notebook',{token:ana.token,body:{entries:'bonjour'}})).status,400);

  // Ownership: Ben sees only his own entries and cannot delete Ana's.
  await save(ben,[{text:'merci',translation:'thank you',source:'fr',target:'en'}]);
  const bens=(await list(ben)).body.entries;
  assert.deepEqual(bens.map(row=>row.text),['merci']);
  const anas=(await list(ana)).body.entries;
  assert.ok(!anas.some(row=>row.text==='merci'));
  res=await remove(ben,anas[0].id);
  assert.equal(res.status,404,'another learner\'s entry reads as missing');
  assert.equal((await list(ana)).body.entries.length,anas.length,'and stays');

  // Saving the same phrase as Ana does not touch her row.
  await save(ben,[{...bonjour,translation:'salut'}]);
  assert.equal((await list(ana)).body.entries.find(row=>row.text==='BONJOUR').translation,'hi');

  // Ana deletes her own entry; a second delete is a 404.
  res=await remove(ana,anas[0].id);
  assert.deepEqual([res.status,res.body.deleted],[200,anas[0].id]);
  assert.equal((await list(ana)).body.entries.length,anas.length-1);
  assert.equal((await remove(ana,anas[0].id)).status,404);
  assert.equal((await remove(ana,'')).status,404);

  // Deleting the account removes the notebook.
  await db.query('DELETE FROM users WHERE id=$1',[ben.id]);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM learner_notebook_entries WHERE user_id=$1',[ben.id])).rows[0].n,0);

  console.log('PASS Notebook API: save and list, case-insensitive upsert, import twice without duplicates, newer save kept, validation 400, ownership (no cross-learner read or delete), cascade on account delete');
} finally {
  api.kill();
  await db.query('DELETE FROM users WHERE id=ANY($1)',[ids]);
  await db.end();
}
