import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {Pool} from 'pg';
import {readFileSync} from 'node:fs';
import {localDayEnd} from '../shared/review-schedule.js';
const url=process.env.TEST_DATABASE_URL;
if(!url || !['localhost','127.0.0.1'].includes(new URL(url).hostname)) throw new Error('TEST_DATABASE_URL must point to local PostgreSQL.');
const db=new Pool({connectionString:url});
const port=32000+Math.floor(Math.random()*10000), root=`http://127.0.0.1:${port}`;
const api=spawn(process.execPath,['server/index.js'],{env:{...process.env,DATABASE_URL:url,PORT:String(port),HOST:'127.0.0.1'},stdio:['ignore','pipe','pipe']});
let log='';api.stdout.on('data',c=>log+=c);api.stderr.on('data',c=>log+=c);
const id=`learn-test-${randomUUID()}`,token=randomUUID(),other=randomUUID();
const topics=[`${id}-A1`,`${id}-A2`];
const reviewTopic=`${id}-R`;
async function call(path,body,auth=token) { const r=await fetch(root+path,{method:body?'POST':'GET',headers:{...(auth?{authorization:`Bearer ${auth}`} : {}),'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,body:await r.json()}; }
try {
 let healthy=false;for(let i=0;i<150;i++){if(api.exitCode!==null)break;try{if((await fetch(root+'/api/health')).ok){healthy=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}assert(healthy,log);
 // Fresh local DB boot must have created the new table.
 assert.equal((await db.query("SELECT to_regclass('public.learner_subtopic_progress') AS name")).rows[0].name,'learner_subtopic_progress');
 for(const [n,t] of [token,other].entries()) {
  const uid=id+n;await db.query('INSERT INTO users(id,email,name,password_hash,password_salt,email_verified) VALUES($1,$2,$3,$4,$5,TRUE)',[uid,uid+'@example.test','Learn Test','unused','unused']);
  await db.query("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES($1,$2,$3,NOW()+INTERVAL '1 hour')",[randomUUID(),uid,createHash('sha256').update(t).digest('hex')]);
 }
 for(const [i,topic] of topics.entries()) await db.query("INSERT INTO concepts(id,slug,title,concept_type,level_code,metadata_json) VALUES($1,$1,'Test','grammar',$2,$3)",[topic,i?'A2':'A1',{subtopics:[{subtopic_id:topic+'-1',title:'Real subtopic'}]}]);
 assert.deepEqual(await call('/api/me/learn/progress?level=A1'),{status:200,body:{level:'A1',subtopics:[]}});
 for(const path of ['/api/me/learn/progress','/api/me/learn/progress?level=no']) assert.equal((await call(path)).status,400);
 assert.equal((await call('/api/me/learn/progress?level=A1',null,null)).status,401);
 const input={topic_id:topics[0],subtopic_id:topics[0]+'-1',status:'in_progress'};
 assert.equal((await call('/api/me/learn/progress',input,null)).status,401);
 let saved=await call('/api/me/learn/progress',input);assert.equal(saved.status,200);assert.equal(saved.body.saved,true);assert.equal(saved.body.progress.status,'in_progress');
 let rows=(await call('/api/me/learn/progress?level=A1')).body.subtopics;assert.equal(rows[0].status,'in_progress');assert.ok(Date.parse(rows[0].updated_at));
 await call('/api/me/learn/progress',{...input,status:'completed'});await call('/api/me/learn/progress',input);
 assert.equal((await call('/api/me/learn/progress?level=A1')).body.subtopics[0].status,'completed');
 await Promise.all([call('/api/me/learn/progress',input),call('/api/me/learn/progress',{...input,status:'completed'})]);
 assert.equal((await call('/api/me/learn/progress?level=A1')).body.subtopics[0].status,'completed');
 await call('/api/me/learn/progress',{topic_id:topics[1],subtopic_id:topics[1]+'-1',status:'in_progress'});
 assert.equal((await call('/api/me/learn/progress?level=A1')).body.subtopics.length,1);assert.equal((await call('/api/me/learn/progress?level=A2')).body.subtopics[0].topic_id,topics[1]);
 assert.deepEqual((await call('/api/me/learn/progress?level=A1',null,other)).body.subtopics,[]);
 // FRA-252: level=all returns every level's rows for this learner only.
 const all=(await call('/api/me/learn/progress?level=all')).body;
 assert.equal(all.level,'all');assert.deepEqual(all.subtopics.map(r=>r.topic_id).sort(),[...topics].sort());
 assert.deepEqual((await call('/api/me/learn/progress?level=all',null,other)).body,{level:'all',subtopics:[]});
 assert.equal((await call('/api/me/learn/progress?level=all',null,null)).status,401);
 for(const invalid of [{...input,topic_id:'missing'},{...input,subtopic_id:topics[1]+'-1'},{...input,status:'bad'},{}]) assert.equal((await call('/api/me/learn/progress',invalid)).status,400);
 // FRA-247: step scores and the lesson review schedule.
 await db.query("INSERT INTO concepts(id,slug,title,concept_type,level_code,metadata_json) VALUES($1,$1,'Review topic','grammar','B1',$2)",[reviewTopic,{subtopics:[1,2,3,4].map(n=>({subtopic_id:`${reviewTopic}-${n}`,title:`Review subtopic ${n}`}))}]);
 const sub=n=>({topic_id:reviewTopic,subtopic_id:`${reviewTopic}-${n}`});
 const DAY=86_400_000;
 const dueIn=(row,days)=>{const gap=Date.parse(row.next_review_at)-Date.now()-days*DAY;assert.ok(Math.abs(gap)<120_000,`next_review_at ${row.next_review_at} is not ${days} days out`);};
 const makeDue=n=>db.query("UPDATE learner_subtopic_progress SET next_review_at=NOW()-INTERVAL '1 minute' WHERE topic_id=$1 AND subtopic_id=$2",[reviewTopic,sub(n).subtopic_id]);
 // A status-only client (today's Learn page) still works, and completion schedules review 1 a day out.
 assert.equal((await call('/api/me/learn/progress',{...sub(1),status:'in_progress'})).body.progress.next_review_at,null);
 let done=await call('/api/me/learn/progress',{...sub(1),status:'completed'});
 assert.equal(done.status,200);assert.deepEqual(done.body.review_days,[1,3,7,14,30]);assert.equal(done.body.reviewed,false);
 // FRA-256: the topic's lessons done, in lesson order.
 assert.deepEqual(done.body.topic_progress,{completed:[sub(1).subtopic_id],total:4});
 let progress=done.body.progress;assert.equal(progress.status,'completed');assert.equal(progress.attempts,1);assert.equal(progress.review_step,0);assert.ok(Date.parse(progress.completed_at));dueIn(progress,1);
 const firstCompletion=progress.completed_at;
 // Completing again before it is due is practice: the schedule stays.
 progress=(await call('/api/me/learn/progress',{...sub(1),status:'completed'})).body.progress;
 assert.equal(progress.attempts,2);assert.equal(progress.review_step,0);dueIn(progress,1);assert.equal(progress.completed_at,firstCompletion);
 // Each due review moves 3 -> 7 -> 14 -> 30, then nothing more is scheduled.
 for(const [step,days] of [[1,3],[2,7],[3,14],[4,30]]) {
  await makeDue(1);done=(await call('/api/me/learn/progress',{...sub(1),status:'completed'})).body;
  assert.equal(done.reviewed,true);assert.equal(done.progress.review_step,step);dueIn(done.progress,days);
 }
 await makeDue(1);done=(await call('/api/me/learn/progress',{...sub(1),status:'completed'})).body;
 assert.equal(done.progress.review_step,5);assert.equal(done.progress.next_review_at,null);
 done=(await call('/api/me/learn/progress',{...sub(1),status:'completed'})).body;
 assert.equal(done.reviewed,false);assert.equal(done.progress.review_step,5);assert.equal(done.progress.next_review_at,null);
 // An in_progress save never downgrades completion or moves the schedule.
 progress=(await call('/api/me/learn/progress',{...sub(1),status:'in_progress'})).body.progress;assert.equal(progress.status,'completed');assert.equal(progress.review_step,5);
 // Step scores: the latest attempt's scores are kept; best_score is the best share correct.
 done=(await call('/api/me/learn/progress',{...sub(2),status:'completed',step_scores:{quick_check:{correct:4,total:5},your_turn:{correct:1,total:1}}})).body;progress=done.progress;
 assert.deepEqual(done.topic_progress,{completed:[sub(1).subtopic_id,sub(2).subtopic_id],total:4});
 assert.deepEqual((await call('/api/me/learn/progress',{...sub(3),status:'in_progress'})).body.topic_progress.completed,[sub(1).subtopic_id,sub(2).subtopic_id]);
 assert.deepEqual(progress.step_scores,{quick_check:{correct:4,total:5},your_turn:{correct:1,total:1}});assert.ok(Math.abs(progress.best_score-5/6)<1e-6);
 progress=(await call('/api/me/learn/progress',{...sub(2),status:'completed',step_scores:{quick_check:{correct:1,total:5}}})).body.progress;
 assert.deepEqual(progress.step_scores,{quick_check:{correct:1,total:5}});assert.ok(Math.abs(progress.best_score-5/6)<1e-6);
 progress=(await call('/api/me/learn/progress',{...sub(2),status:'in_progress'})).body.progress;assert.deepEqual(progress.step_scores,{quick_check:{correct:1,total:5}});
 for(const step_scores of [[],'x',{'Quick check':{correct:1,total:1}},{quick_check:{correct:2,total:1}},{quick_check:{correct:1,total:0}},{quick_check:{correct:1.5,total:2}},{quick_check:{correct:1,total:1,extra:1}},Object.fromEntries(Array.from({length:13},(_,i)=>[`s${i}`,{correct:0,total:1}]))]) {
  const bad=await call('/api/me/learn/progress',{...sub(2),status:'completed',step_scores});assert.equal(bad.status,400,JSON.stringify(step_scores));assert.match(bad.body.error,/^step_scores/);
 }
 // A double submit of a due review counts once.
 await makeDue(2);await Promise.all([call('/api/me/learn/progress',{...sub(2),status:'completed'}),call('/api/me/learn/progress',{...sub(2),status:'completed'})]);
 assert.equal((await db.query('SELECT review_step FROM learner_subtopic_progress WHERE topic_id=$1 AND subtopic_id=$2',[reviewTopic,sub(2).subtopic_id])).rows[0].review_step,1);
 // The pack's review_due_policy drives the schedule when the topic has a lesson pack.
 await db.query("INSERT INTO curriculum_lessons(topic_id,review_status,version,pack_json) VALUES($1,'published',1,$2)",[reviewTopic,{review_due_policy:{initial_days:2,subsequent_days:[5]},subtopic_lessons:Object.fromEntries([1,2,3,4].map(n=>[sub(n).subtopic_id,{}]))}]);
 done=(await call('/api/me/learn/progress',{...sub(3),status:'completed'})).body;assert.deepEqual(done.review_days,[2,5]);dueIn(done.progress,2);
 await makeDue(3);dueIn((await call('/api/me/learn/progress',{...sub(3),status:'completed'})).body.progress,5);
 await makeDue(3);assert.equal((await call('/api/me/learn/progress',{...sub(3),status:'completed'})).body.progress.next_review_at,null);
 // A completion recorded before FRA-247 keeps its date and starts its schedule at the next completion.
 await db.query("INSERT INTO learner_subtopic_progress(user_id,topic_id,subtopic_id,status,updated_at) VALUES($1,$2,$3,'completed',NOW()-INTERVAL '40 days')",[id+'0',reviewTopic,sub(4).subtopic_id]);
 await db.query(readFileSync('supabase/migrations/20261208000000_lesson_reviews.sql','utf8'));
 const legacy=(await db.query('SELECT completed_at,updated_at,next_review_at FROM learner_subtopic_progress WHERE topic_id=$1 AND subtopic_id=$2',[reviewTopic,sub(4).subtopic_id])).rows[0];
 assert.equal(legacy.completed_at.getTime(),legacy.updated_at.getTime());assert.equal(legacy.next_review_at,null);
 // (This topic now has the 2-then-5-day pack policy.)
 progress=(await call('/api/me/learn/progress',{...sub(4),status:'completed'})).body.progress;dueIn(progress,2);assert.equal(Date.parse(progress.completed_at),legacy.completed_at.getTime());
 // GET progress carries the new fields.
 const b1=(await call('/api/me/learn/progress?level=B1')).body.subtopics;assert.equal(b1.length,4);assert.ok(b1.every(row=>'review_step' in row && 'next_review_at' in row && 'step_scores' in row));
 // Due lesson reviews: due by the end of today, soonest first, the learner's own only.
 await makeDue(2);await makeDue(4);
 let reviews=await call('/api/me/learn/reviews?due=today&tz=Europe/Paris');
 assert.equal(reviews.status,200);assert.equal(reviews.body.time_zone,'Europe/Paris');
 assert.deepEqual(reviews.body.reviews.map(r=>[r.subtopic_id,r.title,r.level,r.topic_title,r.review_number,r.reviews_total]),[[sub(2).subtopic_id,'Review subtopic 2','B1','Review topic',2,2],[sub(4).subtopic_id,'Review subtopic 4','B1','Review topic',1,2]]);
 assert.ok(reviews.body.reviews.every(r=>Date.parse(r.due_at)<=Date.now()));
 assert.equal((await call('/api/me/learn/reviews')).body.reviews.length,2);
 await db.query("UPDATE learner_subtopic_progress SET next_review_at=NOW()+INTERVAL '3 days' WHERE topic_id=$1 AND subtopic_id=$2",[reviewTopic,sub(4).subtopic_id]);
 assert.deepEqual((await call('/api/me/learn/reviews?due=today')).body.reviews.map(r=>r.subtopic_id),[sub(2).subtopic_id]);
 assert.deepEqual((await call('/api/me/learn/reviews?due=today',null,other)).body.reviews,[]);
 // A review due later today in the learner's zone is listed, and completing it today counts.
 const zone=['Pacific/Kiritimati','Asia/Tokyo','Europe/Paris','America/Toronto','Pacific/Pago_Pago'].find(tz=>localDayEnd(new Date(),tz)-Date.now()>15*60_000);
 await db.query('UPDATE learner_subtopic_progress SET next_review_at=$3 WHERE topic_id=$1 AND subtopic_id=$2',[reviewTopic,sub(2).subtopic_id,new Date(localDayEnd(new Date(),zone).getTime()-5*60_000)]);
 assert.ok((await call(`/api/me/learn/reviews?due=today&tz=${zone}`)).body.reviews.some(r=>r.subtopic_id===sub(2).subtopic_id));
 done=(await call('/api/me/learn/progress',{...sub(2),status:'completed',time_zone:zone})).body;
 assert.equal(done.reviewed,true);assert.equal(done.progress.review_step,2);
 assert.equal((await call('/api/me/learn/reviews?due=week')).status,400);
 assert.equal((await call('/api/me/learn/reviews?due=today',null,null)).status,401);
 // Scores saved mid-lesson count when the completion sends only a status.
 const partial={topic_id:topics[1],subtopic_id:topics[1]+'-1'};
 await call('/api/me/learn/progress',{...partial,status:'in_progress',step_scores:{quick_check:{correct:4,total:5}}});
 progress=(await call('/api/me/learn/progress',{...partial,status:'completed'})).body.progress;
 assert.ok(Math.abs(progress.best_score-0.8)<1e-6);assert.equal(progress.attempts,1);
 const rls=await db.query("SELECT relrowsecurity FROM pg_class WHERE oid='learner_subtopic_progress'::regclass");assert.equal(rls.rows[0].relrowsecurity,true);
 console.log('PASS Learn API: fresh boot, round-trip, timestamps, sticky/concurrent completion, validation, authentication, user isolation, level filtering, RLS; review schedule 1/3/7/14/30, pack policy, legacy completions, step scores, due reviews');
} finally {api.kill();await db.query('DELETE FROM users WHERE id=ANY($1)',[[id+'0',id+'1']]);await db.query('DELETE FROM curriculum_lessons WHERE topic_id=$1',[reviewTopic]);await db.query('DELETE FROM concepts WHERE id=ANY($1)',[[...topics,reviewTopic]]);await db.end();}
