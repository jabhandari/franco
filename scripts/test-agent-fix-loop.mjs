import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { proposeContentFix, acceptContentFix, rejectContentFix, reviewQueue, reviewVersion,
  revisionForTarget, fixDiff, claimAiReview, submitAiReview, aiReviewQueue, returnContentReview } from '../server/ai-content-review.js';

const muse = {keyId:'muse-key',name:'muse-ai-review'};
const codex = {keyId:'codex-key',name:'codex-ai-review'};
const base = {kind:'content',id:'question',version:1,review_cycle:0,item_type:'multiple_choice',cefr_level:'A1',status:'pending_review',
  prompt:'Choisissez la salutation.',context:'',metadata_json:{source:'original'},response_json:{choices:[{id:'a',text:'Bonjour'},{id:'b',text:'Merci'}],answer:'a'},evaluation_json:{mode:'choice'}};
const finding = {question_id:'question',issue:'Context',reason:'Specify the arrival.'};
let target, reviews, proposals, audit, queries, snapshot;
function reset(kind='content') {
  target=structuredClone({...base,kind});
  if(kind==='drill') Object.assign(target,{answer:'a',choices_json:base.response_json.choices});
  reviews=[{target_id:target.id,version:reviewVersion(target),stage:1,verdict:'approve',model:muse.name,findings:[]},
    {target_id:target.id,version:reviewVersion(target),stage:2,verdict:'reject',model:codex.name,findings:[finding]}];
  proposals=[];audit=[];queries=[];
}
const client={release(){},async query(sql,p=[]) {
  queries.push({sql,p});
  if(sql==='BEGIN') {snapshot=structuredClone({target,reviews,proposals,audit});return {rows:[]};}
  if(sql==='ROLLBACK') {({target,reviews,proposals,audit}=snapshot);return {rows:[]};}
  if(sql==='COMMIT' || sql.includes('SELECT pg_advisory_xact_lock')) return {rows:[]};
  if(sql.includes('pg_try_advisory')) return {rows:[{locked:true}]};
  if(sql.includes('SELECT question_count')) return {rows:[{question_count:1}]};
  for(const [table,kind] of [['content_items','content'],['exercise_items','drill'],['curriculum_lessons','lesson']]) {
    if(sql.includes(`FROM ${table}`)) return {rows:target.kind===kind ? [{...target}] : []};
  }
  if(sql.includes('FROM content_fix_proposals')) {
    if(sql.includes('fixed_by=$1')) return {rows:proposals.filter(row=>row.status==='accepted' && row.fixed_by===p[0] && p[1].includes(row.target_id))};
    if(sql.includes('accepted_version=$3')) return {rows:proposals.filter(row=>row.status==='accepted' && row.accepted_version===p[2])};
    if(sql.includes('WHERE id=$1')) return {rows:proposals.filter(row=>row.id===p[0] && row.target_kind===p[1] && row.target_id===p[2] && row.version===p[3])};
    return {rows:proposals.filter(row=>row.target_kind===p[0] && row.target_id===p[1] && row.version===p[2] && (!sql.includes("status='pending'") || row.status==='pending'))};
  }
  if(sql.startsWith('INSERT INTO content_fix_proposals')) {
    const [id,target_kind,target_id,version,type,fixed_by,revision_json,findings]=p;
    proposals.push({id,target_kind,target_id,version,type,fixed_by,revision_json:revision_json?JSON.parse(revision_json):null,findings:JSON.parse(findings),status:'pending',created_at:'2026-11-15T20:00:00Z'});
    return {rows:[]};
  }
  if(sql.startsWith('UPDATE content_fix_proposals')) {Object.assign(proposals.find(row=>row.id===p[0]),{status:p[1],accepted_version:p[2]});return {rows:[]};}
  if(sql.includes('FROM content_final_reviews')) return {rows:sql.includes("action='return'") ? audit.filter(row=>row.action==='return' && row.version===p[2]).slice(0,1) : audit};
  if(sql.startsWith('INSERT INTO content_final_reviews')) {audit.unshift({version:p[3],reviewer:p[4],note:p[5],action:p[6],overridden_reviews:p[7]?JSON.parse(p[7]):[]});return {rows:[]};}
  if(sql.startsWith('SELECT') && sql.includes('FROM content_ai_reviews')) return {rows:reviews.filter(row=>sql.includes('ANY(') || row.version===p[2])};
  if(sql.includes('FROM content_ai_review_claims')) return {rows:[]};
  if(sql.startsWith('INSERT INTO content_ai_review_claims')) return {rows:[{claimed_by:p[5]}]};
  if(sql.startsWith('INSERT INTO content_ai_reviews')) {reviews.push({target_id:target.id,version:p[3],stage:p[4],verdict:p[5],model:p[6],findings:JSON.parse(p[7])});return {rows:[]};}
  if(sql.startsWith('DELETE FROM content_ai_')) {if(sql.startsWith('DELETE FROM content_ai_reviews')) reviews=reviews.filter(row=>row.version!==p[2]);return {rows:[]};}
  if(sql.startsWith('INSERT INTO content_revisions')) {target={...target,version:p[1],prompt:p[2],context:p[3],response_json:JSON.parse(p[4]),evaluation_json:JSON.parse(p[5]),metadata_json:{source:'original',...JSON.parse(p[7])}};return {rows:[]};}
  if(sql.startsWith('UPDATE content_items')) {if(sql.includes('current_revision')) {target.version=p[1];target.status='pending_review';} else target.status=p[0];return {rows:[]};}
  if(sql.startsWith('UPDATE curriculum_lessons')) {Object.assign(target,{pack_json:JSON.parse(p[1]),version:p[2],status:'generated'});return {rows:[]};}
  if(sql.startsWith('UPDATE exercise_items')) {Object.assign(target,{prompt:p[1],answer:p[2],choices_json:JSON.parse(p[3]),status:'pending_review'});return {rows:[]};}
  if(sql.includes('FROM question_search_index')) return {rows:[]};
  if(sql.startsWith('INSERT INTO question_search_index') || sql.startsWith('UPDATE question_search_index')) return {rows:[]};
  throw new Error(`Unexpected query: ${sql}`);
}};
const pool={...client,async connect(){return client;}};
const request=()=>({kind:target.kind,id:target.id,version:reviewVersion(target),type:'revision',revision_json:{...revisionForTarget(target),prompt:'Comment saluer une amie à son arrivée ?'},findings:[{finding,verdict:'addressed',reason:'Added arrival context.'}]});
const decision=()=>({kind:target.kind,id:target.id,version:reviewVersion(target),proposal_id:proposals[0].id,reviewer:'Samyak',note:'Checked the revised French.'});
reset();
assert.equal((await proposeContentFix(pool,request(),codex)).status,409,'rejector cannot fix');
assert.equal((await proposeContentFix(pool,{...request(),fixed_by:'codex'},muse)).status,422,'cannot spoof identity');
assert.equal((await proposeContentFix(pool,request(),{name:'other'})).status,403);
assert.equal((await proposeContentFix(pool,{...request(),revision_json:revisionForTarget(target)},muse)).status,422);
assert.equal((await proposeContentFix(pool,{...request(),revision_json:{...request().revision_json,prompt:''}},muse)).status,422);
assert.equal((await proposeContentFix(pool,{...request(),findings:[]},muse)).status,422);
assert.equal((await proposeContentFix(pool,{...request(),findings:[{finding:{...finding,issue:'Invented'},verdict:'disputed',reason:'Wrong'}]},muse)).status,422);
assert.equal((await proposeContentFix(pool,{...request(),findings:[{finding,verdict:'addressed',reason:' '}]},muse)).status,422);
reviews[1].verdict='approve';
assert.equal((await proposeContentFix(pool,request(),muse)).status,409,'not Needs fixes');
// Both external rejectors still have an assigned fixer: Muse.
reset();
reviews[0].verdict='reject';reviews[0].findings=[{...finding,issue:'Arrival context'}];
const bothRejectedRequest=request();
bothRejectedRequest.findings.push({finding:reviews[0].findings[0],verdict:'addressed',reason:'Made the arrival explicit.'});
const wrongFixer=await proposeContentFix(pool,bothRejectedRequest,codex);
assert.equal(wrongFixer.status,409,'both rejected: Codex is not assigned');
assert.equal(wrongFixer.body.error,'This agent is not the assigned fixer.');
assert.equal((await proposeContentFix(pool,bothRejectedRequest,muse)).status,201,'both rejected: Muse fixes');
assert.equal(proposals[0].fixed_by,'muse');
reset();const oldVersion=reviewVersion(target);
assert.equal((await proposeContentFix(pool,request(),muse)).status,201);
assert.equal(target.version,1,'proposal leaves live item unchanged');
assert.equal(proposals[0].fixed_by,'muse');assert.equal(audit[0].action,'fix_proposed');assert.ok(audit[0].note.includes(proposals[0].id));
assert.equal((await proposeContentFix(pool,request(),muse)).status,409,'one pending');
let queue=await reviewQueue(pool,'needs_fixes');
assert.equal(queue.items[0].fix_proposal.type,'revision');
assert.equal(queue.items[0].fix_proposal.revision_json,undefined,'read-only summary');
assert.deepEqual(queue.items[0].fix_diff,[{field:'prompt',before:base.prompt,after:request().revision_json.prompt}]);
assert.equal((await acceptContentFix(pool,{...decision(),version:'stale'})).status,409);
// A previously seen hash may already have checks; accepting must clear them.
const future={...target,version:target.version+1,prompt:request().revision_json.prompt};
reviews.push({target_id:target.id,version:reviewVersion(future),stage:1,verdict:'approve',model:'stale',findings:[]});
assert.equal((await acceptContentFix(pool,decision())).status,200);
assert.equal(target.version,2);assert.notEqual(reviewVersion(target),oldVersion);assert.equal(target.status,'pending_review');
assert.equal(target.metadata_json.fixed_by,'muse');assert.equal(target.metadata_json.source,'original');
assert.equal(proposals[0].accepted_version,reviewVersion(target));assert.equal(audit[0].action,'fix_accepted');
for(const table of ['content_ai_reviews','content_ai_review_chunks','content_ai_review_errors','content_ai_review_claims'])
  assert.ok(queries.some(({sql,p})=>sql.startsWith(`DELETE FROM ${table}`) && p[2]===reviewVersion(target)),table);
assert.ok(queries.some(({sql})=>sql.startsWith('INSERT INTO question_search_index')),'index refreshed');
assert.equal((await reviewQueue(pool,'ai_1')).total,1);
assert.equal((await reviewQueue(pool,'final')).total,0);
// FRA-342: the kind filter narrows a stage; counts always describe the whole stage.
assert.deepEqual((await reviewQueue(pool,'ai_1')).counts,{lesson:0,content:1,drill:0});
assert.equal((await reviewQueue(pool,'ai_1',0,50,'content')).total,1);
const lessonsOnly=await reviewQueue(pool,'ai_1',0,50,'lesson');
assert.equal(lessonsOnly.total,0);assert.deepEqual(lessonsOnly.items,[]);assert.equal(lessonsOnly.counts.content,1,'counts ignore the filter');
await assert.rejects(reviewQueue(pool,'ai_1',0,50,'quiz'),/Unknown review kind/);
const check=()=>({kind:target.kind,id:target.id,version:reviewVersion(target),stage:1});
for(const stage of [1,2]) {
  assert.equal((await claimAiReview(pool,{...check(),stage},muse)).status,409);
  assert.equal((await submitAiReview(pool,{...check(),stage,verdict:'approve',findings:[]},muse)).status,409);
}
assert.equal((await aiReviewQueue(pool,'ai_1',0,50,muse)).total,0);
assert.equal((await aiReviewQueue(pool,'ai_1',0,50,codex)).total,1);
assert.equal((await claimAiReview(pool,check(),codex)).status,200);
assert.equal((await submitAiReview(pool,{...check(),verdict:'approve',findings:[]},codex)).status,200);
assert.equal((await aiReviewQueue(pool,'ai_2',0,50,muse)).total,0);
assert.equal((await aiReviewQueue(pool,'ai_2',0,50,codex)).total,1);
reset();await proposeContentFix(pool,request(),muse);
const original=structuredClone(target);
assert.equal((await rejectContentFix(pool,decision())).status,200);
assert.deepEqual(target,original);assert.equal(proposals[0].status,'rejected');assert.equal(audit[0].action,'fix_rejected');
assert.equal((await proposeContentFix(pool,request(),muse)).status,409,'cannot repeat rejected fix');
assert.equal((await proposeContentFix(pool,{...request(),findings:[{finding,verdict:'addressed',reason:'Reworded explanation'}]},muse)).status,409);
assert.equal((await proposeContentFix(pool,{...request(),revision_json:{...request().revision_json,prompt:'Choisissez une salutation à votre arrivée.'}},muse)).status,201);
reset();await proposeContentFix(pool,request(),muse);
const beforeFailure=structuredClone(target);
const failingPool={async connect(){return {...client,async query(sql,p){if(sql.startsWith('INSERT INTO content_final_reviews') && p[6]==='fix_accepted') throw new Error('fixture audit failure');return client.query(sql,p);}};}};
await assert.rejects(acceptContentFix(failingPool,decision()),/fixture audit failure/);
assert.deepEqual(target,beforeFailure,'failed acceptance rolls back the live question');
assert.equal(proposals[0].status,'pending','failed acceptance does not consume proposal');
reset();const assessment={...request(),type:'assessment',revision_json:null,findings:[{finding,verdict:'disputed',reason:'The original context already identifies arrival; recommend force publish.'}]};
assert.equal((await proposeContentFix(pool,assessment,muse)).status,201);
queue=await reviewQueue(pool,'needs_fixes');assert.deepEqual(queue.items[0].fix_diff,[]);assert.equal(queue.items[0].fix_proposal.type,'assessment');
assert.equal((await acceptContentFix(pool,decision())).status,409,'assessment has no revision');
assert.equal((await rejectContentFix(pool,decision())).status,200);
assert.equal((await proposeContentFix(pool,assessment,muse)).status,409);
reset();
await returnContentReview(pool,{kind:target.kind,id:target.id,version:reviewVersion(target),reviewer:'Juhi',note:'Fix the context.'});
assert.equal(reviews.length,0);
assert.equal((await proposeContentFix(pool,{...request(),findings:[]},muse)).status,422,'returned findings come from audit');
assert.equal((await proposeContentFix(pool,request(),codex)).status,409,'return preserves rejector identity');
assert.equal((await proposeContentFix(pool,request(),muse)).status,201);
reset();target.status='revision_needed';reviews=[{...reviews[0],model:codex.name}];
assert.equal((await proposeContentFix(pool,{...request(),findings:[]},codex)).status,409,'human-only return defaults to Muse');
assert.equal((await proposeContentFix(pool,{...request(),findings:[]},muse)).status,201);
// Legacy drills never enter review (FRA-321): no fix loop, no claim or
// verdict, and neither agent queue offers them, whatever their answer.
for(const kind of ['drill']) {
  reset(kind);
  assert.equal((await proposeContentFix(pool,request(),muse)).status,409,kind);
  assert.equal((await claimAiReview(pool,check(),muse)).status,422,kind);
  assert.equal((await submitAiReview(pool,{...check(),verdict:'approve',findings:[]},muse)).status,422,kind);
  assert.equal((await aiReviewQueue(pool,'ai_1',0,50,muse)).total,0,kind);
  assert.equal((await aiReviewQueue(pool,'ai_1',0,50,codex)).total,0,kind);
  assert.equal((await reviewQueue(pool,'needs_fixes')).total,0,kind);
}
reset();
assert.deepEqual(fixDiff(target,{prompt:'New',context:'Arrival',response:{...base.response_json,answer:'b'},evaluation:{mode:'choice',case_sensitive:true}}).map(change=>change.field),['prompt','context','response','evaluation']);
reset('drill');
assert.deepEqual(fixDiff(target,{prompt:'New',answer:'b',choices:[{id:'b',text:'Merci'}]}).map(change=>change.field),['prompt','answer','choices']);
reset();await proposeContentFix(pool,request(),muse);await rejectContentFix(pool,decision());
const omittedContext={...request().revision_json};delete omittedContext.context;
assert.equal((await proposeContentFix(pool,{...request(),revision_json:omittedContext},muse)).status,409,'omitting an empty context cannot disguise a rejected revision');
const lesson={kind:'lesson',pack_json:{explanation:'Old',recognition:[{id:'q',prompt:'Old'}],outcome:'Unchanged'}};
assert.deepEqual(fixDiff(lesson,{pack_json:{...lesson.pack_json,explanation:'New'}}),[{field:'pack_json.explanation',before:'Old',after:'New'}]);
const packDiff=fixDiff(lesson,{pack_json:{...lesson.pack_json,recognition:[{id:'q',prompt:'New'}]}});
assert.equal(packDiff[0].field,'pack_json.recognition');assert.equal(typeof packDiff[0].before,'string');assert.ok(packDiff[0].after.includes('New'));
// The lesson path shares whole-pack validation and versioned fixer exclusion.
const feedback={rule:'Use the greeting.',error:'Check context.',remediation:'Try again.'};
const question=id=>({id,prompt:`Question ${id}`,correct_answers:['a'],choices:[{id:'a',text:'Bonjour'},{id:'b',text:'Merci'}],feedback,provenance:{kind:'original'}});
const pack={topic_id:'A1-01',level:'A1',explanation:'Greetings',outcome:'I can greet a friend.',
  example_items:[1,2,3].map(i=>({french:`Bonjour ${i}`,english:`Hello ${i}`,provenance:{kind:'original'}})),
  recognition:[1,2,3].map(i=>question(`r${i}`)),guided_production:[1,2,3].map(i=>question(`g${i}`)),mastery:[question('m1')],
  reading:{french:'Bonjour',english:'Hello',prompt:'Read.',provenance:{kind:'original'}},
  realistic_use:{prompt:'Say hello.',rubric:['Greeting'],model:'Bonjour',model_translation:'Hello'},feedback,
  review_due_policy:{initial_days:1,subsequent_days:[3,7]}};
reset();Object.assign(target,{kind:'lesson'});Object.assign(target,{id:'A1-01',topic_id:'A1-01',status:'revision_needed',pack_json:pack});reviews=[];
const lessonRequest=()=>({...request(),findings:[],revision_json:{pack_json:{...pack,explanation:'Revised greeting explanation.'}}});
assert.equal((await proposeContentFix(pool,{...lessonRequest(),revision_json:{pack_json:{...pack,recognition:{bad:true}}}},muse)).status,422);
assert.equal((await proposeContentFix(pool,lessonRequest(),muse)).status,201);
assert.deepEqual((await reviewQueue(pool,'needs_fixes')).items[0].fix_diff,[{field:'pack_json.explanation',before:'Greetings',after:'Revised greeting explanation.'}]);
assert.equal((await acceptContentFix(pool,decision())).status,200);assert.equal(target.version,2);assert.equal(target.status,'generated');
assert.equal((await claimAiReview(pool,check(),muse)).status,409);
assert.equal((await submitAiReview(pool,{...check(),verdict:'approve',findings:[]},muse)).status,409);
assert.equal((await aiReviewQueue(pool,'ai_1',0,50,muse)).total,0);
assert.equal((await aiReviewQueue(pool,'ai_1',0,50,codex)).total,1);
// Scope checks run at the HTTP boundary before parsing any request body.
const source=await readFile(new URL('../server/index.js',import.meta.url),'utf8');
for(const [path,scope,start,end] of [
  ['propose-fix','content:ai-review',"            if (['/api/content/v1/review/ai-queue'","            if (u.pathname === '/api/content/v1/review/queue'"],
  ['accept-fix','content:review',"            if (['/api/content/v1/review/accept-fix'","            if (u.pathname === '/api/content/v1/review/finalize'"],
  ['reject-fix','content:review',"            if (['/api/content/v1/review/accept-fix'","            if (u.pathname === '/api/content/v1/review/finalize'"],
]) {
  const routes=source.slice(source.indexOf(start),source.indexOf(end));
  const result=await runInNewContext(`(async()=>{${routes}})()`,{u:new URL(`https://example.test/api/content/v1/review/${path}`),req:{method:'POST'},res:{},apiKey:async(req,required)=>{assert.equal(required,scope);return null;},json:(res,status,body)=>({status,body})});
  assert.equal(result.status,401,path);
}
console.log('Agent fix loop passed: proposal validation, assessments, return findings, accept/reject, audit, immutable revision, restart, fixer exclusion, scopes and field diffs.');
