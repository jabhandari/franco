// FRA-51: GET /api/me/mistakes against real Postgres and the real API
// (CI Integration B). Answers go through POST /api/me/attempts, so the deck
// reads the state the learning engine writes. Covers who is in the deck,
// counts by skill and topic, the skill filter, the last wrong answer, the
// accent filter, that a review moves an item as it normally would, and that
// a right answer in review brings the item back when it is due again.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {Pool} from 'pg';
const url=process.env.TEST_DATABASE_URL;
if(!url || !['localhost','127.0.0.1'].includes(new URL(url).hostname)) throw new Error('TEST_DATABASE_URL must point to local PostgreSQL.');
const db=new Pool({connectionString:url});
const port=32000+Math.floor(Math.random()*10000), root=`http://127.0.0.1:${port}`;
const api=spawn(process.execPath,['server/index.js'],{env:{...process.env,DATABASE_URL:url,PORT:String(port),HOST:'127.0.0.1'},stdio:['ignore','pipe','pipe']});
let log='';api.stdout.on('data',c=>log+=c);api.stderr.on('data',c=>log+=c);
const id=`mistakes-test-${randomUUID()}`;
const learner={id:`${id}-learner`,token:randomUUID()}, other={id:`${id}-other`,token:randomUUID()};
const source=`${id}-source`, topic=`${id}-topic`, oldTopic=`${id}-old-topic`;
const item=name=>`${id}-${name}`;
const items=[];
async function call(path,{body,token}={}) {
  const r=await fetch(root+path,{method:body?'POST':'GET',headers:{...(token?{authorization:`Bearer ${token}`}:{}),'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  return {status:r.status,body:await r.json()};
}
const accent=async variant=>assert.equal((await db.query('UPDATE learner_profiles SET dialect_variant=$1 WHERE user_id=$2',[variant,learner.id])).rowCount,1);
const mistakes=(query='')=>call(`/api/me/mistakes${query}`,{token:learner.token});
const answer=(itemId,response,who=learner)=>call('/api/me/attempts',{token:who.token,body:{item_kind:'content_item',item_id:itemId,response,timezone:'UTC'}});
async function content(name,{type='multiple_choice',status='published',tag=null,concept=false,response,mode}) {
  const itemId=item(name);items.push(itemId);
  await db.query("INSERT INTO content_items(id,source_id,external_id,item_type,status,cefr_level,cefr_method,exact_hash) VALUES($1,$2,$1,$3,$4,'B1','test',$1)",[itemId,source,type,status]);
  await db.query('INSERT INTO content_revisions(item_id,revision,prompt,response_json,evaluation_json) VALUES($1,1,$2,$3,$4)',[itemId,`Prompt ${name}`,response,{mode}]);
  if(tag) await db.query('INSERT INTO content_tags(item_id,tag_id) SELECT $1,id FROM tags WHERE slug=$2',[itemId,tag]);
  if(concept) await db.query('INSERT INTO content_concepts(item_id,concept_id,is_primary,weight) VALUES($1,$2,true,1)',[itemId,topic]);
  return itemId;
}
const choices={choices:[{id:'0',text:'finissions'},{id:'1',text:'finissons'},{id:'2',text:'finirons'}],answer:'0'};
try {
  let healthy=false;for(let i=0;i<150;i++){if(api.exitCode!==null)break;try{if((await fetch(root+'/api/health')).ok){healthy=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}assert(healthy,log);
  for(const who of [learner,other]) {
    await db.query('INSERT INTO users(id,email,name,password_hash,password_salt,email_verified) VALUES($1,$2,$3,$4,$5,TRUE)',[who.id,`${who.id}@example.test`,'Mistakes Test','unused','unused']);
    await db.query("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES($1,$2,$3,NOW()+INTERVAL '1 hour')",[randomUUID(),who.id,createHash('sha256').update(who.token).digest('hex')]);
    await db.query('INSERT INTO learner_profiles(user_id) VALUES($1) ON CONFLICT(user_id) DO NOTHING',[who.id]);
  }
  assert.equal((await call('/api/me/mistakes')).status,401);
  for(const slug of ['france','quebec']) await db.query('INSERT INTO tags(id,slug,label) VALUES($1,$2,$2) ON CONFLICT(slug) DO NOTHING',[createHash('sha256').update(`tag:${slug}`).digest('hex'),slug]);
  await db.query("INSERT INTO content_sources(id,name,url,license,attribution) VALUES($1,$1,'https://example.test','original','test')",[source]);
  await db.query("INSERT INTO concepts(id,slug,title,concept_type,level_code) VALUES($1,$1,'The subjunctive','grammar','B1')",[topic]);
  await db.query("INSERT INTO concepts(id,slug,title,concept_type,level_code,status) VALUES($1,$1,'Relative pronouns','grammar','B1','retired')",[oldTopic]);

  // A learner with no answers has an empty deck.
  let res=await mistakes();
  assert.equal(res.status,200,JSON.stringify(res.body));
  assert.deepEqual(res.body,{total:0,skills:['ecouter','lire','ecrire','parler'].map(skill=>({skill,count:0})),topics:[],items:[]});

  const firstMiss=await content('first-miss',{concept:true,response:choices,mode:'choice'});
  const lapsed=await content('lapsed',{response:choices,mode:'choice'});
  const order=await content('order',{type:'word_order',concept:true,response:{tokens:['Je','ne','sais','pas'],answer:'Je ne sais pas'},mode:'token_order'});
  const right=await content('right',{response:choices,mode:'choice'});
  const quebec=await content('quebec',{tag:'quebec',response:choices,mode:'choice'});
  const retired=await content('retired',{response:choices,mode:'choice'});
  // Tags to a retired concept never become a topic: My path cannot open it.
  // `lapsed` has only that tag; `order` falls back to its active one.
  await db.query('INSERT INTO content_concepts(item_id,concept_id,is_primary,weight) VALUES($1,$3,true,1),($2,$3,true,2)',[lapsed,order,oldTopic]);
  // A first-try miss: SM-2 records no lapse yet, but it is a mistake.
  assert.equal((await answer(firstMiss,'1')).body.correct,false);
  // Missed, then right, then missed again: two misses, the last one shown.
  assert.equal((await answer(lapsed,'2')).body.correct,false);
  assert.equal((await answer(lapsed,'0')).body.correct,true);
  assert.equal((await answer(lapsed,'1')).body.correct,false);
  assert.equal((await answer(order,['sais','Je','pas','ne'])).body.correct,false);
  // Answered right only: due later and never missed, so not in the deck.
  assert.equal((await answer(right,'0')).body.correct,true);
  await db.query("UPDATE learner_item_state SET due_at=NOW()-INTERVAL '1 minute' WHERE user_id=$1 AND item_id=$2",[learner.id,right]);
  // A Québec-only miss, out of a France learner's deck.
  assert.equal((await answer(quebec,'1')).body.correct,false);
  await accent('france');
  // A miss on an item taken offline since.
  assert.equal((await answer(retired,'1')).body.correct,false);
  await db.query("UPDATE content_items SET status='rejected' WHERE id=$1",[retired]);
  // Another learner's misses never show.
  assert.equal((await answer(firstMiss,'2',other)).body.correct,false);
  const state=(await db.query('SELECT item_id,lapses,last_result FROM learner_item_state WHERE user_id=$1 AND item_id=ANY($2) ORDER BY item_id',[learner.id,[firstMiss,lapsed]])).rows;
  assert.deepEqual(state.map(row=>[row.item_id,row.lapses,row.last_result]),[[firstMiss,0,'incorrect'],[lapsed,1,'incorrect']],'the first miss is no SM-2 lapse');

  res=await mistakes();
  assert.equal(res.status,200,JSON.stringify(res.body));
  let body=res.body;
  assert.equal(body.total,3);
  assert.deepEqual(body.skills,[{skill:'ecouter',count:0},{skill:'lire',count:2},{skill:'ecrire',count:1},{skill:'parler',count:0}]);
  assert.deepEqual(body.topics,[{slug:topic,title:'The subjunctive',level:'B1',count:2},{slug:null,title:null,level:null,count:1}]);
  assert.deepEqual(body.items.map(row=>row.entry.id).sort(),[firstMiss,lapsed,order].sort());
  const byId=Object.fromEntries(body.items.map(row=>[row.entry.id,row]));
  assert.equal(byId[firstMiss].missed_answer,'finissons','the chosen option, as words');
  assert.equal(byId[lapsed].missed_answer,'finissons','the latest miss');
  assert.equal(byId[order].missed_answer,'sais Je pas ne');
  assert.deepEqual(byId[firstMiss].topic,{slug:topic,title:'The subjunctive',level:'B1'});
  assert.equal(byId[lapsed].topic,null,'a retired concept is no topic');
  assert.deepEqual(byId[order].topic,{slug:topic,title:'The subjunctive',level:'B1'},'falls back to the active concept');
  assert.deepEqual([byId[firstMiss].skill,byId[order].skill],['lire','ecrire']);
  assert.equal(byId[firstMiss].last_result,'incorrect');
  assert.ok(Date.parse(byId[firstMiss].missed_at)<=Date.now());
  // Each entry is shaped as the session's are, so it renders the same.
  assert.equal(byId[firstMiss].entry.queue_kind,'review');
  assert.equal(byId[firstMiss].entry.choices.length,3);
  // Counts match the learner_item_state rows they come from.
  const rows=(await db.query(`SELECT COUNT(*)::int AS count FROM learner_item_state s JOIN content_items i ON i.id=s.item_id
    WHERE s.user_id=$1 AND s.due_at<=NOW() AND (s.lapses>0 OR s.last_result='incorrect' OR EXISTS (SELECT 1 FROM learning_attempts a WHERE a.user_id=s.user_id AND a.item_id=i.id AND a.correct=FALSE)) AND i.status='published' AND i.id<>$2`,[learner.id,quebec])).rows[0].count;
  assert.equal(body.total,rows);

  // The skill filter narrows the items; the counts stay whole.
  res=await mistakes('?skill=ecrire');
  assert.deepEqual(res.body.items.map(row=>row.entry.id),[order]);
  assert.equal(res.body.total,3);
  assert.equal((await mistakes('?skill=grammar')).status,400);
  assert.deepEqual((await mistakes('?limit=0')).body.items,[]);
  assert.equal((await mistakes('?limit=0')).body.total,3);
  assert.equal((await mistakes('?limit=101')).status,400);
  assert.equal((await mistakes('?limit=-1')).status,400);
  // Both accents: the Québec miss joins the deck.
  await accent('both');
  assert.equal((await mistakes()).body.total,4);
  await accent('france');

  // Reviewing updates state normally: right moves the item out until it is
  // due again; wrong keeps it in today's deck.
  assert.equal((await answer(firstMiss,'0')).body.correct,true);
  assert.equal((await answer(order,['ne','Je','pas','sais'])).body.correct,false);
  body=(await mistakes()).body;
  assert.deepEqual(body.items.map(row=>row.entry.id).sort(),[lapsed,order].sort());
  assert.equal(body.total,2);
  assert.equal(body.items.find(row=>row.entry.id===order).missed_answer,'ne Je pas sais','the newest miss replaces the old one');
  const next=(await db.query('SELECT due_at FROM learner_item_state WHERE user_id=$1 AND item_id=$2',[learner.id,firstMiss])).rows[0].due_at;
  assert.ok(next>new Date(),'a right answer schedules the item later');
  // Due again after that right answer: the first-try miss is still on record,
  // so the item comes back at the longer gap instead of leaving the deck.
  await db.query("UPDATE learner_item_state SET due_at=NOW()-INTERVAL '1 minute' WHERE user_id=$1 AND item_id=$2",[learner.id,firstMiss]);
  body=(await mistakes()).body;
  assert.equal(body.total,3);
  assert.deepEqual(body.items.map(row=>row.entry.id).sort(),[firstMiss,lapsed,order].sort());
  assert.equal(body.items.find(row=>row.entry.id===firstMiss).last_result,'correct');
  assert.equal(body.items.find(row=>row.entry.id===firstMiss).missed_answer,'finissons','the miss is still the note');
  console.log('PASS Mistakes API: deck membership, first-try misses, skill and topic counts, retired concepts, skill filter, last wrong answer, accent filter, review updates, due-again return, authentication');
} finally {
  api.kill();
  const ids=[learner.id,other.id];
  for(const table of ['learning_attempts','learner_activity_days','learner_item_state','learner_concept_mastery']) await db.query(`DELETE FROM ${table} WHERE user_id=ANY($1)`,[ids]);
  await db.query('DELETE FROM content_concepts WHERE item_id=ANY($1)',[items]);
  await db.query('DELETE FROM content_tags WHERE item_id=ANY($1)',[items]);
  await db.query('DELETE FROM content_revisions WHERE item_id=ANY($1)',[items]);
  await db.query('DELETE FROM content_items WHERE id=ANY($1)',[items]);
  await db.query('DELETE FROM content_sources WHERE id=$1',[source]);
  await db.query('DELETE FROM concepts WHERE id=ANY($1)',[[topic,oldTopic]]);
  await db.query('DELETE FROM sessions WHERE user_id=ANY($1)',[ids]);
  await db.query('DELETE FROM learner_profiles WHERE user_id=ANY($1)',[ids]);
  await db.query('DELETE FROM users WHERE id=ANY($1)',[ids]);
  await db.end();
}
