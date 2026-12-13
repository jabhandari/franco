import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';

const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl || process.env.DATABASE_URL !== databaseUrl ||
    !['127.0.0.1','localhost'].includes(new URL(databaseUrl).hostname)) {
  throw new Error('DATABASE_URL and TEST_DATABASE_URL must match and point to local PostgreSQL.');
}
const { pool, migrate } = await import('../server/database.js');
const { auditWithModel, finalizeContentReview, reviewHistory, reviewQueue, reviewVersion, returnContentReview, structuralReviewErrors, proposeContentFix, acceptContentFix, rejectContentFix, revisionForTarget, claimAiReview, submitAiReview, aiReviewQueue } = await import('../server/ai-content-review.js');
const { indexQuestions, searchQuestionDuplicates } = await import('../server/question-search.js');
const { contentQuestions, learnQuestions } = await import('../server/question-corpus.js');
const suffix = randomUUID();
const sourceId = `review-test-source-${suffix}`;
const firstId = `review-test-first-${suffix}`;
const nextId = `review-test-next-${suffix}`;
const topicId = `review-test-topic-${suffix}`;
const blockedId = `review-test-blocked-${suffix}`;
const port = 30000 + Math.floor(Math.random() * 20000);
const root = `http://127.0.0.1:${port}`;
const apiKey = `review-test-key-${suffix}`;
const reporters = [1,2,3].map(n => ({ id:`review-test-user-${n}-${suffix}`, token:`review-test-token-${n}-${suffix}` }));
let api;
const insertItem = async (id, prompt, status) => {
  await pool.query(`INSERT INTO content_items(id,source_id,external_id,item_type,status,cefr_level,cefr_method,exact_hash)
    VALUES($1,$2,$3,'multiple_choice',$4,'A1','human_review',$5)`, [id, sourceId, id, status, id]);
  await pool.query(`INSERT INTO content_revisions(item_id,revision,prompt,response_json,evaluation_json)
    VALUES($1,1,$2,$3,$4)`, [id, prompt,
    { choices: [{ id: 'a', text: 'Bonjour' }, { id: 'b', text: 'Merci' }], answer: 'a' }, { mode: 'choice' }]);
};
const contentTarget = async id => ({ ...(await pool.query(`SELECT i.id,i.item_type,i.current_revision AS version,i.review_cycle,i.cefr_level,i.status,r.prompt,r.context,r.response_json,r.evaluation_json
  FROM content_items i JOIN content_revisions r ON r.item_id=i.id AND r.revision=i.current_revision WHERE i.id=$1`, [id])).rows[0], kind: 'content' });
const approveAi = async target => {
  for (const stage of [1,2]) await pool.query(`INSERT INTO content_ai_reviews(id,target_kind,target_id,version,stage,verdict,model,findings)
    VALUES($1,$2,$3,$4,$5,'approve',$6,'[]')`, [randomUUID(),target.kind,target.id,reviewVersion(target),stage,`fixture-${stage}`]);
};

try {
  await migrate();
  await pool.query(`INSERT INTO content_sources(id,name,url,license,attribution) VALUES($1,$2,'https://example.test','original','test')`, [sourceId,sourceId]);
  await insertItem(firstId, 'Translate bonjour in this sentence.', 'published');
  await insertItem(nextId, 'Translate bonjour in this sentence!', 'pending_review');
  // FRA-321: a legacy-shaped reading item with no choices to pick from.
  await pool.query(`INSERT INTO content_items(id,source_id,external_id,item_type,status,cefr_level,cefr_method,exact_hash)
    VALUES($1,$2,$1,'reading','pending_review','A1','human_review',$1)`, [blockedId, sourceId]);
  await pool.query(`INSERT INTO content_revisions(item_id,revision,prompt,response_json,evaluation_json) VALUES($1,1,'Lisez cette phrase.',$2,$3)`,
    [blockedId, { answer: 'Une phrase.' }, { mode: 'exact' }]);
  for (const reporter of reporters) {
    await pool.query(`INSERT INTO users(id,email,name,password_hash,password_salt,email_verified)
      VALUES($1,$2,'Reviewer fixture','unused','unused',true)`,[reporter.id,`${reporter.id}@example.test`]);
    await pool.query("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES($1,$2,$3,NOW()+INTERVAL '1 day')",
      [`session-${reporter.id}`,reporter.id,createHash('sha256').update(reporter.token).digest('hex')]);
  }
  api = spawn(process.execPath,['server/index.js'],{env:{...process.env,PORT:String(port),HOST:'127.0.0.1',CONTENT_API_KEY:apiKey,CONTENT_AI_REVIEW_ENABLED:'false'},stdio:'ignore'});
  let healthy = false;
  for (let attempt=0; attempt<100; attempt++) {
    try { if ((await fetch(`${root}/api/health`)).ok) { healthy = true; break; } } catch { /* startup */ }
    await new Promise(resolve => setTimeout(resolve,100));
  }
  assert.ok(healthy,'Review API started');
  assert.equal((await fetch(`${root}/api/content/v1/review/queue?stage=incoming`)).status,401);
  const headers = { 'x-api-key':apiKey, 'content-type':'application/json' };
  assert.equal((await fetch(`${root}/api/content/v1/review/queue?stage=incoming`,{headers})).status,200);
  assert.equal((await fetch(`${root}/api/content/v1/items/${nextId}`)).status,401);
  assert.equal((await fetch(`${root}/api/content/v1/items/${nextId}/publish`,{method:'POST',headers,body:'{}'})).status,409,
    'old direct publication route is closed');
  assert.equal((await fetch(`${root}/api/content/v1/curriculum/review/publish`,{method:'POST',headers,body:'{}'})).status,409,
    'old Learn bulk-publish route is closed');
  assert.equal((await fetch(`${root}/api/content/v1/batches`,{method:'POST',headers,body:JSON.stringify({auto_publish:true})})).status,409,
    'auto_publish cannot bypass AI reviews');
  const first = await contentTarget(firstId);
  let next = await contentTarget(nextId);
  await indexQuestions(pool, [...contentQuestions([first]), ...contentQuestions([next])]);
  const duplicates = await searchQuestionDuplicates(pool, contentQuestions([next]));
  assert.ok(duplicates.some(match => match.other_id === firstId && match.kind === 'exact'));
  assert.ok(structuralReviewErrors({ kind:'content', item_type:'multiple_choice', response_json:{ choices:[{id:'a',text:'Yes'},{id:'b',text:'No'}],answer:'c' } }).length);
  // FRA-300/301: nothing is published that a learner can't answer.
  assert.deepEqual(structuralReviewErrors({ kind:'content', item_type:'reading', response_json:{ answer:'Une phrase.' }, evaluation_json:{ mode:'exact' } }), ["A learner can't answer this item: reading needs at least two choices."]);
  assert.deepEqual(structuralReviewErrors({ kind:'content', item_type:'word_order', response_json:{ tokens:['Il','vient','de','le','marché'], answer:'Il vient du marché.' }, evaluation_json:{ mode:'token_order' } }), ["A learner can't answer this item: the word bank does not build the answer."]);
  assert.deepEqual(structuralReviewErrors({ kind:'content', item_type:'word_order', response_json:{ tokens:['Il','vient','du','marché'], answer:'Il vient du marché.' }, evaluation_json:{ mode:'token_order' } }), []);
  assert.equal((await finalizeContentReview(pool,{items:[{kind:'content',id:nextId,version:reviewVersion(next)}],reviewer:'Test',note:'Checked'})).status,422);
  const inStage = async stage => (await reviewQueue(pool,stage,0,10000)).items.some(item => item.id === nextId);
  // FRA-321: reviewers see why a learner can't answer it, under Needs fixes, and AI review 1 never gets it.
  const blockedIn = async stage => (await reviewQueue(pool,stage,0,10000)).items.find(item => item.id === blockedId);
  assert.equal(await blockedIn('ai_1'),undefined,'an unanswerable item skips AI review 1');
  assert.deepEqual((await blockedIn('needs_fixes'))?.blockers,["A learner can't answer this item: reading needs at least two choices."]);
  assert.deepEqual((await reviewQueue(pool,'ai_1',0,10000)).items.find(item => item.id === nextId)?.blockers,[],'answerable items carry no blockers');
  assert.equal(await inStage('ai_1'),true,'no reviews awaits AI 1');
  assert.equal(await inStage('ai_2'),false,'AI 2 excludes unreviewed items');
  assert.deepEqual(await reviewQueue(pool,'incoming'),await reviewQueue(pool,'ai_1'),'incoming aliases AI 1');
  await pool.query(`INSERT INTO content_ai_reviews(id,target_kind,target_id,version,stage,verdict,model,findings) VALUES($1,'content',$2,$3,1,'approve','fixture','[]')`,[randomUUID(),nextId,reviewVersion(next)]);
  assert.equal(await inStage('ai_1'),false,'first review leaves AI 1');
  assert.equal(await inStage('ai_2'),true,'first review awaits AI 2');
  await pool.query('DELETE FROM content_ai_reviews WHERE target_id=$1',[nextId]);
  await approveAi(next);
  assert.equal((await reviewQueue(pool,'final')).items.some(item => item.id === nextId),true);
  assert.equal(await inStage('ai_2'),false,'AI 2 excludes completed reviews');
  await pool.query("UPDATE content_ai_reviews SET verdict='reject' WHERE target_id=$1 AND stage=2",[nextId]);
  assert.equal(await inStage('needs_fixes'),true,'rejection needs fixes');
  assert.equal(await inStage('final'),false,'rejection cannot appear in final');
  assert.equal(await inStage('ai_2'),false,'AI 2 excludes rejected completed reviews');
  await pool.query("UPDATE content_ai_reviews SET verdict='approve' WHERE target_id=$1 AND stage=2",[nextId]);
  assert.equal((await finalizeContentReview(pool,{items:[{kind:'content',id:nextId,version:reviewVersion(next)}],reviewer:'Test',note:'Checked'})).status,422,
    'exact duplicate cannot be published after both AI approvals');

  await pool.query('UPDATE content_revisions SET prompt=$2 WHERE item_id=$1', [nextId,'What does au revoir mean in English?']);
  next = await contentTarget(nextId);
  assert.equal((await reviewQueue(pool,'incoming')).items.some(item => item.id === nextId),true,
    'editing the question invalidates both previous AI reviews');
  await approveAi(next);
  const published = await finalizeContentReview(pool,{items:[{kind:'content',id:nextId,version:reviewVersion(next)}],reviewer:'Test',note:'Verified answer and level'});
  assert.equal(published.status,200);
  assert.equal((await pool.query('SELECT status FROM content_items WHERE id=$1',[nextId])).rows[0].status,'published');
  assert.ok((await reviewQueue(pool,'published')).items.some(item => item.id === nextId));
  assert.equal((await reviewHistory(pool,await contentTarget(nextId))).length,2,
    'publication status does not erase the two AI decisions');
  const report = async reporter => {
    const response = await fetch(`${root}/api/content/v1/items/${nextId}/report`,{method:'POST',
      headers:{authorization:`Bearer ${reporter.token}`,'content-type':'application/json'},
      body:JSON.stringify({reason:'wrong_answer'})});
    assert.equal(response.status,200);
    return response.json();
  };
  assert.equal((await report(reporters[0])).reports,1);
  assert.equal((await report(reporters[0])).reports,1,'a repeat report is not counted twice');
  assert.equal((await report(reporters[1])).reports,2);
  assert.equal((await report(reporters[2])).demoted,true);
  assert.equal((await pool.query('SELECT review_cycle FROM content_items WHERE id=$1',[nextId])).rows[0].review_cycle,1);
  assert.equal((await fetch(`${root}/api/content/v1/items/${nextId}/report`,{method:'POST',
    headers:{authorization:`Bearer ${reporters[0].token}`,'content-type':'application/json'},
    body:JSON.stringify({reason:'wrong_answer'})})).status,409,'pending questions cannot accrue reports for their next publication cycle');
  assert.equal((await reviewQueue(pool,'incoming')).items.some(item => item.id === nextId),true,
    'learner reports start a new AI review cycle even when question text is unchanged');
  next = await contentTarget(nextId);
  await approveAi(next);
  assert.equal((await finalizeContentReview(pool,{items:[{kind:'content',id:nextId,version:reviewVersion(next)}],reviewer:'Test',note:'Rechecked learner report'})).status,200);
  assert.deepEqual(await report(reporters[0]),{reported:true,reports:1,demoted:false},
    'old reports do not immediately demote a republished question');

  const rawPacks = JSON.parse(await readFile(new URL('../content/curriculum/A1a.lessons.json',import.meta.url),'utf8'));
  const pack = { ...rawPacks[0], topic_id: topicId };
  for (const lesson of Object.values(pack.subtopic_lessons ?? {})) lesson.topic_id = topicId;
  await pool.query("INSERT INTO concepts(id,slug,title,concept_type,level_code,status) VALUES($1,$1,'Review fixture','topic','A1','active')",[topicId]);
  await pool.query("INSERT INTO curriculum_lessons(topic_id,review_status,version,pack_json) VALUES($1,'generated',1,$2)",[topicId,pack]);
  const lessonRow = (await pool.query('SELECT topic_id AS id,version,review_status AS status,pack_json FROM curriculum_lessons WHERE topic_id=$1',[topicId])).rows[0];
  const lesson = { ...lessonRow, kind:'lesson', topic_id:topicId };
  assert.ok(learnQuestions([{topic_id:topicId,review_status:'generated',pack_json:pack}]).length > 0);
  await approveAi(lesson);
  await pool.query(`INSERT INTO content_ai_review_chunks(target_kind,target_id,version,stage,chunk_index,verdict,model,findings) VALUES('lesson',$1,$2,1,0,'approve','fixture','[]')`,[topicId,reviewVersion(lesson)]);
  await pool.query(`INSERT INTO content_ai_review_errors(target_kind,target_id,version,stage) VALUES('lesson',$1,$2,2)`,[topicId,reviewVersion(lesson)]);
  const result = await returnContentReview(pool,{kind:'lesson',id:topicId,version:reviewVersion(lesson),reviewer:'Test',note:'Needs revision'});
  assert.equal(result.status,200);
  assert.equal((await pool.query('SELECT review_status FROM curriculum_lessons WHERE topic_id=$1',[topicId])).rows[0].review_status,'revision_needed');
  await pool.query("UPDATE curriculum_lessons SET review_status='generated' WHERE topic_id=$1",[topicId]);
  const revisedRow = (await pool.query('SELECT topic_id AS id,version,review_status AS status,pack_json FROM curriculum_lessons WHERE topic_id=$1',[topicId])).rows[0];
  const revisedLesson = { ...revisedRow, kind:'lesson', topic_id:topicId };
  assert.equal(reviewVersion(revisedLesson),reviewVersion(lesson),'unchanged requeue keeps the version');
  assert.equal((await reviewHistory(pool,revisedLesson)).length,0,'return removes stale AI approvals');
  for (const table of ['content_ai_review_chunks','content_ai_review_errors']) {
    assert.equal((await pool.query(`SELECT COUNT(*)::int AS count FROM ${table} WHERE target_kind='lesson' AND target_id=$1 AND version=$2`,[topicId,reviewVersion(lesson)])).rows[0].count,0,'return removes saved chunks and retry errors');
  }
  assert.equal((await finalizeContentReview(pool,{items:[{kind:'lesson',id:topicId,version:reviewVersion(revisedLesson)}],reviewer:'Test',note:'Requeued without changes'})).status,422,'stale approvals cannot publish a returned lesson');
  await approveAi(revisedLesson);
  const lessonPublication = await finalizeContentReview(pool,{items:[{kind:'lesson',id:topicId,version:reviewVersion(revisedLesson)}],reviewer:'Test',note:'Verified each answer and lesson level'});
  assert.equal(lessonPublication.status,200,lessonPublication.body.error);
  assert.equal((await pool.query('SELECT review_status FROM curriculum_lessons WHERE topic_id=$1',[topicId])).rows[0].review_status,'published');

  process.env.GROQ_API_KEY = 'fixture-key';
  const calls = [];
  const fakeFetch = async (_url, options) => {
    calls.push(JSON.parse(options.body));
    return { ok:true, json:async () => ({ choices:[{ message:{ content:JSON.stringify({verdict:'approve',findings:[]}) } }] }) };
  };
  assert.equal((await auditWithModel(next,1,[],fakeFetch)).verdict,'approve');
  assert.equal((await auditWithModel(next,2,[],fakeFetch)).verdict,'approve');
  assert.notEqual(calls[0].model,calls[1].model);
  assert.ok(!JSON.stringify(calls[1]).includes('fixture-1'), 'second reviewer cannot see first reviewer output');
  const many = { ...next, response_json: { ...next.response_json, choices: next.response_json.choices } };
  const saved = [];
  await auditWithModel(many,1,[],fakeFetch,[],chunk => { saved.push(chunk); });
  const priorCallCount = calls.length;
  await auditWithModel(many,1,[],fakeFetch,saved);
  assert.equal(calls.length,priorCallCount,'completed review chunks are reused after retry');
  assert.equal((await fetch(`${root}/api/content/v1/items/${nextId}/reject`,{method:'POST',headers,body:JSON.stringify({note:'Reported answer is wrong'})})).status,200);
  assert.equal((await pool.query('SELECT status FROM content_items WHERE id=$1',[nextId])).rows[0].status,'rejected',
    'a reviewer can still take a live reported question offline');
  // FRA-217: exercise real JSONB, unique pending rows and transaction rollback
  // in the existing CI PostgreSQL gate (unit tests cannot prove these).
  const muse={keyId:`fix-muse-${suffix}`,name:'muse-ai-review'};
  const codex={keyId:`fix-codex-${suffix}`,name:'codex-ai-review'};
  for(const identity of [muse,codex]) await pool.query(`INSERT INTO content_api_keys(id,key_hash,name,scopes) VALUES($1,$2,$3,$4)`,
    [identity.keyId,createHash('sha256').update(identity.keyId).digest('hex'),identity.name,['content:ai-review']]);
  await pool.query("UPDATE content_items SET status='revision_needed' WHERE id=$1",[nextId]);
  let fixTarget=await contentTarget(nextId);
  const originalPrompt=fixTarget.prompt;
  const fixFinding={question_id:nextId,issue:'Context',reason:'Specify the arrival.'};
  const proposalInput={kind:'content',id:nextId,version:reviewVersion(fixTarget),type:'revision',
    revision_json:{...revisionForTarget(fixTarget),prompt:'Choose a greeting on arrival in Montréal.'},
    findings:[{finding:fixFinding,verdict:'addressed',reason:'Added arrival.'}]};
  await pool.query('DELETE FROM content_ai_reviews WHERE target_kind=$1 AND target_id=$2 AND version=$3',['content',nextId,proposalInput.version]);
  for(const [stage,verdict,model,findings] of [[1,'approve',muse.name,[]],[2,'reject',codex.name,[fixFinding]]])
    await pool.query(`INSERT INTO content_ai_reviews(id,target_kind,target_id,version,stage,verdict,model,findings) VALUES($1,'content',$2,$3,$4,$5,$6,$7)`,
      [randomUUID(),nextId,proposalInput.version,stage,verdict,model,JSON.stringify(findings)]);
  const concurrent=await Promise.all([proposeContentFix(pool,proposalInput,muse),proposeContentFix(pool,proposalInput,muse)]);
  assert.deepEqual(concurrent.map(result=>result.status).sort(),[201,409],'one pending proposal under concurrent requests');
  const proposal=concurrent.find(result=>result.status===201).body;
  const decide={kind:'content',id:nextId,version:proposalInput.version,proposal_id:proposal.id,reviewer:'Integration',note:'Checked context.'};
  assert.equal((await rejectContentFix(pool,decide)).status,200);
  assert.equal((await proposeContentFix(pool,proposalInput,muse)).status,409,'rejected revision cannot repeat after JSONB roundtrip');
  proposalInput.revision_json.prompt='Choose a greeting when arriving in Québec.';
  const revisedProposal=await proposeContentFix(pool,proposalInput,muse);
  assert.equal(revisedProposal.status,201,revisedProposal.body.error);
  const accepted=await acceptContentFix(pool,{...decide,proposal_id:revisedProposal.body.id});
  assert.equal(accepted.status,200,accepted.body.error);
  fixTarget=await contentTarget(nextId);
  assert.equal(fixTarget.status,'pending_review');
  assert.equal(accepted.body.version,reviewVersion(fixTarget));
  assert.equal((await pool.query('SELECT prompt FROM content_revisions WHERE item_id=$1 AND revision=$2',[nextId,fixTarget.version-1])).rows[0].prompt,originalPrompt,'original revision is immutable');
  assert.equal((await pool.query('SELECT metadata_json FROM content_revisions WHERE item_id=$1 AND revision=$2',[nextId,fixTarget.version])).rows[0].metadata_json.fixed_by,'muse');
  assert.equal((await reviewHistory(pool,fixTarget)).length,0);
  for(const stage of [1,2]) {
    const check={kind:'content',id:nextId,version:accepted.body.version,stage};
    assert.equal((await claimAiReview(pool,check,muse)).status,409);
    assert.equal((await submitAiReview(pool,{...check,verdict:'approve',findings:[]},muse)).status,409);
  }
  assert.ok(!(await aiReviewQueue(pool,'ai_1',0,10000,muse)).items.some(item=>item.id===nextId));
  assert.ok((await aiReviewQueue(pool,'ai_1',0,10000,codex)).items.some(item=>item.id===nextId));
  assert.equal((await pool.query("SELECT COUNT(*)::int AS count FROM content_final_reviews WHERE target_id=$1 AND action='fix_accepted'",[nextId])).rows[0].count,1);
  // Lesson pack key order sent by the agent differs from PostgreSQL JSONB order.
  await pool.query("UPDATE curriculum_lessons SET review_status='revision_needed' WHERE topic_id=$1",[topicId]);
  const currentLesson={...(await pool.query('SELECT topic_id AS id,version,review_status AS status,pack_json FROM curriculum_lessons WHERE topic_id=$1',[topicId])).rows[0],kind:'lesson',topic_id:topicId};
  const lessonProposal=await proposeContentFix(pool,{kind:'lesson',id:topicId,version:reviewVersion(currentLesson),type:'revision',
    revision_json:{pack_json:{explanation:'A revised lesson about greetings.',...Object.fromEntries(Object.entries(currentLesson.pack_json).filter(([key])=>key!=='explanation'))}},findings:[]},muse);
  assert.equal(lessonProposal.status,201,lessonProposal.body.error);
  const lessonFix=await acceptContentFix(pool,{kind:'lesson',id:topicId,version:reviewVersion(currentLesson),proposal_id:lessonProposal.body.id,reviewer:'Integration'});
  assert.equal(lessonFix.status,200,lessonFix.body.error);
  const storedLesson={...(await pool.query('SELECT topic_id AS id,version,review_status AS status,pack_json FROM curriculum_lessons WHERE topic_id=$1',[topicId])).rows[0],kind:'lesson',topic_id:topicId};
  assert.equal(lessonFix.body.version,reviewVersion(storedLesson),'fixer link uses the persisted JSONB hash');
  assert.equal((await claimAiReview(pool,{kind:'lesson',id:topicId,version:lessonFix.body.version,stage:1},muse)).status,409);
  console.log('AI review integration passed: indexed duplicates, revision gate, final publication, Learn revision, independent models, agent proposals, concurrent pending uniqueness, immutable fixes, fixer exclusion and persisted lesson hashes.');
} finally {
  api?.kill();
  await pool.query('DELETE FROM content_fix_proposals WHERE target_id=ANY($1)',[[nextId,topicId]]);
  await pool.query('DELETE FROM content_ai_review_claims WHERE target_id=ANY($1)',[[nextId,topicId,blockedId]]);
  await pool.query('DELETE FROM content_api_keys WHERE id=ANY($1)',[[`fix-muse-${suffix}`,`fix-codex-${suffix}`]]);
  await pool.query('DELETE FROM content_final_reviews WHERE target_id=ANY($1)',[[firstId,nextId,topicId]]);
  await pool.query('DELETE FROM content_ai_reviews WHERE target_id=ANY($1)',[[firstId,nextId,topicId,blockedId]]);
  await pool.query('DELETE FROM content_ai_review_chunks WHERE target_id=ANY($1)',[[firstId,nextId,topicId]]);
  await pool.query('DELETE FROM content_ai_review_errors WHERE target_id=ANY($1)',[[firstId,nextId,topicId]]);
  await pool.query('DELETE FROM content_reports WHERE item_id=ANY($1)',[[firstId,nextId]]);
  await pool.query('DELETE FROM sessions WHERE user_id=ANY($1)',[reporters.map(reporter=>reporter.id)]);
  await pool.query('DELETE FROM users WHERE id=ANY($1)',[reporters.map(reporter=>reporter.id)]);
  await pool.query('DELETE FROM question_search_index WHERE owner_id=ANY($1)',[[firstId,nextId,topicId,blockedId]]);
  await pool.query('DELETE FROM curriculum_lessons WHERE topic_id=$1',[topicId]);
  await pool.query('DELETE FROM concepts WHERE id=$1',[topicId]);
  await pool.query('DELETE FROM content_revisions WHERE item_id=ANY($1)',[[firstId,nextId,blockedId]]);
  await pool.query('DELETE FROM content_items WHERE id=ANY($1)',[[firstId,nextId,blockedId]]);
  await pool.query('DELETE FROM content_sources WHERE id=$1',[sourceId]);
  await pool.end();
}
