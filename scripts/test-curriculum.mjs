import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateCurriculumTopic, curriculumConcepts, validateExamTagEntry, validateExamTagFile } from '../server/curriculum-contract.js';
import { EXAM_TAG_IDS, examTagErrors } from '../shared/exam-tags.js';
const topics = JSON.parse(await readFile(new URL('../content/curriculum/topics.json', import.meta.url), 'utf8'));
assert.equal(topics.length,90);
assert.equal(new Set(topics.map(t=>t.topic_id)).size,90);
for (const [i,t] of topics.entries()) {
  assert.deepEqual(validateCurriculumTopic(t),{valid:true,errors:[]});
  assert.equal(t.order_index,i);
  assert.deepEqual(t.prerequisite_concept_ids,i?[topics[i-1].topic_id]:[]);
}
for (const level of ['A1','A2','B1','B2','C1','C2']) assert.equal(topics.filter(t=>t.level===level).length,15);
assert.equal(validateCurriculumTopic({...topics[0],topic_id:'A1-99'}).valid,false);
const rows=[{slug:'A1-01',metadata_json:{}},{slug:'old',metadata_json:{}}];
const result=await curriculumConcepts(async()=>[{topic_id:'A1-01',review_status:'generated',pack_json:{explanation:'private'}}],rows);
assert.equal(result.length,1);assert.equal(result[0].metadata_json.stub,true);assert.equal(result[0].metadata_json.lesson,undefined);
const published=await curriculumConcepts(async()=>[{topic_id:'A1-01',review_status:'published',published_pack_json:{review_status:'generated',explanation:'public',recognition:[],guided_production:[],mastery:[]}}],rows);
assert.equal(published[0].metadata_json.lesson.explanation,'public');
// FRA-343: a reseed puts a newer version in review; the last published snapshot stays live.
const inReview=await curriculumConcepts(async()=>[{topic_id:'A1-01',review_status:'generated',published_pack_json:{explanation:'v3 live',recognition:[],guided_production:[],mastery:[]}}],rows);
assert.equal(inReview[0].metadata_json.stub,false);
assert.equal(inReview[0].metadata_json.lesson.explanation,'v3 live');
console.log('Curriculum: 90 topics, ordering, prerequisites, published-only lesson projection passed.');

assert.equal(published[0].metadata_json.review_status,'published');

// FRA-248: exam relevance tags. The committed file covers every topic once,
// inside the vocabulary, each with a rationale.
const examTags = JSON.parse(await readFile(new URL('../content/curriculum/exam-tags.json', import.meta.url), 'utf8'));
assert.deepEqual(validateExamTagFile(examTags, topics), { valid: true, errors: [] });
assert.deepEqual(examTags.map(entry => entry.topic_id), topics.map(topic => topic.topic_id), 'one entry per topic, in curriculum order');
for (const entry of examTags) assert.deepEqual(entry.exam_tags, EXAM_TAG_IDS.filter(tag => entry.exam_tags.includes(tag)), `${entry.topic_id}: tags in vocabulary order`);
// An invalid tag fails the contract, as do repeats, a non-list and a bad entry.
assert.deepEqual(examTagErrors([]), [], 'empty is allowed');
assert.deepEqual(examTagErrors(['tcf_writing_t4']), ['Unknown exam tag: tcf_writing_t4']);
assert.deepEqual(examTagErrors(['tcf_reading', 'tcf_reading']), ['Repeated exam tag: tcf_reading']);
assert.deepEqual(examTagErrors('tcf_reading'), ['exam_tags must be a list.']);
const entry = examTags[0];
assert.equal(validateExamTagEntry(entry).valid, true);
assert.deepEqual(validateExamTagEntry({ ...entry, exam_tags: ['TCF writing'] }).errors, ['Unknown exam tag: TCF writing']);
assert.equal(validateExamTagEntry({ ...entry, exam_tags: [] }).valid, true);
assert.equal(validateExamTagEntry({ ...entry, version: 0 }).valid, false);
assert.equal(validateExamTagEntry({ ...entry, rationale: ' ' }).valid, false);
assert.equal(validateExamTagEntry({ ...entry, rationale: 'x'.repeat(401) }).valid, false);
assert.equal(validateExamTagEntry({ ...entry, topic_id: 'A1-16' }).valid, false);
const badFile = validateExamTagFile([{ ...entry, exam_tags: ['tcf_oral'] }, entry, ...examTags.slice(2)], topics);
assert.equal(badFile.valid, false);
assert.deepEqual(badFile.errors, ['A1-01: Unknown exam tag: tcf_oral', 'A1-02: no exam tag entry', 'A1-01: more than one entry']);
assert.deepEqual(validateExamTagFile({}, topics).errors, ['The exam tag file must be a list.']);
// Only published tags reach learners, on draft and published lessons alike.
const tagQuery = async sql => sql.includes('curriculum_exam_tags')
  ? [{ topic_id: 'A1-01', published_exam_tags: ['tcf_speaking_t1'] }]
  : [{ topic_id: 'A1-01', review_status: 'published', published_pack_json: { explanation: 'public', exam_tags: ['stale'], recognition: [], guided_production: [], mastery: [] } }];
assert.deepEqual((await curriculumConcepts(tagQuery, rows))[0].metadata_json.exam_tags, ['tcf_speaking_t1']);
const draftQuery = async sql => sql.includes('curriculum_exam_tags') ? [{ topic_id: 'A1-01', published_exam_tags: [] }] : [];
assert.deepEqual((await curriculumConcepts(draftQuery, rows))[0].metadata_json.exam_tags, [], 'reviewed as none');
assert.equal((await curriculumConcepts(async () => [], rows))[0].metadata_json.exam_tags, undefined, 'nothing published');
console.log('Curriculum: exam tags cover 90 topics; invalid tags fail; only published tags reach learners.');
