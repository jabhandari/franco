import assert from 'node:assert/strict';
import { completeSkillAggregates, getLearnerProgress, SKILL_AGGREGATES_SQL, CONCEPT_PROGRESS_SQL, RECENT_MISTAKES_SQL, skillAggregatesSql, practiceCatalogSql } from '../server/learner-progress.js';
import { getDueLessonReviews } from '../server/learn-progress.js';
import { dialectPredicate } from '../server/dialects.js';
import { LEARNING_SKILL_ITEM_TYPES } from '../shared/learning-skills.js';

const rows = [{skill:'lire',level:'B1',exercises_total:'8',exercises_done:'3',exercises_correct:'2',exercises_graded:'3'}];
const aggregates = completeSkillAggregates(rows);
assert.equal(aggregates.length,24);
assert.deepEqual(aggregates.find(row => row.skill==='lire' && row.level==='B1'),
  {skill:'lire',level:'B1',exercises_total:8,exercises_done:3,exercises_correct:2,exercises_graded:3,percent:38});
assert.equal(aggregates.find(row => row.skill==='parler' && row.level==='C2').percent,0);
assert.ok(completeSkillAggregates([]).every(row => row.exercises_total===0 && row.exercises_done===0 && row.percent===0));
const itemTypes = Object.values(LEARNING_SKILL_ITEM_TYPES).flat();
assert.equal(itemTypes.length - new Set(itemTypes).size,2,'Listen & repeat and Free Text span two skill tabs');
assert.match(SKILL_AGGREGATES_SQL, /item_type IN \('listen_repeat','free_text'\)/);
// A regional variant filters both published-content branches.
const quebecSql = skillAggregatesSql('quebec');
assert.equal(quebecSql.split(dialectPredicate('quebec')).length - 1, 2);
const quebecCatalog = practiceCatalogSql('quebec');
assert.ok(quebecCatalog.includes(dialectPredicate('quebec')));
assert.equal(SKILL_AGGREGATES_SQL, skillAggregatesSql('both'));

// Query orchestration must bind the session user on every read and return
// real rows rather than the legacy hard-coded arrays.
const calls=[];
const progress=[{concept_id:'concept',state:'in_progress',mastery:0.4}];
const mistakes=[{id:'incorrect',correct:false}];
const attempts=[{id:'incorrect'},{id:'correct'}];
const snapshot=await getLearnerProgress(async (sql,params) => {
  calls.push(params);
  if (sql.includes('dialect_variant')) return [{ dialect_variant: 'both' }];
  if (sql===CONCEPT_PROGRESS_SQL) return progress;
  if (sql===RECENT_MISTAKES_SQL) return mistakes;
  if (sql===SKILL_AGGREGATES_SQL) return rows;
  return attempts;
},'session-user');
assert.deepEqual(calls,[['session-user'],['session-user'],['session-user'],['session-user'],['session-user']]);
assert.deepEqual(snapshot.progress,progress);
assert.deepEqual(snapshot.mistakes,mistakes);
assert.deepEqual(snapshot.attempts,attempts);
assert.deepEqual(snapshot.skill_progress,aggregates);

// Due lesson reviews only recommend lessons LearnLesson can open: the
// query itself requires a published pack that still carries the subtopic,
// so a pack back in editorial review (a reseed resets it to 'generated')
// or a dropped subtopic never reaches the Today link.
const reviewSql=[];
const reviewRows=[{
  topic_id:'B1-01',subtopic_id:'B1-01-1',next_review_at:new Date('2026-12-08T12:00:00Z'),review_step:1,
  level_code:'B1',title:'B1 topic',metadata_json:{subtopics:[{subtopic_id:'B1-01-1',title:'B1 lesson'}]},
  policy:{initial_days:1,subsequent_days:[3,7]},
},{
  topic_id:'B1-02',subtopic_id:'B1-02-1',next_review_at:new Date('2026-12-08T13:00:00Z'),review_step:0,
  level_code:'B1',title:'B1 fallback',metadata_json:{subtopics:[]},policy:null,
}];
const dueReviews=await getDueLessonReviews(async (sql,params) => {
  reviewSql.push(sql);
  assert.deepEqual(params,['session-user','UTC']);
  return reviewRows;
},'session-user',new URLSearchParams({due:'today',tz:'UTC'}));
assert.equal(reviewSql.length,1);
// FRA-343: the published snapshot is the gate, so a topic back in review stays playable.
assert.match(reviewSql[0],/JOIN curriculum_lessons l ON l\.topic_id=p\.topic_id AND l\.published_pack_json IS NOT NULL/);
assert.match(reviewSql[0],/l\.published_pack_json->'subtopic_lessons'->p\.subtopic_id IS NOT NULL/);
assert.equal(dueReviews.status,200);
assert.deepEqual(dueReviews.body.reviews,[
  {topic_id:'B1-01',subtopic_id:'B1-01-1',level:'B1',topic_title:'B1 topic',title:'B1 lesson',due_at:reviewRows[0].next_review_at,review_number:2,reviews_total:3},
  {topic_id:'B1-02',subtopic_id:'B1-02-1',level:'B1',topic_title:'B1 fallback',title:'B1 fallback',due_at:reviewRows[1].next_review_at,review_number:1,reviews_total:5},
]);
assert.equal((await getDueLessonReviews(async () => { throw new Error('no query on bad input'); },'u',new URLSearchParams({due:'week'}))).status,400);
console.log('learner progress tests passed');
