import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { forcePublishContentReview, finalizeContentReview, returnContentReview, resubmitContentReview, reviewQueue, reviewVersion } from '../server/ai-content-review.js';

const base = { kind:'content', id:'question', item_type:'multiple_choice', version:1, review_cycle:0,
  cefr_level:'A1', status:'pending_review', prompt:'Choisissez la salutation.', context:'',
  response_json:{choices:[{id:'a',text:'Bonjour'},{id:'b',text:'Merci'}],answer:'a'}, evaluation_json:{mode:'choice'} };
let target, reviews, audit, deleted, statements, snapshot, duplicateRows;
function reset() {
  target=structuredClone(base);audit=[];deleted=[];statements=[];duplicateRows=[];
  reviews=[{target_id:target.id,version:reviewVersion(target),stage:1,verdict:'approve',model:'one',findings:[]},
    {target_id:target.id,version:reviewVersion(target),stage:2,verdict:'reject',model:'two',findings:[{question_id:target.id,issue:'Ambiguous',reason:'Check the context.'}]}];
}
const client={release(){},async query(sql,p=[]) {
  statements.push(sql);
  if(sql==='BEGIN') {snapshot=structuredClone({target,reviews,audit});return {rows:[]};}
  if(sql==='ROLLBACK') {({target,reviews,audit}=snapshot);return {rows:[]};}
  if(sql==='COMMIT' || sql.includes('pg_advisory_xact_lock')) return {rows:[]};
  if(sql.includes('SELECT question_count')) return {rows:[{question_count:1}]};
  if(sql.includes('FROM content_items')) {
    if(sql.includes('WHERE i.id=$1')) return {rows:[{...target}]};
    return {rows:target.status==='published' ? [] : [{...target}]};
  }
  if(sql.includes('FROM curriculum_lessons') || sql.includes('FROM exam_questions') || sql.includes('FROM exercise_items')) return {rows:[]};
  if(sql.includes('FROM content_fix_proposals')) return {rows:[]};
  if(sql.includes('FROM content_final_reviews')) return {rows:audit};
  if(sql.startsWith('SELECT') && sql.includes('FROM content_ai_reviews')) return {rows:reviews.filter(r=>sql.includes('ANY(') || r.version===p[2])};
  if(sql.startsWith('DELETE FROM content_ai_')) {deleted.push([sql,p]);if(sql.startsWith('DELETE FROM content_ai_reviews')) reviews=reviews.filter(r=>r.version!==p[2]);return {rows:[]};}
  if(sql.includes('FROM question_search_index')) return {rows:duplicateRows};
  if(sql.startsWith('INSERT INTO question_search_index') || sql.startsWith('UPDATE question_search_index')) return {rows:[]};
  if(sql.startsWith('INSERT INTO content_final_reviews')) {
    audit.unshift({version:p[3],reviewer:p[4],note:p[5],action:p[6]??(sql.includes("'return'")?'return':'resubmit'),overridden_reviews:p[7]?JSON.parse(p[7]):[],override_note:p[8],created_at:new Date().toISOString()});return {rows:[]};
  }
  if(sql.startsWith('INSERT INTO content_revisions')) {target={...target,version:p[1],prompt:p[2],context:p[3],response_json:JSON.parse(p[4]),evaluation_json:JSON.parse(p[5])};return {rows:[]};}
  if(sql.startsWith('UPDATE content_items')) {
    if(sql.includes("status='published'")) target.status='published';
    else if(sql.includes('current_revision')) {target.version=p[1];target.status='pending_review';}
    else target.status=p[0];
    return {rows:[]};
  }
  throw new Error(`Unexpected query: ${sql}`);
}};
const pool={...client,async connect(){return client;}};
const input=()=>({kind:target.kind,id:target.id,version:reviewVersion(target),reviewer:'Samyak',note:'Checked the French and keyed answer.'});
const publication=()=>({items:[{kind:target.kind,id:target.id,version:reviewVersion(target)}],reviewer:'Samyak',note:'Checked the answer.',override_note:'Checked the answer.'});
reset();
assert.equal((await finalizeContentReview(pool,publication())).status,422,'normal path still requires two approvals');
assert.equal((await forcePublishContentReview(pool,{...publication(),reviewer:''})).status,422);
assert.equal((await forcePublishContentReview(pool,{...publication(),items:[{kind:'content',id:target.id,version:'stale'}]})).status,409);
assert.equal(target.status,'pending_review');
assert.equal((await forcePublishContentReview(pool,publication())).status,200);
assert.equal(target.status,'published');assert.equal(audit[0].action,'force_publish');
assert.equal(audit[0].reviewer,'Samyak');assert.equal(audit[0].note,'Checked the answer.');
assert.equal(audit[0].override_note,'Checked the answer.');assert.equal(audit[0].overridden_reviews[1].findings[0].issue,'Ambiguous');
for (const override_note of [null, '', undefined]) {
  reset();
  assert.equal((await forcePublishContentReview(pool,{...publication(),note:'',override_note})).status,200);
  assert.equal(audit[0].note,'');assert.equal(audit[0].override_note,null);
}
reset();
assert.equal((await forcePublishContentReview(pool,{...publication(),override_note:undefined})).status,200);
assert.equal(audit[0].override_note,audit[0].note);
reset();reviews[1].verdict='approve';
assert.equal((await finalizeContentReview(pool,{...publication(),note:''})).status,200);
assert.equal(audit[0].note,'');
reset();
assert.equal((await returnContentReview(pool,{...input(),note:''})).status,200);
assert.equal(audit[0].note,'Returned for revision');
assert.equal((await resubmitContentReview(pool,{...input(),note:'',revision:{prompt:'Nouvelle question',context:'',response:base.response_json,evaluation:base.evaluation_json}})).status,200);
assert.equal(audit[0].note,'');
reset();duplicateRows=[{kind:'exam',id:'duplicate',ownerId:'duplicate',level:'A1',status:'published',prompt:base.prompt,context:'',answer:'Bonjour',choices:base.response_json.choices}];
assert.equal((await forcePublishContentReview(pool,publication())).status,422,'override cannot bypass published duplicate gate');
assert.equal(target.status,'pending_review');assert.equal(audit.length,0);
reset();target.response_json.answer='missing';
assert.equal((await forcePublishContentReview(pool,publication())).status,422,'override cannot bypass answer integrity');
reset();
for(const missing of ['reviewer']) assert.equal((await returnContentReview(pool,{...input(),[missing]:''})).status,422);
assert.equal((await returnContentReview(pool,{...input(),version:'stale'})).status,409);
const oldVersion=reviewVersion(target);
assert.equal((await returnContentReview(pool,input())).status,200);
assert.equal(target.status,'revision_needed');assert.equal(reviews.length,0);
assert.equal(deleted.length,3);for(const [,params] of deleted) assert.deepEqual(params,['content',target.id,oldVersion]);
let queue=await reviewQueue(pool,'needs_fixes');
assert.equal(queue.total,1);assert.equal(queue.items[0].audit[0].action,'return');assert.equal(queue.items[0].audit[0].note,input().note);
assert.equal((await reviewQueue(pool,'ai_1')).total,0,'returned items must not reach workers');
const revision=JSON.parse(queue.items[0].revision_json);
assert.equal((await resubmitContentReview(pool,{...input(),revision})).status,422,'unchanged revision rejected');
assert.equal((await resubmitContentReview(pool,{...input(),revision_json:'{'})).status,422);
assert.equal((await resubmitContentReview(pool,{...input(),revision:{...revision,prompt:''}})).status,422);
assert.equal((await resubmitContentReview(pool,{...input(),version:'stale',revision})).status,409);
const result=await resubmitContentReview(pool,{...input(),revision:{...revision,prompt:'Comment saluer un ami ?'}});
assert.equal(result.status,200);assert.equal(target.id,base.id);assert.equal(target.version,2);assert.equal(target.status,'pending_review');
assert.notEqual(result.body.version,oldVersion);assert.equal(audit[0].action,'resubmit');
queue=await reviewQueue(pool,'ai_1');assert.equal(queue.total,1);assert.deepEqual(queue.items[0].reviews,[]);
assert.equal((await reviewQueue(pool,'final')).total,0);
assert.equal((await finalizeContentReview(pool,publication())).status,422,'resubmission cannot reuse approvals');
reset();await returnContentReview(pool,input());
assert.equal((await forcePublishContentReview(pool,publication())).status,200,'returned version can be explicitly overridden');
assert.equal(audit[0].overridden_reviews[1].findings[0].issue,'Ambiguous','override preserves findings cleared on return');
// Exercise every per-kind SQL branch and malformed editor payloads.
const feedback={rule:'Use the greeting.',error:'Check context.',remediation:'Try again.'};
const question=(id)=>({id,prompt:`Question ${id}`,correct_answers:['a'],choices:[{id:'a',text:'Bonjour'},{id:'b',text:'Merci'}],feedback,provenance:{kind:'original'}});
const pack={topic_id:'A1-01',level:'A1',explanation:'Greetings',outcome:'I can greet a friend.',
  example_items:[1,2,3].map(i=>({french:`Bonjour ${i}`,english:`Hello ${i}`,provenance:{kind:'original'}})),
  recognition:[1,2,3].map(i=>question(`r${i}`)),guided_production:[1,2,3].map(i=>question(`g${i}`)),mastery:[question('m1')],
  reading:{french:'Bonjour',english:'Hello',prompt:'Read.',provenance:{kind:'original'}},
  realistic_use:{prompt:'Say hello.',rubric:['Greeting'],model:'Bonjour',model_translation:'Hello'},feedback,
  review_due_policy:{initial_days:1,subsequent_days:[3,7]}};
for(const kind of ['lesson','drill']) {
  const row={kind,id:kind==='lesson'?'A1-01':'legacy',topic_id:'A1-01',version:1,status:'pending_review',pack_json:pack,
    prompt:'Choisissez la salutation.',context:'',answer:'a',choices_json:[{id:'a',text:'Bonjour'},{id:'b',text:'Merci'}]};
  const calls=[];
  const connection={release(){},async query(sql,params=[]) {
    calls.push({sql,params});
    if(sql.startsWith('SELECT')) return {rows:[row]};
    return {rows:[]};
  }};
  const db={async connect(){return connection;}};
  const request={kind,id:row.id,version:reviewVersion(row),reviewer:'Reviewer',note:'Fix wording.'};
  assert.equal((await returnContentReview(db,request)).status,200,kind);
  const table=kind==='lesson'?'curriculum_lessons':'exercise_items';
  assert.ok(calls.some(c=>c.sql.startsWith(`UPDATE ${table} SET`) && c.params[0]==='revision_needed'),kind);
  row.status='revision_needed';calls.length=0;
  if(kind==='lesson') {
    assert.equal((await resubmitContentReview(db,{...request,revision:{pack_json:{...pack,recognition:{bad:true}}}})).status,422);
    assert.equal((await resubmitContentReview(db,{...request,revision:{pack_json:{...pack,topic_id:'A1-02'}}})).status,422);
  }
  const revision=kind==='lesson'?{pack_json:{...pack,explanation:'Revised greeting explanation.'}}:
    {prompt:'Comment saluer un ami ?',answer:'a',choices:row.choices_json};
  const resubmitted=await resubmitContentReview(db,{...request,revision_json:JSON.stringify(revision)});
  if(kind==='drill') {
    // Legacy drills cannot re-enter review or be published (FRA-321).
    assert.equal(resubmitted.status,422,kind);
    assert.match(resubmitted.body.error,/Legacy drills are no longer served/);
    continue;
  }
  assert.equal(resubmitted.status,200,kind);assert.notEqual(resubmitted.body.version,request.version,kind);
  assert.equal(resubmitted.body.status,'generated');
  assert.ok(calls.some(c=>c.sql.startsWith(`UPDATE ${table} SET`)),kind);
  assert.equal(calls.filter(c=>c.sql.startsWith('DELETE FROM content_ai_')).length,3,kind);
}
reset();await returnContentReview(pool,input());
let editable={prompt:'Revised greeting.',context:'',response:base.response_json,evaluation:{mode:'choice'}};
for(const response of [{choices:[null],answer:'a'},{choices:[{id:'a',text:'Bonjour'},{id:'a',text:'Salut'}],answer:'a'}]) {
  assert.equal((await resubmitContentReview(pool,{...input(),revision:{...editable,response}})).status,422);
}
assert.equal((await resubmitContentReview(pool,{...input(),revision:{...editable,evaluation:{mode:'exact'}}})).status,422);
// Audio references are immutable in this editor and must not be lost or required
// as extra input when editing a listening question's wording.
// The locked row says whether the item has its clip (has_audio): with one the
// edit goes through; without one a learner couldn't answer it (FRA-301).
target.item_type='listening';
assert.equal((await resubmitContentReview(pool,{...input(),revision:editable})).status,422);
reset();await returnContentReview(pool,input());
target.item_type='listening';target.has_audio=true;
assert.equal((await resubmitContentReview(pool,{...input(),revision:editable})).status,200);
// Both new routes reject a caller without content:review before parsing its body.
const source=await readFile(new URL('../server/index.js',import.meta.url),'utf8');
const routes=source.slice(source.indexOf("            if (['/api/content/v1/review/force-publish'"),source.indexOf("            if (u.pathname === '/api/content/v1/review/return'"));
for(const path of ['force-publish','resubmit']) {
  const result=await runInNewContext(`(async()=>{${routes}})()`,{u:new URL(`https://example.test/api/content/v1/review/${path}`),req:{method:'POST'},res:{},apiKey:async(req,scope)=>{assert.equal(scope,'content:review');return false;},json:(res,status,body)=>({status,body})});
  assert.equal(result.status,401);
}
console.log('Review studio actions passed: override audit, structural gate, stale versions, 422s, return cleanup, revision loop, fresh approvals and scopes.');
