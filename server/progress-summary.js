// FRA-258: GET /api/me/progress/summary?range=7d|12w|all[&tz=Area/City].
//
// The Progress page's numbers, counted in SQL for the chosen range, so
// totals hold however many attempts a learner has (GET /api/me/progress
// returns the last 100 attempts and leaves the counting to the browser).
//
// Range-bound: answers, first-try accuracy, skills, weak concepts and the
// heatmap. Snapshots (the same in every range): level and topics mastered,
// streak, reviews due and items learned.
import { assessmentStepScores } from '../shared/lesson-steps.js';
import { dialectPredicate } from './dialects.js';
import { answerableSql } from './item-integrity.js';
import { getDueLessonReviews } from './learn-progress.js';
import { localDateString, normalizeTimeZone, shiftDate, summarizeActivity } from './streak.js';
import { SKILL_LABELS, SKILL_ORDER, skillTotals } from './today.js';

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
// Curriculum topics (A1-01 … C2-15): the topics My path shows.
const TOPIC_SLUG = '^(A1|A2|B1|B2|C1|C2)-[0-9]{2}$';
const TOPIC_SLUG_RE = new RegExp(TOPIC_SLUG);
// Range → days, counting today. `all` has no lower bound.
export const PROGRESS_RANGES = { '7d': 7, '12w': 84, all: null };
export const DEFAULT_RANGE = '7d';
// The heatmap never shows more than 12 weeks, whatever the range.
export const HEATMAP_DAYS = 84;
// A concept needs this many answers in the range to be judged, and is
// "to strengthen" below this share right (the mastery threshold).
export const WEAK_MIN_ANSWERS = 5;
export const WEAK_BELOW = 0.8;
export const WEAK_LIMIT = 5;

// The first local day in the range, or null for all time.
export function rangeStart(range, today) {
  const days = PROGRESS_RANGES[range];
  return days ? shiftDate(today, -(days - 1)) : null;
}

const share = (part, whole) => (whole ? Math.round((part / whole) * 100) / 100 : null);

// One entry per day from `from` to `to`, zero when the learner was away.
export function heatmapDays(activityDays, from, to) {
  const counts = new Map(activityDays.map(day => [day.date, day.attempts]));
  const days = [];
  for (let date = from; date <= to; date = shiftDate(date, 1)) days.push({ date, attempts: counts.get(date) ?? 0 });
  return days;
}

// Topics at a level with every lesson completed, as My path counts them.
// `topics`: [{ slug, subtopic_ids }]; `completed`: [{ topic_id, subtopic_id }].
export function topicsMastered(topics, completed) {
  const done = new Set(completed.map(row => `${row.topic_id}\u0000${row.subtopic_id}`));
  return topics.filter(topic => topic.subtopic_ids.length > 0 && topic.subtopic_ids.every(id => done.has(`${topic.slug}\u0000${id}`))).length;
}

// First tries and first-try accuracy per skill, in exam section order.
export function skillList(totals) {
  return SKILL_ORDER.map(skill => ({
    skill,
    label: SKILL_LABELS[skill],
    answered: totals[skill].attempts,
    correct: totals[skill].correct,
    accuracy: share(totals[skill].correct, totals[skill].attempts),
  }));
}

// Lesson step scores ({ step: { correct, total } }) summed per topic.
// Learn, Read and Watch out only record "seen" (1 of 1) and never count.
export function lessonScores(rows) {
  const byTopic = new Map();
  for (const row of rows) {
    const entry = byTopic.get(row.slug) ?? { slug: row.slug, title: row.title, level: row.level_code, right: 0, total: 0 };
    for (const [, score] of assessmentStepScores(row.step_scores)) {
      entry.right += Number(score?.correct) || 0;
      entry.total += Number(score?.total) || 0;
    }
    byTopic.set(row.slug, entry);
  }
  return [...byTopic.values()];
}

export function conceptLink(slug, level) {
  if (!TOPIC_SLUG_RE.test(slug) || !LEVELS.includes(level)) return null;
  return `/app/path?${new URLSearchParams({ level, topic: slug })}`;
}

// Concepts to strengthen: answers from practice items tagged with the
// concept and from lesson steps, merged per concept. Lowest share right
// first, among concepts with enough answers and below the mastery line.
export function weakConcepts(sources, { minAnswers = WEAK_MIN_ANSWERS, below = WEAK_BELOW, limit = WEAK_LIMIT } = {}) {
  const merged = new Map();
  for (const row of sources) {
    const entry = merged.get(row.slug) ?? { slug: row.slug, title: row.title, level: row.level ?? null, right: 0, total: 0 };
    entry.right += Number(row.right) || 0;
    entry.total += Number(row.total) || 0;
    merged.set(row.slug, entry);
  }
  return [...merged.values()]
    .filter(entry => entry.total >= minAnswers && entry.right / entry.total < below)
    .map(entry => ({ ...entry, accuracy: share(entry.right, entry.total), link: conceptLink(entry.slug, entry.level) }))
    .sort((a, b) => a.right / a.total - b.right / b.total || b.total - a.total || a.slug.localeCompare(b.slug))
    .slice(0, limit);
}

export async function getProgressSummary(query, userId, searchParams, now = new Date()) {
  const range = searchParams.get('range') ?? DEFAULT_RANGE;
  if (!Object.hasOwn(PROGRESS_RANGES, range)) return { status: 400, body: { error: 'range must be 7d, 12w or all.' } };
  const timeZone = normalizeTimeZone(searchParams.get('tz'));
  const today = localDateString(now, timeZone);
  const since = rangeStart(range, today);
  // The start of the range as an instant: local midnight on `since`.
  const after = 'COALESCE($2::timestamp AT TIME ZONE $3, \'-infinity\'::timestamptz)';
  const bounds = [userId, since, timeZone];

  const [profile] = await query('SELECT current_level, dialect_variant FROM learner_profiles WHERE user_id=$1', [userId]);
  const level = LEVELS.includes(profile?.current_level) ? profile.current_level : 'A1';

  const [[totals], skillRows, activity, topics, completed, [items], lessonReviews, practiceConcepts, lessonRows] = await Promise.all([
    // Every answer counts as activity; accuracy counts graded answers only.
    // Speaking prompts, spoken repeats, free text and rubric items record
    // correct=true with score NULL for completion, which says nothing about
    // accuracy (the same rule as loadLevelTotals in today.js).
    query(`SELECT COUNT(*)::int AS answers,
        COUNT(*) FILTER (WHERE attempt_number=1 AND score IS NOT NULL)::int AS first_tries,
        COUNT(*) FILTER (WHERE attempt_number=1 AND score IS NOT NULL AND correct)::int AS first_correct
      FROM learning_attempts WHERE user_id=$1 AND created_at >= ${after}`, bounds),
    // Graded first tries per item type and recorded skill, counted as Today counts them.
    query(`SELECT item_type, skill_id,
        COUNT(*) FILTER (WHERE attempt_number=1)::int AS first_tries,
        COUNT(*) FILTER (WHERE attempt_number=1 AND correct)::int AS first_correct
      FROM learning_attempts WHERE user_id=$1 AND item_type IS NOT NULL AND score IS NOT NULL AND created_at >= ${after}
      GROUP BY item_type, skill_id`, bounds),
    query('SELECT activity_date, attempts_count FROM learner_activity_days WHERE user_id=$1 ORDER BY activity_date', [userId]),
    query(`SELECT slug, ARRAY(SELECT s->>'subtopic_id' FROM jsonb_array_elements(CASE WHEN jsonb_typeof(metadata_json->'subtopics')='array' THEN metadata_json->'subtopics' ELSE '[]'::jsonb END) s) AS subtopic_ids
      FROM concepts WHERE status='active' AND level_code=$1 AND slug ~ '${TOPIC_SLUG}'`, [level]),
    query(`SELECT p.topic_id, p.subtopic_id FROM learner_subtopic_progress p JOIN concepts c ON c.slug=p.topic_id
      WHERE p.user_id=$1 AND p.status='completed' AND c.level_code=$2`, [userId, level]),
    // Due items: the ones a session can serve (Today and the session plan use
    // the same accent and answerable filters). Learned items stay learned
    // whatever the accent.
    query(`SELECT COUNT(*) FILTER (WHERE s.due_at<=NOW() AND ${dialectPredicate(profile?.dialect_variant)} AND ${answerableSql()})::int AS due,
        COUNT(*) FILTER (WHERE s.repetitions>0)::int AS learned
      FROM learner_item_state s JOIN content_items i ON i.id=s.item_id AND i.status='published'
      LEFT JOIN content_revisions r ON r.item_id=i.id AND r.revision=i.current_revision WHERE s.user_id=$1`, [userId]),
    getDueLessonReviews(query, userId, new URLSearchParams({ due: 'today', tz: timeZone })),
    query(`SELECT c.slug, c.title, c.level_code AS level, COUNT(*) FILTER (WHERE a.correct)::int AS right, COUNT(*)::int AS total
      FROM learning_attempts a JOIN content_concepts cc ON cc.item_id=a.item_id JOIN concepts c ON c.id=cc.concept_id AND c.status='active'
      WHERE a.user_id=$1 AND a.score IS NOT NULL AND a.correct IS NOT NULL AND a.created_at >= ${after}
      GROUP BY c.slug, c.title, c.level_code`, bounds),
    // Lesson evidence is dated by first completion, not by the row's last
    // touch: reopening a lesson bumps updated_at while the assessment
    // scores stay weeks old, so updated_at would count stale answers in
    // a 7d/12w window. Unfinished lessons have no completion date, so
    // their scores count only for `all` (where $2 is NULL).
    query(`SELECT c.slug, c.title, c.level_code, p.step_scores FROM learner_subtopic_progress p JOIN concepts c ON c.slug=p.topic_id AND c.status='active'
      WHERE p.user_id=$1 AND ($2::timestamp IS NULL OR p.completed_at >= ${after})`, bounds),
  ]);

  const streak = summarizeActivity(activity, today);
  const heatmapFrom = since && since > shiftDate(today, -(HEATMAP_DAYS - 1)) ? since : shiftDate(today, -(HEATMAP_DAYS - 1));
  const lessonsDue = lessonReviews.body.reviews.length;
  return {
    status: 200,
    body: {
      range,
      since,
      today,
      time_zone: timeZone,
      level,
      topics_mastered: topicsMastered(topics, completed),
      topics_total: topics.length,
      streak: { current: streak.currentStreak, best: streak.longestStreak, studied_today: streak.studiedToday },
      answers: totals.answers,
      first_tries: totals.first_tries,
      first_try_correct: totals.first_correct,
      first_try_accuracy: share(totals.first_correct, totals.first_tries),
      reviews_due: { total: items.due + lessonsDue, items: items.due, lessons: lessonsDue },
      items_learned: items.learned,
      heatmap: heatmapDays(streak.days, heatmapFrom, today),
      skills: skillList(skillTotals(skillRows)),
      weak_concepts: weakConcepts([...practiceConcepts, ...lessonScores(lessonRows)]),
    },
  };
}
