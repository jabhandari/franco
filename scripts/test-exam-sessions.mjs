import assert from 'node:assert/strict';
import { examSections, transitionExam, expireSection, ExamError, RECORDING_GRACE_MS } from '../server/exam-rules.js';
import { createExam, accessExam, loadExamTasks } from '../server/exam-sessions.js';

const timings={A1:[20,30,30,10,7],A2:[25,30,45,10,8],B1:[25,45,45,10,15],B2:[30,60,60,30,20],C1:[40,50,150,60,30],C2:[30,90,210,60,30]};
function fresh(level='B2'){return {level,sections:examSections(level),status:'ready',sectionIndex:0,deadline:null,tasks:{CO:[{id:'co',choices:[]}],CE:[],PE:[],PO:[{id:'po',choices:[]}]},answers:{}};}
for(const [level,minutes] of Object.entries(timings)){
  assert.deepEqual(examSections(level).map(s=>s.seconds),minutes.map(n=>n*60));
  const state=fresh(level);
  for(let i=0;i<5;i++){
    transitionExam(state,'pause',100);
    transitionExam(state,'start',100);
    const deadline=100+minutes[i]*60000;
    assert.equal(state.deadline,deadline);
    assert.throws(()=>transitionExam(state,'pause',101),ExamError);
    assert.throws(()=>transitionExam(state,'start',101),ExamError);
    expireSection(state,deadline-1);assert.equal(state.status,'active');
    expireSection(state,deadline);assert.equal(state.sectionIndex,i+1);
    assert.equal(state.status,i===4?'completed':'between_sections');
    expireSection(state,deadline+86400000);assert.equal(state.sectionIndex,i+1);
  }
  assert.throws(()=>transitionExam(state,'start',1),ExamError);
}
assert.throws(()=>examSections('A3'),ExamError);

function fakePool(initial=fresh(),now=1000){
  let stored=structuredClone(initial),released=false;
  const recordings=[];
  const client={async query(sql,params=[]){
    if(sql.startsWith('SELECT state'))return {rows:params[1]==='owner'?[{state:structuredClone(stored)}]:[]};
    if(sql.includes('clock_timestamp'))return {rows:[{now}]};
    if(sql.startsWith('UPDATE exam_sessions'))stored=JSON.parse(params[0]);
    if(sql.includes('sum(octet_length'))return {rows:[{size:0}]};
    if(sql.startsWith('INSERT INTO exam_recordings'))recordings.push(params);
    return {rows:[]};
  },release(){released=true;}};
  return {async connect(){return client;},read:()=>stored,recordings,released:()=>released};
}
let pool=fakePool();
await assert.rejects(accessExam(pool,'intruder','session'),error=>error.status===404);
assert.equal(pool.released(),true);
pool=fakePool();
let response=await accessExam(pool,'owner','session','start');
assert.equal(response.deadline,1801000);
assert.deepEqual(Object.keys(response.tasks),['CO']);
assert.equal(response.tasks.PO,undefined);
await accessExam(pool,'owner','session','answer',{taskId:'co',answer:'Une réponse'});
assert.equal(pool.read().answers.co,'Une réponse');
await assert.rejects(accessExam(pool,'owner','session','answer',{taskId:'po',answer:'anticipée'}),ExamError);
await assert.rejects(accessExam(pool,'owner','session','pause'),error=>error.status===409);
assert.equal(pool.read().deadline,1801000);
const expired=fresh();transitionExam(expired,'start',0);
pool=fakePool(expired,1800000);
await assert.rejects(accessExam(pool,'owner','session','answer',{taskId:'co',answer:'tardive'}),ExamError);
assert.equal(pool.read().status,'between_sections'); // expiry survives rejected writes
assert.deepEqual(pool.read().answers,{});
response=await accessExam(pool,'owner','session');
assert.equal(response.sectionIndex,1);
assert.deepEqual(response.tasks,{});

const speaking=fresh();speaking.status='active';speaking.sectionIndex=4;speaking.deadline=2000;
const segment=(extra={})=>({taskId:'po',audio:'YWJj',mimeType:'audio/webm',chunkId:'12345678-1234-1234-1234-123456789abc',recordingId:'87654321-4321-4321-4321-cba987654321',sequence:3,capturedAt:1765000000000,...extra});
pool=fakePool(speaking);
await accessExam(pool,'owner','session','recording',segment());
assert.equal(pool.recordings.length,1);
assert.deepEqual(pool.recordings[0].slice(5),['87654321-4321-4321-4321-cba987654321',3,1765000000000],'take, sequence and capture time are stored');
await assert.rejects(accessExam(pool,'owner','session','recording',{taskId:'co',audio:'YWJj'}),ExamError);
for(const bad of [{recordingId:undefined},{recordingId:'take-1'},{sequence:-1},{sequence:1.5},{sequence:'3'},{capturedAt:undefined},{capturedAt:0}])
  await assert.rejects(accessExam(pool,'owner','session','recording',segment(bad)),error=>error instanceof ExamError && error.status!==409,JSON.stringify(bad));
assert.equal(pool.recordings.length,1);
// The deadline stops the recorder; its last segment arrives just after.
pool=fakePool(speaking,2000+RECORDING_GRACE_MS-1);
await accessExam(pool,'owner','session','recording',segment({chunkId:'22345678-1234-1234-1234-123456789abc'}));
assert.equal(pool.recordings.length,1,'the closed task takes its last segment within the grace');
assert.equal(pool.read().status,'completed');
assert.deepEqual(pool.read().lateOral,{taskId:'po',until:2000+RECORDING_GRACE_MS});
await assert.rejects(accessExam(pool,'owner','session','recording',segment({taskId:'co'})),error=>error.status===409,'only the task that was live');
pool=fakePool(pool.read(),2000+RECORDING_GRACE_MS+1);
await assert.rejects(accessExam(pool,'owner','session','recording',segment()),error=>error.status===409,'nothing after the grace');
assert.equal(pool.recordings.length,0);

const calls=[];
const contentClient={async query(sql,params){calls.push({sql,params});return {rows:[{id:params[0],prompt:'Écoutez.',context:null,instructions:null,audio_url:'/media/exemple.webm',metadata_json:{exam_order:params[0]==='france'?1:2,exam_count:2,context_region:params[0]},response_json:{choices:[{id:'a',text:'Bonjour'}],answer:'secret'}}]};}};
const tasks=await loadExamTasks(contentClient,'A1','mixed','CO');
assert.deepEqual(tasks.map(t=>t.id),['france','quebec']);
for(const call of calls){assert.match(call.sql,/practice_stage/);assert.match(call.sql,/exam_reviewed/);assert.match(call.sql,/i.status='published'/);assert.match(call.sql,/media_assets/);assert.deepEqual(call.params.slice(0,2),[call.params[0],call.params[0]]);}
assert.equal(JSON.stringify(tasks).includes('secret'),false);
await assert.rejects(createExam({async connect(){return {async query(){return {rows:[]};},release(){}};}},'owner',{level:'A1',variant:'france'}),error=>error.status===409);
console.log('Mock exam tests passed: all levels, deadlines, pauses, offline expiry, ownership, answer/recording eligibility, regional composition, published French pools, answer secrecy.');

// Exercise the shipped create/read/mutate path for a complete attempt at every
// level, with explicit SQL-boundary fixtures instead of a remote database.
const {EXAM_PRODUCTION_TASKS,validateExamTasks}=await import('../server/exam-rules.js');
for(const level of Object.keys(timings)){
  let saved,clock=10000;
  const client={async query(sql,params=[]){
    if(sql.includes('SELECT DISTINCT'))return {rows:[{paper:'verified-subject'}]};
    if(sql.startsWith('SELECT i.id')){
      const [region,,requestedLevel,section]=params;
      assert.equal(params[6],'verified-subject');
      const names=EXAM_PRODUCTION_TASKS[requestedLevel][section] || ['question','question'];
      return {rows:names.map((task,index)=>({id:`${section}-${region}-${index}`,prompt:'Répondez en français.',context:null,instructions:null,audio_url:section==='CO'?`/audio/${index}.webm`:null,
        response_json:section==='CO'||section==='CE'?{choices:[{id:'a',text:'Bonjour'}],answer:'secret'}:{},
        metadata_json:{exam_order:index+1,exam_count:names.length,exam_task:task,context_region:region}}))};
    }
    if(sql.startsWith('INSERT INTO exam_sessions'))saved=JSON.parse(params[2]);
    if(sql.startsWith('SELECT state'))return {rows:params[1]==='owner'?[{state:structuredClone(saved)}]:[]};
    if(sql.includes('clock_timestamp'))return {rows:[{now:clock}]};
    if(sql.startsWith('UPDATE exam_sessions'))saved=JSON.parse(params[0]);
    return {rows:[]};
  },release(){}};
  const pool={async connect(){return client;}};
  const created=await createExam(pool,'owner',{level,variant:level==='B2'?'mixed':'france'});
  assert.deepEqual(created.tasks,{});
  assert.equal(created.identity,level.startsWith('C')?'DALF':'DELF');
  for(let index=0;index<5;index++){
    const state=await accessExam(pool,'owner',created.id,'start');
    assert.equal(state.sectionIndex,index);
    const section=state.sections[index].key;
    const task=state.tasks[section][0];
    if(section==='PREP' && level==='B1')assert.deepEqual(state.tasks.PREP.map(t=>t.task),['opinion']);
    if(section==='CO'){
      await accessExam(pool,'owner',created.id,'playback',{taskId:task.id});
      await accessExam(pool,'owner',created.id,'playback',{taskId:task.id});
      await assert.rejects(accessExam(pool,'owner',created.id,'playback',{taskId:task.id}),error=>error.status===409);
      await accessExam(pool,'owner',created.id,'answer',{taskId:task.id,answer:'a'});
    }
    if(section==='PE')await accessExam(pool,'owner',created.id,'answer',{taskId:task.id,answer:'Une réponse personnelle.'});
    clock=state.deadline;
    const expired=await accessExam(pool,'owner',created.id);
    assert.equal(expired.status,index===4?'completed':'between_sections');
    assert.deepEqual(expired.tasks,{});
    assert.equal(JSON.stringify(expired).includes('secret'),false);
  }
  assert.equal(saved.status,'completed');
  assert.ok(Object.values(saved.answers).includes('Une réponse personnelle.'));
}
assert.throws(()=>validateExamTasks('A1','CO',[{order:1,count:2,audioUrl:'/audio'}]),ExamError);
assert.throws(()=>validateExamTasks('A1','PE',[{order:1,count:1,task:'message'}]),ExamError);
console.log('Complete create/resume/expire paths passed for A1–C2, including production structure, preparation visibility, mixed slots and playback limits.');

const oral=fresh();oral.status='active';oral.sectionIndex=4;oral.deadline=2000;oral.oralTaskIndex=0;oral.oralTaskCount=2;
assert.throws(()=>transitionExam(oral,'finish',1000),ExamError);
transitionExam(oral,'next-task',1000);assert.equal(oral.oralTaskIndex,1);assert.equal(oral.deadline,2000);
assert.throws(()=>transitionExam(oral,'next-task',1000),ExamError);
transitionExam(oral,'finish',1000);assert.equal(oral.status,'completed');
console.log('Oral task sequencing preserves the section deadline and prevents out-of-order completion.');
