import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { runInNewContext } from 'node:vm';
import { createHash } from 'node:crypto';
import { deleteContentReview } from '../server/ai-content-review.js';
import { authenticateContentKey } from '../server/content-key.js';

// Exercise the actual route block and real key-scope authenticator without
// starting the application bootstrap (which imports and modifies content).
const source = await readFile(new URL('../server/index.js', import.meta.url), 'utf8');
const route = source.slice(source.indexOf("            if (u.pathname === '/api/content/v1/review/delete'"),
  source.indexOf("            if (u.pathname === '/api/content/v1/review/finalize'"));
assert.ok(route.includes("apiKey(req,'content:review')"));
const tables = ['content_ai_review_errors','content_ai_review_chunks','content_ai_reviews',
  'content_ai_review_claims','content_fix_proposals','content_final_reviews','question_search_index',
  'content_revisions','content_concepts','content_tags','media_assets','content_duplicates',
  'content_reviews','learner_item_state','content_items','content_reports','learning_attempts'];
const hash = value => createHash('sha256').update(value).digest('hex');
const keys = [{id:'human',name:'human',key_hash:hash('human-secret'),scopes:['content:review']},
  {id:'ai',name:'codex-ai-review',key_hash:hash('ai-secret'),scopes:['content:ai-review']}];

async function routeCall(pool, input, key='human-secret') {
  return runInNewContext(`(async()=>{${route}})()`, {
    u:new URL('http://localhost/api/content/v1/review/delete'),req:{method:'POST',headers:{'x-api-key':key}},res:{},pool,
    apiKey:(req, scope)=>authenticateContentKey(async (sql,p)=>keys.filter(row=>row.key_hash===p[0]),req.headers['x-api-key'],scope),
    body:async()=>{if(input==='malformed') throw new SyntaxError('Invalid JSON');return input;},
    deleteContentReview,json:(res,status,body)=>({status,body}),
  });
}

// Always-run transaction/error tests, including verification failure rollback.
let statements, present, attempts, residual, cascade;
function reset() {statements=[];present=true;attempts=false;residual=false;cascade=true;}
const client={release(){statements.push('release');},async query(sql,p) {
  statements.push(sql);
  if(sql.startsWith('SELECT id FROM content_items')) return {rows:present?[{id:p[0]}]:[]};
  if(sql.startsWith('SELECT 1 FROM learning_attempts')) return {rows:attempts?[{}]:[]};
  if(sql.includes('FROM pg_constraint')) return {rows:cascade?[{}]:[]};
  if(sql.startsWith('SELECT count(*)')) return {rows:[{count:residual && sql.includes('content_ai_reviews')?1:0}]};
  return {rows:[]};
}};
const pool={async connect(){return client;}};
reset();
for(const key of ['', 'bad-secret', 'ai-secret']) assert.equal((await routeCall(pool,{kind:'content',id:'scratch'},key)).status,401);
assert.equal(statements.length,0,'unauthorized requests never connect');
for(const input of [null,{}, {kind:'exam',id:'scratch'},{kind:'content',id:''},{kind:'content',id:42},{kind:'content',id:' x '},'malformed'])
  assert.equal((await routeCall(pool,input)).status,400);
assert.equal(statements.length,0,'bad inputs never connect');
const request={kind:'content',id:'scratch'};
present=false;assert.equal((await routeCall(pool,request)).status,404);
reset();attempts=true;assert.equal((await routeCall(pool,request)).status,409);
assert.ok(!statements.some(sql=>sql.startsWith('DELETE')));
reset();residual=true;assert.equal((await routeCall(pool,request)).status,500);
assert.ok(statements.includes('ROLLBACK'));assert.ok(!statements.includes('COMMIT'));
reset();const result=await routeCall(pool,request);assert.equal(result.status,200);
assert.deepEqual(Object.keys(result.body.verified),tables);
assert.ok(Object.values(result.body.verified).every(count=>count===0));
assert.equal(statements[1],'SELECT pg_advisory_xact_lock(194, 3)');
assert.ok(statements[2].endsWith('FOR UPDATE'));
assert.deepEqual(statements.filter(sql=>sql.startsWith('DELETE')).map(sql=>sql.split(' ')[2]),tables.slice(0,15));
reset();cascade=false;assert.equal((await routeCall(pool,request)).status,200);
assert.ok(statements.indexOf('DELETE FROM content_reports WHERE item_id=$1') < statements.indexOf('DELETE FROM content_items WHERE id=$1'));
reset();
await assert.rejects(deleteContentReview({async connect(){return {...client,async query(sql,p){if(sql.startsWith('DELETE FROM content_tags')) throw new Error('fixture SQL failure');return client.query(sql,p);}};}},request),/fixture SQL failure/);
assert.ok(statements.includes('ROLLBACK'));assert.ok(statements.includes('release'));assert.ok(!statements.includes('COMMIT'));
console.log('Content delete unit tests passed: validation, scope, lock, guard, order, verification, fallback and rollback.');

if (process.argv.includes('--db')) {
  // This test provisions its own tables only in an EMPTY, explicitly named local
  // scratch database. It never reads DATABASE_URL or application configuration.
  const url=new URL(process.env.TEST_DATABASE_URL || 'postgres://invalid');
  assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname),'Local database only');
  assert.match(url.pathname,/^\/fra217_delete_[a-z0-9_]*test$/,'Dedicated scratch database required');
  const {default:pg}=await import('pg');
  const db=new pg.Pool({connectionString:url.href});
  const schema=await readFile(new URL('../supabase/schema.sql',import.meta.url),'utf8');
  const created=[];
  const fixtureTables=['users','cefr_levels','content_sources','concepts','tags','content_batches',
    'content_items','content_revisions','content_concepts','content_tags','media_assets','content_duplicates',
    'content_reviews','content_api_keys','learning_attempts','learner_item_state','speech_transcriptions',
    ...tables.slice(0,7)];
  let server;
  try {
    assert.equal((await db.query("SELECT tablename FROM pg_tables WHERE schemaname='public'")).rows.length,0,'Scratch DB must be empty');
    for(const table of fixtureTables) {
      const match=schema.match(new RegExp(`CREATE TABLE (?:IF NOT EXISTS )?public\\.${table} \\([\\s\\S]*?\\n\\);`));
      assert.ok(match,table);
      // Schema-of-record uses dump placeholder ARRAY for this one column.
      await db.query(match[0].replace('scopes ARRAY','scopes text[]'));created.push(table);
    }
    const reports=await readFile(new URL('../supabase/migrations/001_content_reports.sql',import.meta.url),'utf8');
    await db.query(reports);created.push('content_reports');
    await db.query("INSERT INTO users(id,email,name,password_hash,password_salt) VALUES('user','scratch@example.invalid','Scratch','unused','unused')");
    await db.query("INSERT INTO cefr_levels VALUES('B1',3)");
    await db.query("INSERT INTO content_sources(id,name,url,license,attribution) VALUES('source','Scratch','https://example.invalid','test','test')");
    await db.query("INSERT INTO concepts(id,concept_type,slug,title) VALUES('concept','test','test','Test')");
    await db.query("INSERT INTO tags(id,slug,label) VALUES('tag','test','Test')");
    await db.query("INSERT INTO content_api_keys(id,key_hash,name,scopes) VALUES('ai','hash','test',ARRAY['content:ai-review'])");
    const insertItem=async id=>db.query("INSERT INTO content_items(id,source_id,external_id,item_type,cefr_level,cefr_method,exact_hash) VALUES($1,'source',$1,'multiple_choice','B1','test',$1)",[id]);
    const seed=async id=>{
      await insertItem(id);
      for(const version of ['v1','v2']) {
        const params=[id,version];
        await db.query("INSERT INTO content_ai_reviews(id,target_kind,target_id,version,stage,verdict,model,findings) VALUES($1||$2,'content',$1,$2,1,'reject','test','[]')",params);
        await db.query("INSERT INTO content_ai_review_chunks(target_kind,target_id,version,stage,chunk_index,verdict,model,findings) VALUES('content',$1,$2,1,0,'reject','test','[]')",params);
        await db.query("INSERT INTO content_ai_review_errors(target_kind,target_id,version,stage) VALUES('content',$1,$2,1)",params);
        await db.query("INSERT INTO content_ai_review_claims(target_kind,target_id,version,stage,reviewer_key_id,reviewer_name,expires_at) VALUES('content',$1,$2,1,'ai','test',NOW())",params);
        await db.query("INSERT INTO content_fix_proposals(id,target_kind,target_id,version,type,fixed_by,findings) VALUES($1||$2,'content',$1,$2,'assessment','muse','[]')",params);
        await db.query("INSERT INTO content_final_reviews(id,target_kind,target_id,version,reviewer,note) VALUES($1||$2,'content',$1,$2,'test','test')",params);
      }
      await db.query("INSERT INTO content_revisions(item_id,revision,prompt,response_json,evaluation_json) VALUES($1,1,'Scratch','{}','{}')",[id]);
      await db.query("INSERT INTO content_concepts(item_id,concept_id) VALUES($1,'concept')",[id]);
      await db.query("INSERT INTO content_tags(item_id,tag_id) VALUES($1,'tag')",[id]);
      await db.query("INSERT INTO media_assets(id,item_id,kind,url) VALUES($1,$1,'audio','https://example.invalid')",[id]);
      await db.query("INSERT INTO content_reviews(id,item_id,action) VALUES($1,$1,'reject')",[id]);
      await db.query("INSERT INTO learner_item_state(user_id,item_id) VALUES('user',$1)",[id]);
      await db.query("INSERT INTO content_reports(id,item_id,user_id,reason) VALUES($1,$1,'user','test')",[id]);
      await db.query("INSERT INTO content_duplicates(id,item_id,candidate_item_id,similarity) VALUES($1,$1,'neighbor',0.9),($1||'-reverse','neighbor',$1,0.9)",[id]);
      await db.query("INSERT INTO question_search_index(kind,question_id,owner_id,status,prompt,normalized_task,exact_hash) VALUES('content',$1,'neighbor','pending_review','test','test',$1),('content',$1||'-owned',$1,'pending_review','test','test',$1)",[id]);
    };
    await insertItem('neighbor');
    // Unrelated kind with a coincident ID must survive.
    await db.query("INSERT INTO content_ai_reviews VALUES('other-kind','exam','scratch','v1',1,'approve','test','[]',NOW())");
    await seed('scratch');
    await seed('guarded');
    await db.query("INSERT INTO learning_attempts(id,user_id,item_id,revision,response_json,evaluation_json) VALUES('attempt','user','guarded',1,'{}','{}')");
    const counts=async()=>{
      const result={};
      for(const table of tables) result[table]=(await db.query(`SELECT count(*)::integer AS n FROM ${table}`)).rows[0].n;
      return result;
    };
    // Local HTTP transport invokes the exact production route with real DB auth.
    server=createServer(async(req,res)=>{
      try {
        const result=await runInNewContext(`(async()=>{${route}})()`,{
          u:new URL(req.url,'http://localhost'),req,res,pool:db,deleteContentReview,
          apiKey:(req,scope)=>authenticateContentKey(async(sql,p)=>(await db.query(sql.replace('?', '$1'),p)).rows,req.headers['x-api-key'],scope),
          body:async(req)=>{let text='';for await(const chunk of req) text+=chunk;return JSON.parse(text);},
          json:(res,status,body)=>({status,body}),
        });
        res.writeHead(result.status,{'Content-Type':'application/json'});res.end(JSON.stringify(result.body));
      } catch(error) {res.writeHead(500);res.end(JSON.stringify({error:error.message}));}
    });
    await db.query("INSERT INTO content_api_keys(id,key_hash,name,scopes) VALUES('human',$1,'test',ARRAY['content:review'])",[hash('human-secret')]);
    await db.query("UPDATE content_api_keys SET key_hash=$1 WHERE id='ai'",[hash('ai-secret')]);
    server.listen(0,'127.0.0.1');await once(server,'listening');
    const address=server.address();assert.ok(address && typeof address==='object');
    const post=async(input,key='human-secret')=>{
      const response=await fetch(`http://127.0.0.1:${address.port}/api/content/v1/review/delete`,{method:'POST',headers:{'x-api-key':key,'Content-Type':'application/json'},body:JSON.stringify(input)});
      return {status:response.status,body:await response.json()};
    };
    for(const key of ['', 'ai-secret','wrong']) assert.equal((await post({kind:'content',id:'scratch'},key)).status,401);
    assert.equal((await post({kind:'exam',id:'scratch'})).status,400);
    assert.equal((await post({kind:'content',id:'missing'})).status,404);
    const before=await counts();
    assert.equal((await post({kind:'content',id:'guarded'})).status,409);
    assert.deepEqual(await counts(),before,'409 leaves every table intact');
    // Simulate a silent skipped deletion: verification must roll everything back.
    await db.query(`CREATE FUNCTION skip_delete() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NULL; END $$;
      CREATE TRIGGER skip_delete BEFORE DELETE ON content_ai_review_errors FOR EACH ROW EXECUTE FUNCTION skip_delete()`);
    assert.equal((await post({kind:'content',id:'scratch'})).status,500);
    assert.deepEqual(await counts(),before,'verification failure restores all rows');
    await db.query('DROP TRIGGER skip_delete ON content_ai_review_errors; DROP FUNCTION skip_delete()');
    const deleted=await post({kind:'content',id:'scratch'});
    assert.equal(deleted.status,200);assert.equal(deleted.body.deleted,'scratch');
    assert.equal(Object.keys(deleted.body.verified).length,tables.length);
    assert.ok(Object.values(deleted.body.verified).every(n=>n===0));
    for(const table of tables) {
      const predicate=table==='content_items'?'id=$1':table==='question_search_index'?'question_id=$1 OR owner_id=$1':table==='content_duplicates'?'item_id=$1 OR candidate_item_id=$1':tables.indexOf(table)<6?"target_kind='content' AND target_id=$1":'item_id=$1';
      assert.equal((await db.query(`SELECT count(*)::integer AS n FROM ${table} WHERE ${predicate}`,['scratch'])).rows[0].n,0,table);
    }
    assert.equal((await db.query("SELECT id FROM content_items WHERE id='neighbor'")).rows.length,1);
    assert.equal((await db.query("SELECT id FROM content_ai_reviews WHERE id='other-kind'")).rows.length,1);
    // Verify explicit reports fallback against an actual NO ACTION FK.
    await db.query('ALTER TABLE content_reports DROP CONSTRAINT content_reports_item_id_fkey; ALTER TABLE content_reports ADD FOREIGN KEY(item_id) REFERENCES content_items(id)');
    await seed('fallback');assert.equal((await post({kind:'content',id:'fallback'})).status,200);
    // An unauthorized extra dependency must roll back, never widen the delete set.
    await seed('speech');
    await db.query("INSERT INTO speech_transcriptions(id,user_id,item_id,model,duration_seconds) VALUES('speech','user','speech','test',1)");
    const beforeSpeech=await counts();
    assert.equal((await post({kind:'content',id:'speech'})).status,500);
    assert.deepEqual(await counts(),beforeSpeech);
    // Same dependency under ON DELETE SET NULL (migration 002 / migrate()):
    // the delete succeeds and the transcription row survives detached.
    await db.query('ALTER TABLE speech_transcriptions DROP CONSTRAINT speech_transcriptions_item_id_fkey; ALTER TABLE speech_transcriptions ADD FOREIGN KEY(item_id) REFERENCES content_items(id) ON DELETE SET NULL');
    await seed('speech-null');
    await db.query("INSERT INTO speech_transcriptions(id,user_id,item_id,model,duration_seconds) VALUES('speech-null','user','speech-null','test',1)");
    assert.equal((await post({kind:'content',id:'speech-null'})).status,200);
    assert.equal((await db.query("SELECT id FROM content_items WHERE id='speech-null'")).rows.length,0);
    assert.equal((await db.query("SELECT item_id FROM speech_transcriptions WHERE id='speech-null'")).rows[0].item_id,null);
    console.log('Local PostgreSQL HTTP delete tests passed: full history, all statuses, atomic rollback, cascade/fallback, SET NULL detach and unrelated item preservation.');
  } finally {
    if(server) {server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
    // Only tables created in this proven-empty scratch database are removed.
    for(const table of [...created].reverse()) await db.query(`DROP TABLE IF EXISTS ${table}`);
    await db.end();
  }
}
