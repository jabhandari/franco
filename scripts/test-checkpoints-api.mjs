// FRA-257: the level checkpoint against real Postgres and the real API (CI
// Integration B): start, answer, finish; answer keys stay on the server;
// mastered topics are marked done without downgrading progress or
// scheduling reviews.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {Pool} from 'pg';
import {publicChoiceId} from '../server/checkpoints.js';
const url=process.env.TEST_DATABASE_URL;
if(!url || !['localhost','127.0.0.1'].includes(new URL(url).hostname)) throw new Error('TEST_DATABASE_URL must point to local PostgreSQL.');
const db=new Pool({connectionString:url});
const port=32000+Math.floor(Math.random()*10000), root=`http://127.0.0.1:${port}`;
const api=spawn(process.execPath,['server/index.js'],{env:{...process.env,DATABASE_URL:url,PORT:String(port),HOST:'127.0.0.1'},stdio:['ignore','pipe','pipe']});
let log='';api.stdout.on('data',c=>log+=c);api.stderr.on('data',c=>log+=c);
const id=`checkpoint-test-${randomUUID()}`;
const [learner,other]=['a','b'].map(n=>({id:`${id}-${n}`,token:randomUUID()}));
const LEVEL='C1', EMPTY='C2';
const topic=n=>`${id}-T${n}`, sub=(n,k)=>`${topic(n)}-${k}`;
// T1: 2 lessons, T2: 4 (3 questions), T3: 2, T4: a draft pack, T5: done already.
const sizes={1:2,2:4,3:2,4:1,5:2};
const choiceQ=(qid,right)=>({id:qid,prompt:`Pick ${qid}`,choices:[{id:'0',text:right},{id:'1',text:`${qid} wrong`},{id:'2',text:`${qid} other`}],correct_answers:['0'],feedback:{rule:`Rule ${qid}`}});
const typedQ=(qid,answer)=>({id:qid,prompt:`Write ${qid}`,correct_answers:[answer],feedback:{rule:`Rule ${qid}`}});
const lessonPack=n=>({topic_id:topic(n),recognition:[],guided_production:[],subtopic_lessons:Object.fromEntries(Array.from({length:sizes[n]},(_,i)=>[sub(n,i+1),{
  recognition:[choiceQ(`${topic(n)}-r${i+1}`,`Right ${n}.${i+1}`)],guided_production:i===0?[typedQ(`${topic(n)}-g`,'Je suis allée')]:[],
}]))});
async function call(path,{body,token=learner.token}={}) {
  const r=await fetch(root+path,{method:'POST',headers:{...(token?{authorization:`Bearer ${token}`}:{}),'content-type':'application/json'},body:JSON.stringify(body??{})});
  return {status:r.status,body:await r.json()};
}
const row=async(n,k)=>(await db.query('SELECT status,source,step_scores,completed_at,review_step,next_review_at FROM learner_subtopic_progress WHERE user_id=$1 AND topic_id=$2 AND subtopic_id=$3',[learner.id,topic(n),sub(n,k)])).rows[0];
try {
  let healthy=false;for(let i=0;i<150;i++){if(api.exitCode!==null)break;try{if((await fetch(root+'/api/health')).ok){healthy=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}assert(healthy,log);
  // Fresh boot created the table and the source column.
  assert.equal((await db.query("SELECT to_regclass('public.learner_checkpoints') AS name")).rows[0].name,'learner_checkpoints');
  assert.equal((await db.query("SELECT column_default FROM information_schema.columns WHERE table_name='learner_subtopic_progress' AND column_name='source'")).rows[0].column_default,"'lesson'::text");
  for(const level of [LEVEL,EMPTY]) assert.equal(Number((await db.query("SELECT count(*) FROM concepts WHERE level_code=$1 AND status='active'",[level])).rows[0].count),0,`the test needs ${level} to start empty`);
  for(const who of [learner,other]) {
    await db.query('INSERT INTO users(id,email,name,password_hash,password_salt,email_verified) VALUES($1,$2,$3,$4,$5,TRUE)',[who.id,`${who.id}@example.test`,'Checkpoint Test','unused','unused']);
    await db.query("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES($1,$2,$3,NOW()+INTERVAL '1 hour')",[randomUUID(),who.id,createHash('sha256').update(who.token).digest('hex')]);
  }
  for(const n of [1,2,3,4,5]) {
    await db.query("INSERT INTO concepts(id,slug,title,concept_type,level_code,list_order,metadata_json) VALUES($1,$1,$2,'grammar',$3,$4,$5)",[topic(n),`Topic ${n}`,LEVEL,n,{subtopics:Array.from({length:sizes[n]},(_,i)=>({subtopic_id:sub(n,i+1),title:`Lesson ${n}.${i+1}`}))}]);
    await db.query('INSERT INTO curriculum_lessons(topic_id,review_status,version,pack_json) VALUES($1,$2,1,$3)',[topic(n),n===4?'generated':'published',lessonPack(n)]);
  }
  // Progress before: T1-1 taken (with a review due later), T3-1 half done, T5 done.
  const due=new Date(Date.now()+3*86_400_000);
  await db.query(`INSERT INTO learner_subtopic_progress(user_id,topic_id,subtopic_id,status,completed_at,review_step,next_review_at,attempts,best_score) VALUES($1,$2,$3,'completed',NOW()-INTERVAL '2 days',1,$4,1,0.9)`,[learner.id,topic(1),sub(1,1),due]);
  await db.query(`INSERT INTO learner_subtopic_progress(user_id,topic_id,subtopic_id,status,step_scores) VALUES($1,$2,$3,'in_progress',$4)`,[learner.id,topic(3),sub(3,1),{learn:{correct:1,total:1}}]);
  for(const k of [1,2]) await db.query(`INSERT INTO learner_subtopic_progress(user_id,topic_id,subtopic_id,status,completed_at) VALUES($1,$2,$3,'completed',NOW())`,[learner.id,topic(5),sub(5,k)]);

  // Validation and authentication.
  assert.equal((await call('/api/me/checkpoints',{body:{level:LEVEL},token:null})).status,401);
  assert.equal((await call('/api/me/checkpoints',{body:{level:'D1'}})).status,400);
  const empty=await call('/api/me/checkpoints',{body:{level:EMPTY}});
  assert.equal(empty.status,409);assert.match(empty.body.error,/No C2 lessons/);
  assert.equal((await call('/api/me/checkpoints/nope/finish')).status,404);

  // Start: topic states, and questions without their answers.
  const started=await call('/api/me/checkpoints',{body:{level:'c1'}});
  assert.equal(started.status,201,JSON.stringify(started.body));
  const cp=started.body.checkpoint;
  assert.deepEqual([cp.level,cp.status,cp.minutes,cp.answered],[LEVEL,'active',15,0]);
  assert.deepEqual(started.body.topics.map(t=>[t.topic_id,t.state,t.questions]),[[topic(1),'checking',2],[topic(2),'checking',3],[topic(3),'checking',2],[topic(4),'not_checked',0],[topic(5),'already_done',0]]);
  const items=started.body.items;
  assert.equal(items.length,7);assert.equal(cp.total,7);
  assert.equal(JSON.stringify(started.body).includes('correct_answers'),false);
  assert.equal(JSON.stringify(started.body).includes('Je suis allée'),false,'typed answers stay on the server');
  assert.ok(items.filter(i=>i.kind==='choice').every(i=>i.choices.length===3 && i.choices.every(c=>!['0','1','2'].includes(c.id))));
  assert.deepEqual(items.map(i=>i.topic_id),[topic(1),topic(1),topic(2),topic(2),topic(2),topic(3),topic(3)]);
  // Answer keys, as only the server has them.
  const stored=(await db.query('SELECT choice_secret,items FROM learner_checkpoints WHERE id=$1',[cp.id])).rows[0];
  assert.ok(stored.choice_secret);
  const respond=(item,right)=>{
    const key=stored.items.find(entry=>entry.id===item.id);
    if(item.kind==='typed') return right?'je suis allee':'je suis allé';
    return publicChoiceId(stored.choice_secret,item.id,right?key.question.correct_answers[0]:'1');
  };
  const answer=(item,right,token)=>call(`/api/me/checkpoints/${cp.id}/answer`,{body:{item_id:item.id,response:respond(item,right)},token});

  // Answers: graded on the server, one per question.
  const firstChoice=items.find(i=>i.kind==='choice');
  assert.equal((await call(`/api/me/checkpoints/${cp.id}/answer`,{body:{item_id:firstChoice.id,response:'0'}})).status,400,'raw pack ids are not answers');
  assert.equal((await call(`/api/me/checkpoints/${cp.id}/answer`,{body:{item_id:items.find(i=>i.kind==='typed').id,response:'  '}})).status,400,'an empty typed answer is not an answer');
  assert.equal((await call(`/api/me/checkpoints/${cp.id}/answer`,{body:{item_id:'q99',response:'x'}})).status,404);
  assert.equal((await answer(firstChoice,true,other.token)).status,404,'another learner cannot answer');
  const typedItem=items.find(i=>i.topic_id===topic(1) && i.kind==='typed');
  let res=await answer(typedItem,true);
  assert.deepEqual([res.status,res.body.correct,res.body.accents_missed,res.body.answer,res.body.answered,res.body.total],[200,true,'Je suis allée','Je suis allée',1,7]);
  assert.match(res.body.rule,/^Rule /);
  res=await answer(typedItem,false);
  assert.deepEqual([res.body.correct,res.body.answered],[true,1],'a second answer returns the first grade');
  for(const item of items.filter(i=>i!==typedItem && [topic(1),topic(2)].includes(i.topic_id))) assert.equal((await answer(item,true)).body.correct,true);
  // T3: one right, one never answered (counts as not right).
  const [t3a,t3b]=items.filter(i=>i.topic_id===topic(3));
  res=await answer(t3a,true);assert.equal(res.body.answered,6);

  // Finish: T1 and T2 mastered, T3 not yet.
  assert.equal((await call(`/api/me/checkpoints/${cp.id}/finish`,{token:other.token})).status,404);
  const finished=await call(`/api/me/checkpoints/${cp.id}/finish`);
  assert.equal(finished.status,200,JSON.stringify(finished.body));
  const result=finished.body.result;
  assert.deepEqual(result.topics.map(t=>[t.topic_id,t.state,t.right,t.asked]),[[topic(1),'skipped',2,2],[topic(2),'skipped',3,3],[topic(3),'not_yet',1,2],[topic(4),'not_checked',0,0],[topic(5),'already_done',0,0]]);
  assert.deepEqual([result.asked,result.right,result.skipped,result.topics_done,result.topics_total,result.level],[7,6,2,3,5,LEVEL]);
  assert.ok(result.minutes>=1);
  assert.deepEqual(result.next,{level:LEVEL,topic_id:topic(3),topic_title:'Topic 3',subtopic_id:sub(3,1),title:'Lesson 3.1'});
  assert.equal(finished.body.checkpoint.status,'finished');
  // Mastered lessons are done, from the checkpoint, with no review scheduled.
  for(const [n,k] of [[1,2],[2,1],[2,2],[2,3],[2,4]]) {
    const r=await row(n,k);
    assert.deepEqual([r.status,r.source,r.review_step,r.next_review_at],['completed','checkpoint',0,null],`${n}-${k}`);
    assert.ok(r.completed_at);
  }
  // Never downgraded: the lesson taken keeps its source and review; T3 keeps its partial scores.
  const kept=await row(1,1);
  assert.deepEqual([kept.status,kept.source,kept.review_step,kept.next_review_at.getTime()],['completed','lesson',1,due.getTime()]);
  const partial=await row(3,1);
  assert.deepEqual([partial.status,partial.source,partial.step_scores],['in_progress','lesson',{learn:{correct:1,total:1}}]);
  assert.equal(await row(3,2),undefined);
  assert.equal(Number((await db.query('SELECT count(*) FROM learner_subtopic_progress WHERE topic_id=$1',[topic(4)])).rows[0].count),0);
  // Checkpoint completions add no lesson reviews.
  const reviews=await fetch(`${root}/api/me/learn/reviews?due=today`,{headers:{authorization:`Bearer ${learner.token}`}}).then(r=>r.json());
  assert.deepEqual(reviews.reviews,[]);
  // Finishing again returns the same outcome; answering after the end is refused.
  const again=await call(`/api/me/checkpoints/${cp.id}/finish`);
  assert.deepEqual([again.status,again.body.result],[200,result]);
  assert.equal((await answer(t3b,true)).status,409);

  // A new checkpoint skips what is done now; starting another abandons it.
  const second=await call('/api/me/checkpoints',{body:{level:LEVEL}});
  assert.deepEqual(second.body.topics.map(t=>t.state),['already_done','already_done','checking','not_checked','already_done']);
  const third=await call('/api/me/checkpoints',{body:{level:LEVEL}});
  assert.equal(third.status,201);
  assert.equal((await call(`/api/me/checkpoints/${second.body.checkpoint.id}/finish`)).status,409,'a replaced checkpoint cannot finish');
  // Concurrent starts leave one checkpoint in progress.
  const burst=await Promise.all([1,2,3].map(()=>call('/api/me/checkpoints',{body:{level:LEVEL}})));
  assert.ok(burst.every(r=>[201,409].includes(r.status)),JSON.stringify(burst.map(r=>r.status)));
  assert.equal(Number((await db.query("SELECT count(*) FROM learner_checkpoints WHERE user_id=$1 AND status='active'",[learner.id])).rows[0].count),1);

  // Taking a checkpoint-marked lesson makes it the learner's own, with reviews.
  const lesson=await fetch(`${root}/api/me/learn/progress`,{method:'POST',headers:{authorization:`Bearer ${learner.token}`,'content-type':'application/json'},body:JSON.stringify({topic_id:topic(2),subtopic_id:sub(2,1),status:'completed'})}).then(r=>r.json());
  assert.ok(lesson.progress.next_review_at);
  assert.equal((await row(2,1)).source,'lesson');
  // A level whose topics are all done says so.
  for(const n of [3]) for(const k of [1,2]) await db.query(`INSERT INTO learner_subtopic_progress(user_id,topic_id,subtopic_id,status) VALUES($1,$2,$3,'completed') ON CONFLICT (user_id,topic_id,subtopic_id) DO UPDATE SET status='completed'`,[learner.id,topic(n),sub(n,k)]);
  await db.query('UPDATE curriculum_lessons SET review_status=$2 WHERE topic_id=$1',[topic(4),'published']);
  await db.query(`INSERT INTO learner_subtopic_progress(user_id,topic_id,subtopic_id,status) VALUES($1,$2,$3,'completed')`,[learner.id,topic(4),sub(4,1)]);
  const allDone=await call('/api/me/checkpoints',{body:{level:LEVEL}});
  assert.equal(allDone.status,409);assert.match(allDone.body.error,/finished every C1 topic/);

  const rls=await db.query("SELECT relrowsecurity FROM pg_class WHERE oid='learner_checkpoints'::regclass");assert.equal(rls.rows[0].relrowsecurity,true);
  console.log('PASS Checkpoint API: fresh boot, validation, auth, hidden answer keys, server grading, one answer per question, mastery, no downgrade, no reviews, idempotent finish, replaced checkpoints, concurrent starts, lesson source, RLS');
} finally {
  api.kill();
  await db.query('DELETE FROM users WHERE id=ANY($1)',[[learner.id,other.id]]);
  const ids=[1,2,3,4,5].map(topic);
  await db.query('DELETE FROM curriculum_lessons WHERE topic_id=ANY($1)',[ids]);
  await db.query('DELETE FROM concepts WHERE id=ANY($1)',[ids]);
  await db.end();
}
