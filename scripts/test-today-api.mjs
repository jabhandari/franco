// FRA-251: GET /api/me/today against real Postgres and the real API
// (CI Integration B). Covers a new user with no data, everyday mode, exam
// mode with and without a date, authentication and the p95 latency target.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {Pool} from 'pg';
import {estimateSkill} from '../shared/practice-estimate.js';
const url=process.env.TEST_DATABASE_URL;
if(!url || !['localhost','127.0.0.1'].includes(new URL(url).hostname)) throw new Error('TEST_DATABASE_URL must point to local PostgreSQL.');
const db=new Pool({connectionString:url});
const port=32000+Math.floor(Math.random()*10000), root=`http://127.0.0.1:${port}`;
const api=spawn(process.execPath,['server/index.js'],{env:{...process.env,DATABASE_URL:url,PORT:String(port),HOST:'127.0.0.1'},stdio:['ignore','pipe','pipe']});
let log='';api.stdout.on('data',c=>log+=c);api.stderr.on('data',c=>log+=c);
const id=`today-test-${randomUUID()}`;
const users=['new','everyday','exam','undated'].map(name=>({name,id:`${id}-${name}`,token:randomUUID()}));
const [fresh,everyday,exam,undated]=users;
const topic=`${id}-T`, sub=n=>`${topic}-${n}`, draft=`${id}-D`;
const wordIds=[1,2,3,4,5].map(n=>`${id}-w${n}`);
const source=`${id}-source`, quebecItem=`${id}-quebec`;
const gradedItem=`${id}-b1-mc`, speakingItem=`${id}-b1-speak`;
const utcDate=(days=0)=>new Date(Date.now()+days*86_400_000).toISOString().slice(0,10);
async function call(path,{body,token}={}) {
  const r=await fetch(root+path,{method:body?'POST':'GET',headers:{...(token?{authorization:`Bearer ${token}`}:{}),'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  return {status:r.status,body:await r.json()};
}
const today=(who,tz='UTC')=>call(`/api/me/today?tz=${encodeURIComponent(tz)}`,{token:who.token});
async function attempt(who,{itemType,correct,minutesAgo=5,durationMs=60_000,attemptNumber=1,skillId=null,score=correct?1:0}) {
  await db.query(`INSERT INTO learning_attempts(id,user_id,item_id,item_kind,legacy_ref,item_type,skill_id,revision,response_json,evaluation_json,score,duration_ms,correct,attempt_number,created_at)
    VALUES($1,$2,NULL,'exercise',$3,$4,$5,1,'{}','{}',$6,$7,$8,$9,NOW()-make_interval(mins => $10))`,[randomUUID(),who.id,`${id}-legacy`,itemType,skillId,score,durationMs,correct,attemptNumber,minutesAgo]);
}
try {
  let healthy=false;for(let i=0;i<150;i++){if(api.exitCode!==null)break;try{if((await fetch(root+'/api/health')).ok){healthy=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}assert(healthy,log);
  for(const who of users) {
    await db.query('INSERT INTO users(id,email,name,first_name,password_hash,password_salt,email_verified) VALUES($1,$2,$3,$4,$5,$6,TRUE)',[who.id,`${who.id}@example.test`,'Today Test',who.name==='new'?null:'Lina','unused','unused']);
    await db.query("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES($1,$2,$3,NOW()+INTERVAL '1 hour')",[randomUUID(),who.id,createHash('sha256').update(who.token).digest('hex')]);
  }
  assert.equal((await call('/api/me/today')).status,401);

  // A new user with no data: every block is empty or null, nothing fails.
  let res=await today(fresh,'America/Toronto');
  assert.equal(res.status,200,JSON.stringify(res.body));
  let body=res.body;
  assert.equal(body.mode,'everyday');assert.equal(body.level,'A1');
  assert.equal(body.greeting.first_name,null);assert.equal(body.greeting.time_zone,'America/Toronto');assert.match(body.greeting.local_date,/^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(body.streak,{current:0,best:0,studied_today:false});
  assert.deepEqual([body.minutes.done,body.minutes.goal,body.minutes.goal_source],[0,10,'default']);
  assert.deepEqual(body.reviews,{due:0,items:0,lessons:0,next_lesson:null,link:'/app/session'});
  assert.equal(body.weakest_skill,null);assert.equal(body.exam,null);
  assert.equal(body.story?.id,'story-01','the first A1 story from the catalog');
  assert.ok(body.speak?.prompt);
  assert.deepEqual(body.unavailable,[]);
  // The conversation route shares the concept lookup with the speak block,
  // and the speak link's pick opens the same scenario there.
  const conversation=await call('/api/me/conversation-targets',{token:fresh.token});
  assert.equal(conversation.status,200);assert.equal(typeof conversation.body.scenario,'string');
  const pick=new URL(body.speak.link,'https://franco.test').searchParams.get('pick');
  assert.match(body.speak.link,/^\/app\/conversation\?pick=\d+$/);
  assert.equal((await call(`/api/me/conversation-targets?pick=${pick}`,{token:fresh.token})).body.scenario,body.speak.prompt);

  // Everyday mode: a C2 learner with a lesson in progress, a lesson review due, minutes and a streak.
  await db.query("INSERT INTO concepts(id,slug,title,concept_type,level_code,list_order,metadata_json) VALUES($1,$1,'Today topic','grammar','C2',1,$2)",
    [topic,{subtopics:[1,2,3].map(n=>({subtopic_id:sub(n),title:`Today subtopic ${n}`}))}]);
  await db.query("INSERT INTO curriculum_lessons(topic_id,review_status,version,pack_json) VALUES($1,'published',1,$2)",
    [topic,{subtopic_lessons:{[sub(1)]:{},[sub(2)]:{example_items:[{french:'Je voudrais un café.',english:'I would like a coffee.'}]}}}]);
  for(const [n,word] of wordIds.entries()) await db.query("INSERT INTO vocab_words(id,word,level,gloss,part_of_speech,example_fr,example_en,source) VALUES($1,$2,'C2','gloss','noun','Exemple.','Example.','test')",[word,`${id}-mot-${n}`]);
  assert.equal((await call('/api/me/profile',{token:everyday.token,body:{learning_goal:'everyday',goal_detail:'travel',daily_minutes:10}})).status,200);
  await db.query("UPDATE learner_profiles SET current_level='C2' WHERE user_id=$1",[everyday.id]);
  assert.equal((await call('/api/me/learn/progress',{token:everyday.token,body:{topic_id:topic,subtopic_id:sub(1),status:'completed'}})).status,200);
  await db.query("UPDATE learner_subtopic_progress SET next_review_at=NOW()-INTERVAL '1 minute' WHERE user_id=$1 AND subtopic_id=$2",[everyday.id,sub(1)]);
  assert.equal((await call('/api/me/learn/progress',{token:everyday.token,body:{topic_id:topic,subtopic_id:sub(2),status:'in_progress',step_scores:{learn:{correct:1,total:1},quick_check:{correct:2,total:3}}}})).status,200);
  // Newer in-progress rows Today can't open: a topic whose pack isn't
  // published, and a lesson the published pack doesn't carry yet.
  await db.query("INSERT INTO concepts(id,slug,title,concept_type,level_code,list_order,metadata_json) VALUES($1,$1,'Draft topic','grammar','C2',0,$2)",
    [draft,{subtopics:[{subtopic_id:`${draft}-1`,title:'Draft subtopic'}]}]);
  await db.query("INSERT INTO curriculum_lessons(topic_id,review_status,version,pack_json) VALUES($1,'generated',1,$2)",[draft,{subtopic_lessons:{[`${draft}-1`]:{}}}]);
  await db.query("INSERT INTO learner_subtopic_progress(user_id,topic_id,subtopic_id,status,updated_at) VALUES($1,$2,$3,'in_progress',NOW()+INTERVAL '1 minute'),($1,$4,$5,'in_progress',NOW()+INTERVAL '2 minutes')",
    [everyday.id,draft,`${draft}-1`,topic,sub(3)]);
  await attempt(everyday,{itemType:'reading',correct:true,durationMs:180_000});
  await attempt(everyday,{itemType:'reading',correct:false,durationMs:20*60_000});
  await attempt(everyday,{itemType:'reading',correct:true,durationMs:60_000,minutesAgo:3*24*60});
  await db.query("INSERT INTO learner_activity_days(user_id,activity_date,attempts_count,first_activity_at,last_activity_at) VALUES($1,$2,2,NOW(),NOW()),($1,$3,1,NOW(),NOW()) ON CONFLICT(user_id,activity_date) DO UPDATE SET attempts_count=EXCLUDED.attempts_count",[everyday.id,utcDate(),utcDate(-1)]);
  body=(await today(everyday)).body;
  assert.equal(body.mode,'everyday');assert.equal(body.level,'C2');assert.equal(body.greeting.first_name,'Lina');
  assert.deepEqual(body.streak,{current:2,best:2,studied_today:true});
  assert.deepEqual(body.minutes,{done:13,goal:10,goal_source:'profile',sources:{practice:{counted:true,attempts:2,minutes:13},words_of_day:{counted:false,answers:0}}},'today only, 20 minutes capped at 10');
  assert.deepEqual(body.continue,{state:'in_progress',topic_id:topic,subtopic_id:sub(2),level:'C2',topic_title:'Today topic',title:'Today subtopic 2',
    position:{index:2,total:3},remaining_minutes:4,phrase:{french:'Je voudrais un café.',english:'I would like a coffee.'},
    link:`/app/path?level=C2&topic=${encodeURIComponent(topic)}&subtopic=${encodeURIComponent(sub(2))}`});
  assert.deepEqual([body.reviews.lessons,body.reviews.items,body.reviews.due,body.reviews.next_lesson.subtopic_id],[1,0,1,sub(1)]);
  assert.equal(body.reviews.link,`/app/path?level=C2&topic=${encodeURIComponent(topic)}&subtopic=${encodeURIComponent(sub(1))}`,'a lesson review alone reopens the lesson');
  // Due reviews on unplayable lessons are never recommended: the draft
  // topic's pack is back in editorial review, and the published pack no
  // longer carries sub(3).
  await db.query("UPDATE learner_subtopic_progress SET status='completed',next_review_at=NOW()-INTERVAL '1 minute' WHERE user_id=$1 AND subtopic_id IN ($2,$3)",
    [everyday.id,`${draft}-1`,sub(3)]);
  body=(await today(everyday)).body;
  assert.deepEqual([body.reviews.lessons,body.reviews.items,body.reviews.due,body.reviews.next_lesson.subtopic_id],[1,0,1,sub(1)]);
  assert.equal(body.reviews.link,`/app/path?level=C2&topic=${encodeURIComponent(topic)}&subtopic=${encodeURIComponent(sub(1))}`,'an unplayable first row hides no playable review');
  // Item reviews count only in the learner's accent, as the session serves
  // them: a due Québec-only item stays out of a France learner's count, so
  // the review link still reopens the due lesson.
  await db.query("INSERT INTO content_sources(id,name,url,license,attribution) VALUES($1,$1,'https://example.test','original','test')",[source]);
  await db.query("INSERT INTO content_items(id,source_id,external_id,item_type,status,cefr_level,cefr_method,exact_hash) VALUES($1,$2,$1,'multiple_choice','published','C2','test',$1)",[quebecItem,source]);
  // A servable item (FRA-301): a current revision with two choices.
  await db.query(`INSERT INTO content_revisions(item_id,revision,prompt,response_json,evaluation_json) VALUES($1,1,'Question','{"choices":[{"id":"a","text":"A"},{"id":"b","text":"B"}],"answer":"a"}','{"mode":"choice"}')`,[quebecItem]);
  await db.query("INSERT INTO tags(id,slug,label) VALUES($1,'quebec','quebec') ON CONFLICT(slug) DO NOTHING",[createHash('sha256').update('tag:quebec').digest('hex')]);
  await db.query("INSERT INTO content_tags(item_id,tag_id) SELECT $1,id FROM tags WHERE slug='quebec'",[quebecItem]);
  await db.query("INSERT INTO learner_item_state(user_id,item_id,due_at) VALUES($1,$2,NOW()-INTERVAL '1 minute')",[everyday.id,quebecItem]);
  await db.query("UPDATE learner_profiles SET dialect_variant='france' WHERE user_id=$1",[everyday.id]);
  let accent=(await today(everyday)).body.reviews;
  assert.deepEqual([accent.items,accent.lessons,accent.due],[0,1,1],'another accent\'s item is not due here');
  assert.equal(accent.link,`/app/path?level=C2&topic=${encodeURIComponent(topic)}&subtopic=${encodeURIComponent(sub(1))}`);
  await db.query("UPDATE learner_profiles SET dialect_variant='both' WHERE user_id=$1",[everyday.id]);
  accent=(await today(everyday)).body.reviews;
  assert.deepEqual([accent.items,accent.lessons,accent.due,accent.link],[1,1,2,'/app/session'],'both accents: the item review comes first');
  await db.query('DELETE FROM learner_item_state WHERE user_id=$1',[everyday.id]);
  assert.equal(body.story.level,'C2');assert.equal(body.story.link,`/app/library?tab=stories&story=${body.story.id}`);
  assert.equal(body.words.words.length,5);assert.equal(body.words.completed,false);assert.equal(body.words.questions,undefined);
  assert.equal(body.exam,null);assert.equal(body.weakest_skill,null,'3 first tries is below the minimum sample');
  assert.deepEqual(body.plan.map(s=>[s.kind,s.minutes]),[['lesson',4],['words',3],['review',3]],'fills the 10-minute goal');
  assert.deepEqual(body.more.map(s=>s.kind),['story','speak']);
  assert.deepEqual(body.unavailable,[]);
  // With nothing playable in progress, the fallback skips the same lessons.
  await db.query("UPDATE learner_subtopic_progress SET status='completed' WHERE user_id=$1 AND subtopic_id=$2",[everyday.id,sub(2)]);
  const fallback=(await today(everyday)).body.continue;
  assert.ok(fallback===null||(fallback.topic_id!==draft&&fallback.subtopic_id!==sub(3)),JSON.stringify(fallback));
  await db.query("UPDATE learner_subtopic_progress SET status='in_progress' WHERE user_id=$1 AND subtopic_id=$2",[everyday.id,sub(2)]);
  // Words of the day stay frozen: the Today call and the words page agree.
  const page=await call('/api/me/words/today?tz=UTC',{token:everyday.token});
  assert.deepEqual(page.body.words.map(w=>w.id),body.words.words.map(w=>w.id));

  // Exam mode with a date 30 days out and a clear weakest skill.
  assert.equal((await call('/api/me/profile',{token:exam.token,body:{learning_goal:'exam',goal_detail:'tcf_canada',exam_window:'1_3m',exam_date:utcDate(30),target_score:7,daily_minutes:20}})).status,200);
  for(let i=0;i<8;i++) await attempt(exam,{itemType:'listening',correct:i<2,minutesAgo:2*24*60});
  for(let i=0;i<8;i++) await attempt(exam,{itemType:'multiple_choice',correct:i<6,minutesAgo:2*24*60});
  // Ungraded spoken repeats (correct, score NULL, as POST /api/attempts
  // records them) must not count toward accuracy: without the graded-only
  // filter they would report listening as 34/40 (85%) and hide that it is
  // the weakest skill at 2/8.
  for(let i=0;i<32;i++) await attempt(exam,{itemType:'listen_repeat',correct:true,score:null,minutesAgo:2*24*60});
  await attempt(exam,{itemType:'listening',correct:true,attemptNumber:2});
  await attempt(exam,{itemType:'listening',correct:false,minutesAgo:40*24*60});
  body=(await today(exam)).body;
  assert.equal(body.mode,'exam');
  assert.deepEqual(body.weakest_skill,{skill:'ecouter',label:'Listening',accuracy:0.25,attempts:8},'first tries in the last 30 days only, graded answers only');
  assert.deepEqual(body.plan[0],{kind:'drill',title:'Listening drill',minutes:10,link:'/app/practice?skill=ecouter'});
  assert.equal(body.plan.length,3);
  assert.deepEqual([body.exam.kind,body.exam.date,body.exam.days_left,body.exam.passed,body.exam.target_score,body.exam.target_scale],['tcf_canada',utcDate(30),30,false,7,'nclc']);
  // FRA-269: practice-grade estimates, one per skill; these attempts carry no content item, so no level to judge from yet.
  assert.equal(body.exam.estimates.basis,'tcf_canada');
  assert.deepEqual(body.exam.estimates.skills.map(s=>[s.skill,s.point,s.confidence]),[['ecouter',null,'low'],['lire',null,'low'],['ecrire',null,'low'],['parler',null,'low']]);
  assert.equal(body.exam.coming_up.skill,'ecrire','never-practised sections come first');
  assert.equal(body.exam.coming_up.last_practiced_at,null);
  assert.deepEqual(body.unavailable,[]);

  // Estimates count graded first tries on levelled items only: ten B1 reading
  // answers give a reading estimate; ten completed speaking prompts (correct,
  // score NULL, as POST /api/attempts records them) give none.
  for(const [item,type] of [[gradedItem,'multiple_choice'],[speakingItem,'speaking_prompt']]) await db.query("INSERT INTO content_items(id,source_id,external_id,item_type,status,cefr_level,cefr_method,exact_hash) VALUES($1,$2,$1,$3,'published','B1','test',$1)",[item,source,type]);
  for(let i=0;i<10;i++) for(const [item,type,score] of [[gradedItem,'multiple_choice',1],[speakingItem,'speaking_prompt',null]]) await db.query(`INSERT INTO learning_attempts(id,user_id,item_id,item_kind,item_type,revision,response_json,evaluation_json,score,duration_ms,correct,attempt_number,created_at)
    VALUES($1,$2,$3,'content_item',$4,1,'{}','{}',$5,60000,true,1,NOW()-INTERVAL '1 day')`,[randomUUID(),exam.id,item,type,score]);
  const estimates=Object.fromEntries((await today(exam)).body.exam.estimates.skills.map(s=>[s.skill,s]));
  assert.deepEqual([estimates.lire.point,estimates.lire.attempts],[estimateSkill('lire',{B1:{attempts:10,correct:10}}).point,10],'graded B1 reading answers make a reading estimate');
  assert.notEqual(estimates.lire.point,'below_4','B1 at 100% with nothing practised below it is not below NCLC 4');
  assert.deepEqual([estimates.parler.point,estimates.parler.attempts],[null,0],'completion-only speaking makes no estimate');

  // Exam mode before a date is set.
  assert.equal((await call('/api/me/profile',{token:undated.token,body:{learning_goal:'exam',goal_detail:'delf_dalf',exam_window:'none'}})).status,200);
  body=(await today(undated)).body;
  assert.equal(body.mode,'exam');
  assert.deepEqual([body.exam.kind,body.exam.date,body.exam.days_left,body.exam.passed,body.exam.target_scale],['delf_dalf',null,null,false,'cefr']);
  assert.deepEqual(body.plan[0],{kind:'drill',title:'Listening drill',minutes:10,link:'/app/practice?skill=ecouter'},'no history: start at the first section');
  assert.deepEqual(body.unavailable,[]);

  // Latency: p95 over 40 sequential calls for the learner with the most data.
  const times=[];
  for(let i=0;i<40;i++){const start=performance.now();assert.equal((await today(everyday)).status,200);times.push(performance.now()-start);}
  times.sort((a,b)=>a-b);
  const p95=times[Math.ceil(times.length*0.95)-1];
  console.log(`today p50 ${times[Math.floor(times.length/2)].toFixed(1)} ms, p95 ${p95.toFixed(1)} ms`);
  assert.ok(p95<300,`p95 ${p95.toFixed(1)} ms is over 300 ms`);
  console.log('PASS Today API: new user, everyday mode, exam mode, undated exam, frozen words, 30-day first-try window, graded-only skill accuracy, minutes cap, authentication, p95 < 300 ms');
} finally {
  api.kill();
  const ids=users.map(u=>u.id);
  for(const table of ['learning_attempts','learner_activity_days','word_practice_answers','daily_word_sets','user_word_history','learner_item_state']) await db.query(`DELETE FROM ${table} WHERE user_id=ANY($1)`,[ids]);
  await db.query('DELETE FROM content_tags WHERE item_id=$1',[quebecItem]);
  await db.query('DELETE FROM content_revisions WHERE item_id=ANY($1)',[[quebecItem,gradedItem,speakingItem]]);
  await db.query('DELETE FROM content_items WHERE id=ANY($1)',[[quebecItem,gradedItem,speakingItem]]);
  await db.query('DELETE FROM content_sources WHERE id=$1',[source]);
  await db.query('DELETE FROM users WHERE id=ANY($1)',[ids]);
  await db.query('DELETE FROM vocab_words WHERE id=ANY($1)',[wordIds]);
  await db.query('DELETE FROM curriculum_lessons WHERE topic_id=ANY($1)',[[topic,draft]]);
  await db.query('DELETE FROM concepts WHERE id=ANY($1)',[[topic,draft]]);
  await db.end();
}
