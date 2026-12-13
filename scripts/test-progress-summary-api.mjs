// FRA-258: GET /api/me/progress/summary against real Postgres and the real
// API (CI Integration B). A learner with more than 1,000 attempts over four
// months: every total matches a direct SQL count, for each range, in the
// learner's time zone. Also: a new learner, input checks, authentication,
// the deprecated raw route and the p95 latency target.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {Pool} from 'pg';
import {LEARNING_SKILL_ITEM_TYPES} from '../shared/learning-skills.js';
const url=process.env.TEST_DATABASE_URL;
if(!url || !['localhost','127.0.0.1'].includes(new URL(url).hostname)) throw new Error('TEST_DATABASE_URL must point to local PostgreSQL.');
const db=new Pool({connectionString:url});
const port=32000+Math.floor(Math.random()*10000), root=`http://127.0.0.1:${port}`;
const api=spawn(process.execPath,['server/index.js'],{env:{...process.env,DATABASE_URL:url,PORT:String(port),HOST:'127.0.0.1'},stdio:['ignore','pipe','pipe']});
let log='';api.stdout.on('data',c=>log+=c);api.stderr.on('data',c=>log+=c);
const id=`summary-test-${randomUUID()}`;
const users=['new','busy','other'].map(name=>({name,id:`${id}-${name}`,token:randomUUID()}));
const [fresh,busy,other]=users;
const sourceId=`${id}-src`, item=n=>`${id}-item-${n}`, grammar=`${id}-grammar`;
// Curriculum slugs at C1 (the test needs them free): two with lessons, one without.
const [T13,T14,T15]=['C1-13','C1-14','C1-15'];
const zone='America/Toronto', ATTEMPTS=1300, STEP_MINUTES=137;
async function call(path,token) {
  const r=await fetch(root+path,{headers:token?{authorization:`Bearer ${token}`}:{}});
  return {status:r.status,headers:r.headers,body:await r.json()};
}
const summary=(who,range,tz=zone)=>call(`/api/me/progress/summary?${new URLSearchParams({...(range?{range}:{}),tz})}`,who.token);
const one=async(sql,params)=>(await db.query(sql,params)).rows[0];
// The range's first instant, computed independently of the server: local
// midnight `days-1` days before today in the learner's zone.
const bound=days=>days===null?"'-infinity'::timestamptz":`((date_trunc('day', NOW() AT TIME ZONE '${zone}') - INTERVAL '${days-1} days') AT TIME ZONE '${zone}')`;
const RANGES={'7d':7,'12w':84,all:null};
try {
  let healthy=false;for(let i=0;i<150;i++){if(api.exitCode!==null)break;try{if((await fetch(root+'/api/health')).ok){healthy=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}assert(healthy,log);
  assert.equal(Number((await one('SELECT count(*) FROM concepts WHERE slug=ANY($1)',[[T13,T14,T15]])).count),0,'the test needs C1-13..C1-15 free');
  for(const who of users) {
    await db.query('INSERT INTO users(id,email,name,first_name,password_hash,password_salt,email_verified) VALUES($1,$2,$3,$4,$5,$6,TRUE)',[who.id,`${who.id}@example.test`,'Summary Test','Lina','unused','unused']);
    await db.query("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES($1,$2,$3,NOW()+INTERVAL '1 hour')",[randomUUID(),who.id,createHash('sha256').update(who.token).digest('hex')]);
  }
  await db.query("INSERT INTO learner_profiles(user_id,current_level) VALUES($1,'C1')",[busy.id]);

  // Content: four items (one still in review) and a practice concept on item 1.
  await db.query('INSERT INTO content_sources(id,name,url,license,attribution) VALUES($1,$1,$2,$3,$4)',[sourceId,'https://example.test','test','test']);
  for(const [n,status] of [[1,'published'],[2,'published'],[3,'pending_review'],[4,'published']]) {
    await db.query("INSERT INTO content_items(id,source_id,external_id,item_type,status,cefr_level,cefr_method,exact_hash) VALUES($1,$2,$1,'multiple_choice',$3,'C1','human',$1)",[item(n),sourceId,status]);
    // Servable items (FRA-301): two choices, so due counts include them.
    await db.query(`INSERT INTO content_revisions(item_id,revision,prompt,response_json,evaluation_json) VALUES($1,1,'Question','{"choices":[{"id":"a","text":"A"},{"id":"b","text":"B"}],"answer":"a"}','{"mode":"choice"}')`,[item(n)]);
  }
  await db.query("INSERT INTO concepts(id,slug,title,concept_type,level_code,metadata_json) VALUES($1,$1,'Relative pronouns','grammar','C1','{}')",[grammar]);
  await db.query('INSERT INTO content_concepts(item_id,concept_id) VALUES($1,$2)',[item(1),grammar]);
  const subs=n=>({subtopics:Array.from({length:n},(_,i)=>({subtopic_id:`s${i+1}`,title:`Lesson ${i+1}`}))});
  for(const [n,[slug,count]] of [[T13,2],[T14,1],[T15,0]].entries()) await db.query("INSERT INTO concepts(id,slug,title,concept_type,level_code,list_order,metadata_json) VALUES($1,$1,$2,'curriculum','C1',$3,$4)",[slug,`Topic ${slug}`,n,subs(count)]);

  // 1,300 attempts, one every 137 minutes back from now (about 124 days):
  // every fourth on item 1, the rest legacy exercises of mixed types; some
  // retries, some with no result, a recorded skill on free text. Some are
  // ungraded completions (correct, score NULL), as the attempts API stores
  // speaking prompts, spoken repeats and free text: activity, not accuracy.
  await db.query(`INSERT INTO learning_attempts(id,user_id,item_id,item_kind,legacy_ref,item_type,skill_id,revision,response_json,evaluation_json,correct,score,attempt_number,created_at)
    SELECT $1||'-a'||g, $2,
      CASE WHEN g%4=0 THEN $3 END, CASE WHEN g%4=0 THEN 'content_item' ELSE 'exercise' END, CASE WHEN g%4=0 THEN NULL ELSE $1||'-legacy' END,
      CASE WHEN g%4=0 THEN 'multiple_choice' ELSE (ARRAY['listening','free_text','listen_repeat','word_order','reading',NULL])[1+g%6] END,
      CASE WHEN g%4<>0 AND g%6=1 THEN (ARRAY['parler','ecrire'])[1+g%2] END,
      1,'{}','{}', CASE WHEN g%50=7 THEN NULL WHEN g%5=2 THEN TRUE ELSE (g*7)%10<6 END,
      CASE WHEN g%50=7 OR g%5=2 THEN NULL ELSE ((g*7)%10<6)::int END, 1+(g%3=0)::int, NOW()-make_interval(mins => g*$4)
    FROM generate_series(0,$5-1) g`,[id,busy.id,item(1),STEP_MINUTES,ATTEMPTS]);
  // Activity days as the attempts handler keeps them: one row per local day.
  await db.query(`INSERT INTO learner_activity_days(user_id,activity_date,attempts_count,first_activity_at,last_activity_at)
    SELECT user_id,(created_at AT TIME ZONE $2)::date,COUNT(*),MIN(created_at),MAX(created_at) FROM learning_attempts WHERE user_id=$1 GROUP BY 1,2`,[busy.id,zone]);
  // Another learner's attempts never count.
  await db.query(`INSERT INTO learning_attempts(id,user_id,item_id,item_kind,revision,response_json,evaluation_json,correct,attempt_number,item_type,created_at)
    SELECT $1||'-o'||g,$2,$3,'content_item',1,'{}','{}',FALSE,1,'multiple_choice',NOW()-make_interval(mins => g) FROM generate_series(1,25) g`,[id,other.id,item(1)]);

  // C1-13 has a published lesson pack, so its due review is playable.
  await db.query("INSERT INTO curriculum_lessons(topic_id,review_status,version,pack_json) VALUES($1,'published',1,$2)",[T13,{subtopic_lessons:{s1:{},s2:{}}}]);
  // Item 4 is Québec-only: due for a learner on Both, not on France.
  await db.query("INSERT INTO tags(id,slug,label) VALUES($1,'quebec','quebec') ON CONFLICT(slug) DO NOTHING",[createHash('sha256').update('tag:quebec').digest('hex')]);
  await db.query("INSERT INTO content_tags(item_id,tag_id) SELECT $1,id FROM tags WHERE slug='quebec'",[item(4)]);
  // Reviews: items 1 and 4 due, item 2 later, item 3 not published.
  await db.query(`INSERT INTO learner_item_state(user_id,item_id,due_at,repetitions) VALUES
    ($1,$2,NOW()-INTERVAL '1 hour',2),($1,$3,NOW()+INTERVAL '2 days',1),($1,$4,NOW()-INTERVAL '1 hour',3),($1,$5,NOW()-INTERVAL '1 hour',0)`,[busy.id,item(1),item(2),item(3),item(4)]);
  // Lessons: C1-13 mastered (both done, one due for review), C1-14 started.
  // Step scores: C1-13 s1 today (3 of 8), s2 a month ago (0 of 4); C1-14 perfect.
  // Evidence is dated by completion; C1-14 s1, never completed, counts for all time only.
  await db.query(`INSERT INTO learner_subtopic_progress(user_id,topic_id,subtopic_id,status,step_scores,next_review_at,updated_at,completed_at) VALUES
    ($1,$2,'s1','completed',$4,NOW()-INTERVAL '1 hour',NOW(),NOW()),
    ($1,$2,'s2','completed',$5,NULL,NOW()-INTERVAL '30 days',NOW()-INTERVAL '30 days'),
    ($1,$3,'s1','in_progress',$6,NULL,NOW(),NULL)`,[busy.id,T13,T14,
    {quick_check:{correct:2,total:5},your_turn:{correct:1,total:3}},{quick_check:{correct:0,total:4}},{quick_check:{correct:5,total:5}}]);

  // Authentication and input.
  assert.equal((await call('/api/me/progress/summary')).status,401);
  assert.equal((await call('/api/me/progress/summary?range=1y',busy.token)).status,400);
  const raw=await call('/api/me/progress',busy.token);
  assert.equal(raw.status,200);
  assert.equal(raw.headers.get('deprecation'),'true','the raw route is marked deprecated');
  assert.equal(raw.body.attempts.length,100,'the raw route still caps attempts at 100');

  // A new learner: zeros, nulls and empty lists.
  const empty=await summary(fresh,'12w');
  assert.equal(empty.status,200,JSON.stringify(empty.body));
  const a1=Number((await one("SELECT count(*) FROM concepts WHERE status='active' AND level_code='A1' AND slug ~ '^(A1|A2|B1|B2|C1|C2)-[0-9]{2}$'")).count);
  assert.deepEqual({...empty.body,heatmap:empty.body.heatmap.length},{
    range:'12w',since:empty.body.since,today:empty.body.today,time_zone:zone,level:'A1',topics_mastered:0,topics_total:a1,
    streak:{current:0,best:0,studied_today:false},answers:0,first_tries:0,first_try_correct:0,first_try_accuracy:null,
    reviews_due:{total:0,items:0,lessons:0},items_learned:0,heatmap:84,
    skills:[['ecouter','Listening'],['lire','Reading'],['ecrire','Writing'],['parler','Speaking']].map(([skill,label])=>({skill,label,answered:0,correct:0,accuracy:null})),
    weak_concepts:[],
  });
  assert.ok(empty.body.heatmap.every(day=>day.attempts===0));
  assert.equal((await summary(fresh)).body.range,'7d','7 days by default');

  // The busy learner, range by range, against direct SQL.
  assert.ok(Number((await one('SELECT count(*) FROM learning_attempts WHERE user_id=$1',[busy.id])).count)>1000);
  const ratio=(right,total)=>total?Math.round(right/total*100)/100:null;
  for(const [range,days] of Object.entries(RANGES)) {
    const res=await summary(busy,range);
    assert.equal(res.status,200,JSON.stringify(res.body));
    const body=res.body;
    const since=bound(days);
    const counts=await one(`SELECT COUNT(*)::int AS answers, COUNT(*) FILTER (WHERE attempt_number=1 AND score IS NOT NULL)::int AS first,
        COUNT(*) FILTER (WHERE attempt_number=1 AND score IS NOT NULL AND correct)::int AS right, COUNT(*) FILTER (WHERE score IS NULL AND correct)::int AS ungraded
      FROM learning_attempts WHERE user_id=$1 AND created_at >= ${since}`,[busy.id]);
    assert.ok(counts.ungraded>0,`${range} has ungraded completions`);
    assert.deepEqual([body.answers,body.first_tries,body.first_try_correct,body.first_try_accuracy],[counts.answers,counts.first,counts.right,ratio(counts.right,counts.first)],range);
    if(days) assert.equal(body.since,(await one(`SELECT to_char((NOW() AT TIME ZONE '${zone}')::date - ${days-1},'YYYY-MM-DD') AS d`)).d,range);
    else assert.equal(body.since,null);
    // Per skill: a recorded skill wins, else every skill the item type trains.
    for(const entry of body.skills) {
      const row=await one(`SELECT COUNT(*) FILTER (WHERE attempt_number=1)::int AS first, COUNT(*) FILTER (WHERE attempt_number=1 AND correct)::int AS right
        FROM learning_attempts WHERE user_id=$1 AND created_at >= ${since} AND item_type IS NOT NULL AND score IS NOT NULL
        AND (skill_id=$2 OR (COALESCE(skill_id,'') NOT IN ('ecouter','lire','ecrire','parler') AND item_type=ANY($3)))`,[busy.id,entry.skill,LEARNING_SKILL_ITEM_TYPES[entry.skill]]);
      assert.deepEqual([entry.answered,entry.correct,entry.accuracy],[row.first,row.right,ratio(row.right,row.first)],`${range} ${entry.skill}`);
      assert.ok(entry.answered>0,`${range} ${entry.skill} has answers`);
    }
    // The heatmap: local days up to 12 weeks, counts from the activity rows.
    const heatDays=Math.min(days??84,84);
    assert.equal(body.heatmap.length,heatDays,range);
    assert.equal(body.heatmap.at(-1).date,body.today);
    const heatTotal=body.heatmap.reduce((sum,day)=>sum+day.attempts,0);
    assert.equal(heatTotal,(await one(`SELECT COUNT(*)::int AS n FROM learning_attempts WHERE user_id=$1 AND created_at >= ${bound(heatDays)}`,[busy.id])).n,`${range} heatmap`);
    // Snapshots: the same in every range.
    const localDays=Number((await one('SELECT count(DISTINCT (created_at AT TIME ZONE $2)::date) AS n FROM learning_attempts WHERE user_id=$1',[busy.id,zone])).n);
    assert.deepEqual(body.streak,{current:localDays,best:localDays,studied_today:true},range);
    assert.deepEqual([body.level,body.topics_mastered,body.topics_total],['C1',1,Number((await one("SELECT count(*) FROM concepts WHERE status='active' AND level_code='C1' AND slug ~ '^(A1|A2|B1|B2|C1|C2)-[0-9]{2}$'")).count)],range);
    assert.deepEqual([body.reviews_due,body.items_learned],[{total:3,items:2,lessons:1},2],range);
    // Weak concepts: the practice concept from item 1's graded attempts, and
    // C1-13 from its lesson steps completed in the range. C1-14 is all right.
    const practice=await one(`SELECT COUNT(*) FILTER (WHERE correct)::int AS right, COUNT(*)::int AS total
      FROM learning_attempts WHERE user_id=$1 AND item_id=$2 AND score IS NOT NULL AND correct IS NOT NULL AND created_at >= ${since}`,[busy.id,item(1)]);
    const lesson=range==='7d'?{right:3,total:8}:{right:3,total:12};
    const expected=[
      {slug:T13,title:`Topic ${T13}`,level:'C1',...lesson,accuracy:ratio(lesson.right,lesson.total),link:`/app/path?level=C1&topic=${T13}`},
      {slug:grammar,title:'Relative pronouns',level:'C1',...practice,accuracy:ratio(practice.right,practice.total),link:null},
    ];
    assert.deepEqual(body.weak_concepts,expected,range);
  }
  // On France, the Québec-only due item is no review a session can serve;
  // it still counts as learned.
  assert.equal((await db.query("UPDATE learner_profiles SET dialect_variant='france' WHERE user_id=$1",[busy.id])).rowCount,1);
  const france=(await summary(busy,'all')).body;
  assert.deepEqual([france.reviews_due,france.items_learned],[{total:2,items:1,lessons:1},2],'accent filter');

  // Latency: p95 over 40 sequential calls for the learner with the most data.
  const times=[];
  for(let i=0;i<40;i++){const start=performance.now();assert.equal((await summary(busy,'all')).status,200);times.push(performance.now()-start);}
  times.sort((a,b)=>a-b);
  const p95=times[Math.ceil(times.length*0.95)-1];
  console.log(`progress summary p50 ${times[Math.floor(times.length/2)].toFixed(1)} ms, p95 ${p95.toFixed(1)} ms`);
  assert.ok(p95<300,`p95 ${p95.toFixed(1)} ms is over 300 ms`);
  console.log(`PASS Progress summary API: ${ATTEMPTS} attempts match direct SQL for 7d, 12w and all (answers, first-try accuracy, skills, heatmap, weak concepts), snapshots, accent filter, new learner, input, authentication, deprecated raw route, p95 < 300 ms`);
} finally {
  api.kill();
  const ids=users.map(u=>u.id);
  for(const table of ['learning_attempts','learner_activity_days','learner_item_state','learner_subtopic_progress','learner_profiles','sessions']) await db.query(`DELETE FROM ${table} WHERE user_id=ANY($1)`,[ids]);
  await db.query('DELETE FROM users WHERE id=ANY($1)',[ids]);
  await db.query('DELETE FROM content_concepts WHERE concept_id=$1',[grammar]);
  await db.query('DELETE FROM curriculum_lessons WHERE topic_id=ANY($1)',[[T13,T14,T15]]);
  await db.query('DELETE FROM concepts WHERE id=ANY($1)',[[grammar,T13,T14,T15]]);
  await db.query('DELETE FROM content_tags WHERE item_id LIKE $1',[`${id}-item-%`]);
  await db.query('DELETE FROM content_revisions WHERE item_id LIKE $1',[`${id}-item-%`]);
  await db.query('DELETE FROM content_items WHERE source_id=$1',[sourceId]);
  await db.query('DELETE FROM content_sources WHERE id=$1',[sourceId]);
  await db.end();
}
