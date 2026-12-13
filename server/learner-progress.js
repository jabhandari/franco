import { LEARNING_SKILL_ITEM_TYPES } from '../shared/learning-skills.js';
import { dialectPredicate, learnerVariant } from './dialects.js';
import { answerableSql } from './item-integrity.js';

// Only these source-controlled taxonomy values are interpolated. Learner
// identities are always bound parameters, never part of the SQL string.
const itemCases = Object.entries(LEARNING_SKILL_ITEM_TYPES).map(([skill, types]) =>
  `WHEN i.item_type IN (${types.map(type => `'${type}'`).join(',')}) THEN '${skill}'`).join('\n');
// Matches the published Practice content inventory and its dialect filter.
export function practiceCatalogSql(variant) {
  const dialect = dialectPredicate(variant);
  return `
  SELECT 'content_item'::text AS item_kind, i.id, i.cefr_level AS level,
         CASE ${itemCases} END AS skill
  FROM content_items i
  JOIN content_revisions r ON r.item_id=i.id AND r.revision=i.current_revision
  WHERE i.status='published' AND ${dialect} AND ${answerableSql()}`;
}

export const PRACTICE_CATALOG_SQL = practiceCatalogSql('both');

export function skillAggregatesSql(variant) {
  const dialect = dialectPredicate(variant);
  return `
  WITH catalog AS (
    ${practiceCatalogSql(variant)}
    UNION ALL
    SELECT 'content_item'::text, i.id, i.cefr_level, 'parler'::text
    FROM content_items i JOIN content_revisions r ON r.item_id=i.id AND r.revision=i.current_revision
    WHERE i.status='published' AND i.item_type IN ('listen_repeat','free_text') AND ${dialect} AND ${answerableSql()}),
  -- Done counts every answered question. Right and graded count graded
  -- answers only: speaking prompts, spoken repeats, free text and rubric
  -- items record correct=true with score NULL for completion, which says
  -- nothing about accuracy (the same rule as Today and Progress).
  answered AS (
    SELECT item_kind, COALESCE(item_id,legacy_ref) AS target_id, skill_id,
           BOOL_OR(correct) FILTER (WHERE score IS NOT NULL) AS correct,
           BOOL_OR(score IS NOT NULL) AS graded
    FROM learning_attempts WHERE user_id=$1
    GROUP BY item_kind, COALESCE(item_id,legacy_ref), skill_id
  )
  SELECT c.skill, c.level, COUNT(*)::int AS exercises_total,
         COUNT(a.target_id)::int AS exercises_done,
         COUNT(*) FILTER (WHERE a.correct)::int AS exercises_correct,
         COUNT(*) FILTER (WHERE a.graded)::int AS exercises_graded
  FROM catalog c
  LEFT JOIN answered a ON a.item_kind=c.item_kind AND a.target_id=c.id AND (a.skill_id IS NULL OR a.skill_id=c.skill)
  WHERE c.skill IS NOT NULL AND c.level IN ('A1','A2','B1','B2','C1','C2')
  GROUP BY c.skill,c.level`;
}

export const SKILL_AGGREGATES_SQL = skillAggregatesSql('both');

export const CONCEPT_PROGRESS_SQL = `
  SELECT c.id AS concept_id,c.slug,c.title,c.level_code,
         COALESCE(m.mastery,0) AS mastery,COALESCE(m.total_attempts,0) AS total_attempts,
         m.last_practiced_at,
         CASE WHEN m.mastery>=0.8 THEN 'completed'
              WHEN COALESCE(m.total_attempts,0)>0 OR COALESCE(m.evidence_count,0)>0 OR p.concept_id IS NOT NULL THEN 'in_progress'
              ELSE 'not_started' END AS state
  FROM concepts c
  LEFT JOIN learner_concept_mastery m ON m.concept_id=c.id AND m.user_id=$1
  LEFT JOIN learner_lesson_positions p ON p.concept_id=c.id AND p.user_id=$1
  WHERE c.status='active'
  ORDER BY c.level_code NULLS LAST,c.list_order NULLS LAST,c.title,c.id`;

export const RECENT_MISTAKES_SQL = `
  SELECT a.*,r.prompt AS prompt, i.cefr_level AS level
  FROM learning_attempts a
  LEFT JOIN content_items i ON i.id=a.item_id AND i.status='published'
  LEFT JOIN content_revisions r ON r.item_id=i.id AND r.revision=a.revision
  WHERE a.user_id=$1 AND a.correct=FALSE AND a.item_kind IN ('content_item','exercise')
  ORDER BY a.created_at DESC,a.id DESC LIMIT 50`;

export function completeSkillAggregates(rows) {
  return Object.keys(LEARNING_SKILL_ITEM_TYPES).flatMap(skill =>
    ['A1','A2','B1','B2','C1','C2'].map(level => {
      const row = rows.find(row => row.skill===skill && row.level===level);
      const total = Number(row?.exercises_total || 0);
      const done = Number(row?.exercises_done || 0);
      return { skill,level,exercises_total:total,exercises_done:done,
        exercises_correct:Number(row?.exercises_correct || 0),exercises_graded:Number(row?.exercises_graded || 0),percent:total ? Math.round(done/total*100) : 0 };
    }));
}

export async function getLearnerProgress(query, userId) {
  // Skill totals must match the filtered Practice inventory the learner
  // actually sees, not all published content: resolve the saved variant
  // first, then aggregate with its dialect predicate.
  const variant = await learnerVariant(query, userId);
  const [progress,mistakes,attempts,aggregateRows] = await Promise.all([
    query(CONCEPT_PROGRESS_SQL,[userId]),
    query(RECENT_MISTAKES_SQL,[userId]),
    query('SELECT * FROM learning_attempts WHERE user_id=$1 ORDER BY created_at DESC,id DESC LIMIT 100',[userId]),
    query(skillAggregatesSql(variant),[userId]),
  ]);
  return { progress,mistakes,attempts,skill_progress:completeSkillAggregates(aggregateRows) };
}
