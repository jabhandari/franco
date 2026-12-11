import { assessmentStepScores } from '../shared/lesson-steps.js';
import { localDayEnd, reviewDays, scheduleAfterCompletion } from '../shared/review-schedule.js';
import { normalizeTimeZone } from './streak.js';

const LEVELS = new Set(['A1','A2','B1','B2','C1','C2']);
// FRA-247: per-step scores and the lesson review schedule ride on the row.
const PROGRESS_COLUMNS = 'p.topic_id,p.subtopic_id,p.status,p.updated_at,p.step_scores,p.best_score,p.attempts,p.completed_at,p.review_step,p.next_review_at';
const STEP_ID = /^[a-z][a-z0-9_]{0,31}$/;
const MAX_STEPS = 12;

// level=all (FRA-252): every level's rows in one read, for My path's level rail.
export async function getLearnProgress(query,userId,level) {
 if(!LEVELS.has(level) && level!=='all') return {status:400,body:{error:'Choose a valid level.'}};
 const all=level==='all';
 const subtopics=await query(`SELECT ${PROGRESS_COLUMNS} FROM learner_subtopic_progress p
  JOIN concepts c ON c.slug=p.topic_id WHERE p.user_id=$1 AND ${all?'c.level_code IS NOT NULL':'c.level_code=$2'} AND c.status='active' ORDER BY p.updated_at DESC,p.topic_id,p.subtopic_id`,all?[userId]:[userId,level]);
 return {status:200,body:{level,subtopics}};
}

// step_scores: { <step id>: { correct, total } }, e.g. { quick_check: { correct: 4, total: 5 } }.
// Returns an error message, or null when valid.
export function stepScoresError(value) {
 if(!value || typeof value!=='object' || Array.isArray(value)) return 'step_scores must be an object of { correct, total } per step.';
 const entries=Object.entries(value);
 if(entries.length>MAX_STEPS) return `step_scores can hold at most ${MAX_STEPS} steps.`;
 for(const [step,score] of entries) {
  if(!STEP_ID.test(step)) return `step_scores key "${step}" must be a lowercase step id (letters, digits, _).`;
  if(!score || typeof score!=='object' || Array.isArray(score) || Object.keys(score).some(key=>key!=='correct' && key!=='total')) return `step_scores.${step} must be { correct, total }.`;
  const {correct,total}=score;
  if(!Number.isInteger(total) || total<1) return `step_scores.${step}.total must be a whole number of at least 1.`;
  if(!Number.isInteger(correct) || correct<0 || correct>total) return `step_scores.${step}.correct must be a whole number from 0 to total.`;
 }
 return null;
}

// Share of answers correct across the assessment steps, or null when
// there are none. Learn, Read and Watch out only record "seen" (1 of 1)
// and never count toward accuracy.
export function overallScore(stepScores) {
 let correct=0,total=0;
 for(const [,score] of assessmentStepScores(stepScores)) { correct+=score.correct; total+=score.total; }
 return total ? correct/total : null;
}

// The row after one save. `row` is the stored row (it always exists: the
// caller inserts a baseline first). Completion stays sticky; step_scores,
// when sent, replace the stored ones (send every step so far).
// dueBefore: reviews due before it count (the end of the learner's day).
export function nextProgress(row,input,now,days,dueBefore) {
 const completing=input.status==='completed';
 const stepScores=input.step_scores ?? row.step_scores ?? {};
 const next={
  status: row.status==='completed' ? 'completed' : input.status,
  step_scores: stepScores,
  best_score: row.best_score ?? null,
  attempts: row.attempts ?? 0,
  completed_at: row.completed_at ?? null,
  review_step: row.review_step ?? 0,
  next_review_at: row.next_review_at ?? null,
 };
 if(!completing) return {next,reviewed:false};
 // Score the attempt from its assessment steps, sent now or earlier.
 // Learn, Read and Watch out only record "seen" and never count.
 const score=overallScore(stepScores);
 const schedule=scheduleAfterCompletion(row,now,days,dueBefore);
 next.attempts+=1;
 next.completed_at=next.completed_at ?? now;
 if(score!==null) next.best_score=Math.max(next.best_score ?? 0,score);
 next.review_step=schedule.review_step;
 next.next_review_at=schedule.next_review_at;
 return {next,reviewed:schedule.reviewed};
}

// FRA-256: the topic's lessons done, in lesson order, for the results screen
// ("2 of 5 lessons"). Rows for subtopics no longer in the topic don't count.
export function topicProgress(subtopics,completed) {
 const order=subtopics.map(s=>s.subtopic_id);
 return {completed:order.filter(id=>completed.has(id)),total:order.length};
}

// `transaction(work)` runs work(query) atomically (server/database.js): the
// row is locked while the schedule moves, so a double submit counts once.
// time_zone (IANA, optional, UTC by default) sets the end of the learner's
// day: a review listed as due today counts when it is completed today.
export async function saveLearnProgress(transaction,userId,input,now=new Date()) {
 const {topic_id,subtopic_id,status,step_scores,time_zone}=input ?? {};
 if(typeof topic_id!=='string' || typeof subtopic_id!=='string' || !['in_progress','completed'].includes(status)) return {status:400,body:{error:'Choose a valid topic, subtopic and progress status.'}};
 if(step_scores!==undefined) { const error=stepScoresError(step_scores); if(error) return {status:400,body:{error}}; }
 return transaction(async query => {
  const topics=await query(`SELECT c.metadata_json,l.pack_json->'review_due_policy' AS policy FROM concepts c
   LEFT JOIN curriculum_lessons l ON l.topic_id=c.slug WHERE c.slug=? AND c.status='active'`,[topic_id]);
  if(!topics[0]?.metadata_json?.subtopics?.some(s=>s.subtopic_id===subtopic_id)) return {status:400,body:{error:'Subtopic does not belong to this topic.'}};
  const days=reviewDays(topics[0].policy);
  await query(`INSERT INTO learner_subtopic_progress(user_id,topic_id,subtopic_id,status) VALUES(?,?,?,'in_progress')
   ON CONFLICT(user_id,topic_id,subtopic_id) DO NOTHING`,[userId,topic_id,subtopic_id]);
  const row=(await query('SELECT * FROM learner_subtopic_progress WHERE user_id=? AND topic_id=? AND subtopic_id=? FOR UPDATE',[userId,topic_id,subtopic_id]))[0];
  const {next,reviewed}=nextProgress(row,{status,step_scores},now,days,localDayEnd(now,normalizeTimeZone(time_zone)));
  // FRA-257: a lesson taken to the end is the learner's own completion,
  // even where a checkpoint had marked it before.
  const saved=(await query(`UPDATE learner_subtopic_progress p SET status=?,step_scores=?::jsonb,best_score=?,attempts=?,completed_at=?,review_step=?,next_review_at=?,source=CASE WHEN ? THEN 'lesson' ELSE p.source END,updated_at=NOW()
   WHERE user_id=? AND topic_id=? AND subtopic_id=? RETURNING ${PROGRESS_COLUMNS}`,
   [next.status,JSON.stringify(next.step_scores),next.best_score,next.attempts,next.completed_at,next.review_step,next.next_review_at,status==='completed',userId,topic_id,subtopic_id]))[0];
  const done=new Set((await query(`SELECT subtopic_id FROM learner_subtopic_progress WHERE user_id=? AND topic_id=? AND status='completed'`,[userId,topic_id])).map(r=>r.subtopic_id));
  return {status:200,body:{saved:true,progress:saved,reviewed,review_days:days,topic_progress:topicProgress(topics[0].metadata_json.subtopics,done)}};
 });
}

// GET /api/me/learn/reviews?due=today[&tz=Area/City]: lesson reviews due by
// the end of the learner's day, soonest first. Only lessons LearnLesson can
// open: a published pack that still carries the subtopic. A pack back in
// editorial review (a reseed resets it to 'generated') or a dropped subtopic
// would otherwise be recommended and land the learner on "In preparation"
// with no way to clear the review. Same playable check as Today's
// continue (server/today.js); the pack's per-lesson review_status stays
// 'generated' in the raw pack_json, so the pack-level status is the gate.
export async function getDueLessonReviews(query,userId,searchParams) {
 const due=searchParams.get('due') ?? 'today';
 if(due!=='today') return {status:400,body:{error:'due must be today.'}};
 const timeZone=normalizeTimeZone(searchParams.get('tz'));
 const rows=await query(`SELECT p.topic_id,p.subtopic_id,p.next_review_at,p.review_step,c.level_code,c.title,c.metadata_json,l.pack_json->'review_due_policy' AS policy
  FROM learner_subtopic_progress p JOIN concepts c ON c.slug=p.topic_id AND c.status='active'
  JOIN curriculum_lessons l ON l.topic_id=p.topic_id AND l.review_status='published'
  WHERE p.user_id=$1 AND p.next_review_at IS NOT NULL
   AND l.pack_json->'subtopic_lessons'->p.subtopic_id IS NOT NULL
   AND p.next_review_at < ((date_trunc('day',NOW() AT TIME ZONE $2)+INTERVAL '1 day') AT TIME ZONE $2)
  ORDER BY p.next_review_at,p.topic_id,p.subtopic_id`,[userId,timeZone]);
 const reviews=rows.map(row=>({
  topic_id:row.topic_id,
  subtopic_id:row.subtopic_id,
  level:row.level_code,
  topic_title:row.title,
  title:row.metadata_json?.subtopics?.find(s=>s.subtopic_id===row.subtopic_id)?.title ?? row.title,
  due_at:row.next_review_at,
  review_number:row.review_step+1,
  reviews_total:reviewDays(row.policy).length,
 }));
 return {status:200,body:{due,time_zone:timeZone,reviews}};
}
