import { validateBatch } from '../server/content-contract.js';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { authenticateContentKey } from '../server/content-key.js';
import { claimAiReview, submitAiReview, aiReviewQueue, reviewVersion, questionsForTarget, validateAiVerdict, runOneContentReview, auditWithModel, lessonReviewContext, textbookFindingIds, publishBlockers } from '../server/ai-content-review.js';

const muse = {keyId:'muse',name:'muse-ai-review',scopes:['content:ai-review']};
const codex = {keyId:'codex',name:'codex-ai-review',scopes:['content:ai-review']};
const claude = {keyId:'claude',name:'claude-ai-review',scopes:['content:ai-review']};
// Ephemeral credentials are generated in memory and never printed or persisted.
const supplied = randomBytes(32).toString('hex');
for (const [scopes,scope,allowed] of [
  [['content:ai-review'],'content:review',false],
  [['content:review'],'content:ai-review',false],
  [['content:ai-review'],'content:ai-review',true],
]) {
  const identity = await authenticateContentKey(async sql => {
    assert.ok(sql.includes('revoked_at IS NULL'));
    return [{id:'id',name:'codex-ai-review',scopes}];
  },supplied,scope);
  assert.equal(Boolean(identity),allowed);
}
assert.equal(await authenticateContentKey(async () => [],supplied,'content:ai-review'),null);
const target = {kind:'content',id:'item',item_type:'multiple_choice',version:1,review_cycle:0,
  cefr_level:'A1',status:'pending_review',creator:'human',prompt:'Bonjour ?',
  response_json:{choices:[{id:'a',text:'Bonjour'},{id:'b',text:'Merci'}],answer:'a'},evaluation_json:{mode:'choice'}};
let claim;
let reviews = [];
let busy = false;
let duplicateOptionsChecked = false;
let duplicateRows = [];
const client = {
  release() {},
  async query(sql,params=[]) {
    if (['BEGIN','COMMIT','ROLLBACK'].includes(sql)) return {rows:[]};
    if (sql.includes('SELECT question_count')) return {rows:[{question_count:1}]};
    if (sql.includes('pg_advisory_unlock')) return {rows:[]};
    if (sql.includes('FROM content_ai_review_errors')) return {rows:[]};
    if (sql.includes('pg_try_advisory')) return {rows:[{locked:!busy}]};
    if (sql.includes('FROM content_items')) return {rows:[{...target}]};
    if (sql.includes('FROM curriculum_lessons') || sql.includes('FROM exercise_items')) return {rows:[]};
    if (sql.includes('FROM content_ai_reviews')) return {rows:reviews};
    if (sql.startsWith('INSERT INTO content_ai_reviews')) {
      reviews.push({stage:params[4],verdict:params[5],model:params[6],findings:JSON.parse(params[7]),target_id:target.id,version:params[3]});
      return {rows:[]};
    }
    if (sql.startsWith('INSERT INTO content_ai_review_claims')) {
      claim = {reviewer_key_id:params[4],claimed_by:params[5],expires_at:new Date(Date.now()+3600000)};
      return {rows:[claim]};
    }
    if (sql.startsWith('DELETE FROM content_ai_review_claims')) {claim=undefined; return {rows:[]};}
    if (sql.includes('FROM content_ai_review_claims') && !sql.includes('target_kind=$1')) return {rows:claim && claim.expires_at>Date.now() ? [{...claim,target_kind:target.kind,target_id:target.id,version:reviewVersion(target),stage:reviews.length ? 2 : 1}] : []};
    if (sql.includes('FROM content_ai_review_claims')) return {rows:claim && claim.expires_at>Date.now() ? [claim] : []};
    if (sql.includes('FROM question_search_index')) {
      assert.equal(params[5],true); assert.ok(sql.includes("status<>'rejected'")); duplicateOptionsChecked=true;
      return {rows:duplicateRows};
    }
    throw new Error(`Unexpected query: ${sql}`);
  },
};
const pool = {...client, async connect() {return client;}};
const input = {kind:'content',id:target.id,version:reviewVersion(target),stage:1};
assert.equal((await claimAiReview(pool,input,muse)).status,200);
assert.equal((await claimAiReview(pool,input,codex)).status,409);
claim.expires_at = new Date(0);
assert.equal((await claimAiReview(pool,input,codex)).status,200);
assert.equal((await claimAiReview(pool,input,codex)).status,200);
assert.equal((await submitAiReview(pool,{...input,verdict:'reject',findings:[]},codex)).status,422);
assert.equal((await submitAiReview(pool,{...input,version:'stale',verdict:'approve',findings:[]},codex)).status,409);
target.creator='codex';
assert.equal((await submitAiReview(pool,{...input,verdict:'approve',findings:[]},codex)).status,422);
assert.equal((await claimAiReview(pool,input,codex)).status,422);
// FRA-341: a Claude-authored item is closed to the Claude key. It can't claim
// the stage either, so it never holds it from Muse and Codex.
target.creator='claude';
const codexClaim = claim;
claim = undefined;
assert.equal((await claimAiReview(pool,input,claude)).status,422);
assert.equal(claim,undefined);
assert.equal((await submitAiReview(pool,{...input,verdict:'approve',findings:[]},claude)).status,422);
claim = codexClaim;
target.creator='human';
assert.equal((await submitAiReview(pool,{...input,reviewer:'human',verdict:'approve',findings:[]},codex)).status,422);
const verdict = {...input,verdict:'approve',findings:[]};
assert.equal((await submitAiReview(pool,verdict,codex)).status,200);
assert.equal(claim,undefined);
assert.equal((await submitAiReview(pool,verdict,codex)).status,200);
assert.equal(reviews.length,1);
assert.equal((await submitAiReview(pool,{...input,verdict:'reject',findings:[{question_id:questionsForTarget(target)[0].id,issue:'wrong',reason:'wrong answer'}]},codex)).status,409);
// JSONB can reorder object properties: identical findings must still replay.
reviews=[];
const rejected={...input,verdict:'reject',findings:[{question_id:questionsForTarget(target)[0].id,issue:'wrong',reason:'STAGE_ONE_SECRET'}]};
assert.equal((await submitAiReview(pool,rejected,codex)).status,200);
reviews[0].findings=reviews[0].findings.map(({reason,issue,question_id}) => ({reason,issue,question_id}));
assert.equal((await submitAiReview(pool,rejected,codex)).status,200);
assert.equal(reviews.length,1);
const queue = await aiReviewQueue(pool,'ai_2');
assert.equal(queue.items.length,1);
// The Claude key's queue leaves out Claude-authored items; Muse still gets them.
target.creator='claude';
assert.equal((await aiReviewQueue(pool,'ai_2',0,50,claude)).items.length,0);
assert.equal((await aiReviewQueue(pool,'ai_2',0,50,muse)).items.length,1);
target.creator='human';
assert.ok(!JSON.stringify(queue).includes('STAGE_ONE_SECRET'));
assert.equal(queue.items[0].reviews,undefined);
assert.ok(duplicateOptionsChecked);
duplicateRows=[{...questionsForTarget(target)[0],id:'other',ownerId:'other',status:'pending_review'},
  {...questionsForTarget(target)[0],id:'rejected',ownerId:'rejected',status:'rejected'}];
const duplicates=(await aiReviewQueue(pool,'ai_2')).items[0].duplicates;
assert.equal(duplicates.length,1);
assert.equal(duplicates[0].other_status,'pending_review');
duplicateRows=[];
assert.equal((await aiReviewQueue(pool,'ai_1')).items.length,0);
reviews.push({...reviews[0],stage:2});
assert.equal((await aiReviewQueue(pool,'ai_2')).items.length,0);
busy=true;
assert.equal((await claimAiReview(pool,input,muse)).status,409);
busy=false;target.status='published';
assert.equal((await submitAiReview(pool,verdict,codex)).status,422);
for (const finding of [{question_id:'missing',issue:'a',reason:'b'},{question_id:questionsForTarget(target)[0].id,issue:' ',reason:'b'}]) {
  assert.throws(() => validateAiVerdict({verdict:'reject',findings:[finding]},questionsForTarget(target)));
}
const capped=validateAiVerdict({verdict:'reject',findings:[{question_id:questionsForTarget(target)[0].id,issue:'x'.repeat(121),reason:'x'.repeat(1001)}]},questionsForTarget(target));
assert.equal(capped.findings[0].issue.length,120);assert.equal(capped.findings[0].reason.length,1000);
const batch={schema_version:'content.v1',batch_id:'creator-test',idempotency_key:'creator-test-batch',
  source:{id:'test',name:'test',url:'https://example.test',license:'CC0',attribution:'test'},
  items:[{external_id:'test',type:'cloze',cefr:{level:'A1',method:'human_review'},prompt:'Bonjour',response:{answer:'Bonjour'},evaluation:{mode:'exact'}}]};
for (const creator of ['human','muse','codex','claude',undefined]) assert.equal(validateBatch({...batch,creator}).valid,true);
for (const creator of ['other',null,42]) assert.equal(validateBatch({...batch,creator}).valid,false);
// Exercise the actual route guards without importing the production server or DB.
const source = await readFile(new URL('../server/index.js',import.meta.url),'utf8');
const routes = source.slice(source.indexOf("            if (['/api/content/v1/review/ai-queue'"),source.indexOf("            if (u.pathname === '/api/content/v1/review/return'"));
for (const [path,scopes] of [['finalize',['content:ai-review']],['ai-verdict',['content:review']]]) {
  const result = await runInNewContext(`(async () => { ${routes} })()`, {
    u:new URL(`https://example.test/api/content/v1/review/${path}`),req:{method:'POST'},res:{},
    apiKey:async (req,scope) => authenticateContentKey(async () => [{id:'id',name:'name',scopes}],supplied,scope),
    json:(res,status,body) => ({status,body}),
  });
  assert.equal(result.status,401,`${path} rejects the other scope before touching handlers`);
}
// The worker must skip both a claimed first stage and a claimed second stage.
target.status='pending_review';
const priorEnabled=process.env.CONTENT_AI_REVIEW_ENABLED;
const priorGroq=process.env.GROQ_API_KEY;
try {
  process.env.CONTENT_AI_REVIEW_ENABLED='true';
  process.env.GROQ_API_KEY=randomBytes(32).toString('hex');
  for (const stage of [1,2]) {
    reviews=stage===1 ? [] : [{stage:1,version:reviewVersion(target),target_id:target.id,verdict:'approve',model:muse.name,findings:[]}];
    claim={reviewer_key_id:codex.keyId,expires_at:new Date(Date.now()+3600000)};
    const result=await runOneContentReview(pool,async () => {throw new Error('Claimed stage must never call provider');});
    assert.equal(result.idle,true);
    assert.ok(claim,'worker preserves claim');
  }
} finally {
  if (priorEnabled===undefined) delete process.env.CONTENT_AI_REVIEW_ENABLED; else process.env.CONTENT_AI_REVIEW_ENABLED=priorEnabled;
  if (priorGroq===undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY=priorGroq;
}
// FRA-293: textbook teaching text is reviewed with the lesson. Reviewers get
// every block, the first chunk carries them, and findings may name one.
{
  const packs = JSON.parse(await readFile(new URL('../content/curriculum/A2.lessons.json', import.meta.url), 'utf8'));
  const pack = packs.find(row => row.topic_id === 'A2-10');
  const lessonTarget = { kind: 'lesson', id: 'A2-10', topic_id: 'A2-10', version: pack.version, status: 'generated', review_status: 'generated', pack_json: pack };
  const context = lessonReviewContext(pack);
  const taught = Object.keys(pack.subtopic_lessons).filter(id => pack.subtopic_lessons[id].textbook);
  assert.ok(taught.length > 0, 'the pilot topic carries textbook blocks');
  assert.deepEqual(Object.keys(context.textbooks).sort(), taught.sort(), 'every textbook block reaches the reviewer');
  assert.equal(lessonReviewContext({ ...pack, subtopic_lessons: {} }).textbooks, undefined, 'no textbooks key without blocks');
  const ids = textbookFindingIds(lessonTarget);
  const finding = { question_id: ids[0], issue: 'Wrong preposition', reason: 'The table says *entrer à*.' };
  assert.throws(() => validateAiVerdict({ verdict: 'reject', findings: [finding] }, questionsForTarget(lessonTarget)), 'textbook findings need the lesson\'s textbook IDs');
  assert.equal(validateAiVerdict({ verdict: 'reject', findings: [finding] }, questionsForTarget(lessonTarget), ids).findings[0].question_id, ids[0]);
  assert.throws(() => validateAiVerdict({ verdict: 'reject', findings: [{ ...finding, question_id: 'textbook:B1-1-1' }] }, questionsForTarget(lessonTarget), ids), 'unknown textbook IDs are refused');
  const priorKey = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = 'fixture-key';
  try {
    const payloads = [];
    const rejectTextbook = async (_url, options) => {
      const payload = JSON.parse(JSON.parse(options.body).messages[1].content);
      payloads.push(payload);
      const verdict = payload.lesson.textbooks ? { verdict: 'reject', findings: [finding] } : { verdict: 'approve', findings: [] };
      return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify(verdict) } }] }) };
    };
    const audit = await auditWithModel(lessonTarget, 1, [], rejectTextbook);
    assert.ok(payloads.length > 1, 'the pilot lesson spans several chunks');
    assert.deepEqual(Object.keys(payloads[0].lesson.textbooks).sort(), taught.sort(), 'the first chunk carries the textbooks');
    assert.ok(payloads.slice(1).every(payload => !payload.lesson.textbooks), 'later chunks do not repeat them');
    assert.equal(audit.verdict, 'reject', 'a textbook finding rejects the lesson');
    assert.equal(audit.findings[0].question_id, ids[0]);
  } finally {
    if (priorKey === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = priorKey;
  }
}
// FRA-344: a build's word bank fixes its answer (gender, tu/vous), so the
// reviewer sees the exact tiles, through the corpus and in the request.
{
  const packs = JSON.parse(await readFile(new URL('../content/curriculum/A1a.lessons.json', import.meta.url), 'utf8'));
  const pack = packs.find(row => row.topic_id === 'A1-01');
  const lessonTarget = { kind: 'lesson', id: 'A1-01', topic_id: 'A1-01', version: pack.version, status: 'generated', review_status: 'generated', pack_json: pack };
  const build = Object.values(pack.subtopic_lessons).flatMap(lesson => lesson.mastery).find(question => question.word_bank?.length);
  assert.ok(build, 'the fixture has a build with a word bank');
  const corpus = questionsForTarget(lessonTarget).find(question => question.id.endsWith(`:mastery:${build.id}`));
  assert.deepEqual(corpus.word_bank, build.word_bank, 'the corpus keeps the tiles');
  const priorKey = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = 'fixture-key';
  try {
    const sent = [];
    await auditWithModel(lessonTarget, 1, [], async (_url, options) => {
      sent.push(...JSON.parse(JSON.parse(options.body).messages[1].content).questions);
      return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ verdict: 'approve', findings: [] }) } }] }) };
    });
    assert.deepEqual(sent.find(question => question.id === corpus.id).word_bank, build.word_bank, 'the request carries the tiles');
    assert.ok(sent.filter(question => !question.id.includes(':mastery:')).every(question => !('word_bank' in question)), 'no empty word_bank on other questions');
  } finally {
    if (priorKey === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = priorKey;
  }
}
console.log('AI reviewer tests passed: scopes, revocation, claims, expiry, worker exclusion, blindness, creator, validation, versions, idempotency.');
// FRA-321: an item a learner can't answer never reaches AI review. The worker
// skips it, agents are not offered it, and a claim or verdict is refused.
Object.assign(target,{item_type:'reading',status:'pending_review',response_json:{answer:'Une phrase.'},evaluation_json:{mode:'exact'}});
reviews=[];claim=undefined;
try {
  process.env.CONTENT_AI_REVIEW_ENABLED='true';
  process.env.GROQ_API_KEY=randomBytes(32).toString('hex');
  const result=await runOneContentReview(pool,async () => {throw new Error('An unanswerable item must never reach the provider');});
  assert.equal(result.idle,true);
} finally {
  if (priorEnabled===undefined) delete process.env.CONTENT_AI_REVIEW_ENABLED; else process.env.CONTENT_AI_REVIEW_ENABLED=priorEnabled;
  if (priorGroq===undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY=priorGroq;
}
assert.equal((await aiReviewQueue(pool,'ai_1')).items.length,0,'agents are not offered it');
const blockedInput={kind:'content',id:target.id,version:reviewVersion(target),stage:1};
const blockedClaim=await claimAiReview(pool,blockedInput,muse);
assert.equal(blockedClaim.status,422);
assert.match(blockedClaim.body.error,/^Fix this before review: .*reading needs at least two choices/);
assert.equal((await submitAiReview(pool,{...blockedInput,verdict:'approve',findings:[]},muse)).status,422);
assert.equal(claim,undefined,'no claim was taken');
assert.equal(reviews.length,0,'no verdict was stored');
// A malformed choice (null) is skipped, not dereferenced: the queue and the
// runner call publishBlockers on every target, so one bad row can't stop them.
const mc=(choices,answer)=>({kind:'content',item_type:'multiple_choice',response_json:{choices,answer},evaluation_json:{mode:'choice'}});
assert.deepEqual(publishBlockers(mc([{id:'b',text:'Non'},null,{id:'a',text:'Oui'}],'a')),[]);
assert.deepEqual(publishBlockers(mc([{id:'b',text:'Non'},null,{id:'a',text:'Oui'}],'z')),["A learner can't answer this item: multiple_choice needs an answer that names one of its choices."]);
assert.deepEqual(publishBlockers(mc([{id:'a',text:'Ça va ?'},{id:'b',text:'Non'}],'ça va')),[],'the grader accepts the choice text, so publishing does too');
// Legacy drills are blocked whatever their answer: their formats are
// unanswerable as shipped and no longer served (FRA-321).
assert.deepEqual(publishBlockers({kind:'drill',answer:'a',choices_json:[{id:'a',text:'Bonjour'}]}),
  ['Legacy drills are no longer served and cannot be published.']);
console.log('AI reviewer tests passed: scopes, revocation, claims, expiry, worker exclusion, blindness, creator, validation, versions, idempotency, unanswerable items held back, malformed choices skipped.');
