// FRA-248: exam relevance tags through the pipeline, against real Postgres
// and the real API (CI Integration B): import as pending_review, review with
// a content:review key, and only published tags reach /api/content/v1/concepts.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {Pool} from 'pg';
import {importExamTags} from '../server/exam-tags.js';
import {EXAM_TAG_IDS} from '../shared/exam-tags.js';
const url=process.env.TEST_DATABASE_URL;
if(!url || !['localhost','127.0.0.1'].includes(new URL(url).hostname)) throw new Error('TEST_DATABASE_URL must point to local PostgreSQL.');
const db=new Pool({connectionString:url});
const port=32000+Math.floor(Math.random()*10000), root=`http://127.0.0.1:${port}`;
const reviewKey=`exam-tags-review-${randomUUID()}`, writeKey=`exam-tags-write-${randomUUID()}`, writeKeyId=`exam-tags-write-${randomUUID()}`;
const sha=value=>createHash('sha256').update(value).digest('hex');
const api=spawn(process.execPath,['server/index.js'],{env:{...process.env,DATABASE_URL:url,PORT:String(port),HOST:'127.0.0.1',CONTENT_API_KEY:reviewKey,CONTENT_AI_REVIEW_ENABLED:'false'},stdio:['ignore','pipe','pipe']});
let log='';api.stdout.on('data',c=>log+=c);api.stderr.on('data',c=>log+=c);
// Real curriculum slugs (the concepts route only projects A1-01..C2-15).
// C2-13: published lesson; C2-14: lesson still in review; C2-15: no lesson.
const [T13,T14,T15]=['C2-13','C2-14','C2-15'];
const ids=[T13,T14,T15];
async function call(path,{method='GET',body,key=reviewKey}={}) {
  const r=await fetch(root+path,{method,headers:{...(key?{'x-api-key':key}:{}),'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
  return {status:r.status,body:await r.json()};
}
const review=(topic,body,key)=>call(`/api/content/v1/curriculum/exam-tags/${topic}/review`,{method:'POST',body,key});
const queue=async(status)=>{
  const r=await call(`/api/content/v1/curriculum/exam-tags/review${status?`?status=${status}`:''}`);
  assert.equal(r.status,200,JSON.stringify(r.body));
  return {...r,mine:r.body.topics.filter(t=>ids.includes(t.topic_id))};
};
const learnerTags=async()=>{
  const r=await call('/api/content/v1/concepts',{key:null});
  assert.equal(r.status,200);
  return Object.fromEntries(r.body.concepts.filter(c=>ids.includes(c.slug)).map(c=>[c.slug,c.metadata.exam_tags]));
};
async function file(entries) {
  const client=await db.connect();
  try {
    await client.query('BEGIN');
    const result=await importExamTags((sql,params)=>client.query(sql,params).then(r=>r.rows),entries);
    await client.query(result.conflicts.length?'ROLLBACK':'COMMIT');
    return result;
  } catch(error) {await client.query('ROLLBACK');throw error;} finally {client.release();}
}
const entry=(topic_id,exam_tags,version=1)=>({topic_id,version,exam_tags,rationale:`Why ${topic_id} v${version} serves ${exam_tags.join(', ') || 'no task'}.`});
try {
  let healthy=false;for(let i=0;i<150;i++){if(api.exitCode!==null)break;try{if((await fetch(root+'/api/health')).ok){healthy=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}assert(healthy,log);
  for(const name of ['curriculum_exam_tags','curriculum_exam_tag_reviews']) {
    assert.equal((await db.query('SELECT to_regclass($1) AS name',[`public.${name}`])).rows[0].name,name,'fresh boot creates the tables');
    assert.equal((await db.query('SELECT relrowsecurity FROM pg_class WHERE oid=$1::regclass',[name])).rows[0].relrowsecurity,true,`${name} has RLS`);
  }
  assert.equal(Number((await db.query('SELECT count(*) FROM concepts WHERE slug=ANY($1)',[ids])).rows[0].count),0,'the test needs C2-13..C2-15 free');
  for(const [n,slug] of ids.entries()) await db.query("INSERT INTO concepts(id,slug,title,concept_type,level_code,list_order,metadata_json) VALUES($1,$1,$2,'curriculum','C2',$3,$4)",[slug,`Topic ${slug}`,n,{}]);
  const pack={explanation:'Public lesson',recognition:[],guided_production:[],mastery:[]};
  await db.query("INSERT INTO curriculum_lessons(topic_id,review_status,version,pack_json) VALUES($1,'published',1,$2),($3,'generated',1,$2)",[T13,pack,T14]);
  await db.query('INSERT INTO content_api_keys(id,key_hash,name,scopes) VALUES($1,$2,$3,$4)',[writeKeyId,sha(writeKey),'exam-tags-test-write',['content:write']]);

  // Import: filed as pending_review, idempotent, and a silent edit is refused.
  const first=[entry(T13,['tcf_writing_t3','tef_writing_b','delf_writing']),entry(T14,['tcf_reading']),entry(T15,[])];
  assert.deepEqual(await file(first),{added:3,updated:0,unchanged:0,conflicts:[]});
  assert.deepEqual(await file(first),{added:0,updated:0,unchanged:3,conflicts:[]});
  const silent=await file([{...first[0],exam_tags:['tcf_reading']}]);
  assert.deepEqual(silent.conflicts,[`${T13}: changed without a version bump (filed version 1)`]);
  assert.deepEqual((await db.query('SELECT exam_tags FROM curriculum_exam_tags WHERE topic_id=$1',[T13])).rows[0].exam_tags,first[0].exam_tags,'nothing filed on conflict');
  assert.deepEqual((await file([entry(T14,['tcf_reading'],0)])).conflicts,[`${T14}: version 0 is older than the filed version 1`]);

  // The queue needs a content:review key.
  assert.equal((await call('/api/content/v1/curriculum/exam-tags/review',{key:null})).status,401);
  assert.equal((await call('/api/content/v1/curriculum/exam-tags/review',{key:writeKey})).status,401);
  assert.equal((await call('/api/content/v1/curriculum/exam-tags/review?status=done')).status,400);
  const pending=await queue('pending_review');
  assert.deepEqual(Object.keys(pending.body.vocabulary),EXAM_TAG_IDS);
  assert.deepEqual(pending.mine.map(t=>[t.topic_id,t.title,t.level,t.version,t.review_status,t.exam_tags,t.published_exam_tags]),[
    [T13,`Topic ${T13}`,'C2',1,'pending_review',first[0].exam_tags,null],[T14,`Topic ${T14}`,'C2',1,'pending_review',['tcf_reading'],null],[T15,`Topic ${T15}`,'C2',1,'pending_review',[],null],
  ]);
  assert.equal(pending.mine[0].rationale,first[0].rationale);
  // Pending tags never reach learners.
  assert.deepEqual(await learnerTags(),{[T13]:undefined,[T14]:undefined,[T15]:undefined});

  // Review: scope, input, unknown topic, stale version.
  const ok={action:'publish',version:1,reviewer:'Exam reviewer',note:'Argument topic: TCF task 3, TEF Section B, DELF writing.'};
  assert.equal((await review(T13,ok,null)).status,401);
  assert.equal((await review(T13,ok,writeKey)).status,401);
  for(const bad of [{...ok,action:'approve'},{...ok,version:'1'},{...ok,reviewer:' '},{...ok,note:''},{...ok,note:'x'.repeat(2001)}]) assert.equal((await review(T13,bad)).status,400,JSON.stringify(bad));
  assert.equal((await review('C2-99',ok)).status,404);
  assert.equal((await review(T13,{...ok,version:2})).status,409);

  // Publish two (one with no tags), return one with a note.
  const published=await review(T13,ok);
  assert.equal(published.status,200,JSON.stringify(published.body));
  assert.deepEqual(published.body,{topic_id:T13,version:1,review_status:'published',exam_tags:first[0].exam_tags,published_exam_tags:first[0].exam_tags,published_version:1});
  assert.equal((await review(T15,{...ok,note:'Self-editing serves no single exam task.'})).status,200);
  const returned=await review(T14,{...ok,action:'return',note:'Add tcf_writing_t3: literary analysis feeds argued writing.'});
  assert.equal(returned.status,200);
  assert.deepEqual([returned.body.review_status,returned.body.published_exam_tags],['revision_needed',null]);
  assert.equal((await review(T13,ok)).status,409,'already published');
  assert.equal((await review(T14,ok)).status,409,'returned tags need a new version');
  assert.deepEqual(await learnerTags(),{[T13]:first[0].exam_tags,[T14]:undefined,[T15]:[]},'published tags reach learners, an empty list included, with or without a published lesson');
  assert.deepEqual((await queue('published')).mine.map(t=>t.topic_id),[T13,T15]);

  // A new version waits for review while the published one stays live.
  const second=[entry(T13,['tcf_writing_t3','tef_writing_b'],2),entry(T14,['tcf_reading','tcf_writing_t3'],2),first[2]];
  assert.deepEqual(await file(second),{added:0,updated:2,unchanged:1,conflicts:[]});
  const after=await queue();
  assert.deepEqual(after.mine.map(t=>[t.topic_id,t.version,t.review_status,t.published_version]),[[T13,2,'pending_review',1],[T14,2,'pending_review',null],[T15,1,'published',1]]);
  assert.deepEqual((await learnerTags())[T13],first[0].exam_tags,'v1 stays live');
  assert.equal((await review(T13,ok)).status,409,'v1 is stale');
  assert.equal((await review(T13,{...ok,version:2})).status,200);
  assert.equal((await review(T14,{...ok,version:2})).status,200);
  assert.deepEqual(await learnerTags(),{[T13]:second[0].exam_tags,[T14]:second[1].exam_tags,[T15]:[]});

  // The review log: every action, the tags it judged, the key that made it.
  const logRows=(await db.query('SELECT topic_id,version,action,exam_tags,reviewer,note,key_id FROM curriculum_exam_tag_reviews WHERE topic_id=ANY($1) ORDER BY created_at,topic_id',[ids])).rows;
  assert.deepEqual(logRows.map(r=>[r.topic_id,r.version,r.action,r.exam_tags]),[
    [T13,1,'publish',first[0].exam_tags],[T15,1,'publish',[]],[T14,1,'return',['tcf_reading']],[T13,2,'publish',second[0].exam_tags],[T14,2,'publish',second[1].exam_tags],
  ]);
  assert(logRows.every(r=>r.key_id===sha(reviewKey) && r.reviewer==='Exam reviewer' && r.note.length>0));
  console.log('PASS Exam tags API: fresh boot, RLS, import as pending_review, idempotent re-import, no silent edits, review scope, input checks, stale versions, publish and return, only published tags reach learners, new versions wait while the old stay live, review log');
} finally {
  api.kill();
  await db.query('DELETE FROM curriculum_lessons WHERE topic_id=ANY($1)',[ids]);
  await db.query('DELETE FROM concepts WHERE id=ANY($1)',[ids]);
  await db.query('DELETE FROM content_api_keys WHERE id=$1 OR key_hash=$2',[writeKeyId,sha(reviewKey)]);
  await db.end();
}
