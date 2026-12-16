// FRA-251: GET /api/me/today, everything the Today page shows in one call.
//
// Each block loads on its own and degrades to null: an empty source (no
// stories left at the level, no lesson pack) or a failing query never fails
// the response. Blocks that failed, as opposed to having no data, are listed
// in `unavailable`. Loaders reuse the module functions behind the existing
// routes (streak, words of the day, stories, lesson reviews, conversation);
// nothing here calls our own HTTP routes.
import { LEARNING_SKILL_ITEM_TYPES } from '../shared/learning-skills.js';
import { LESSON_STEPS, lessonRemainingMinutes } from '../shared/lesson-steps.js';
import { NCLC_EXAMS, NCLC_SOURCE } from '../shared/nclc.js';
import { CEFR_LEVELS, estimateSkill } from '../shared/practice-estimate.js';
import { conversationConcepts, conversationScenario } from './conversation.js';
import { dialectPredicate } from './dialects.js';
import { answerableSql } from './item-integrity.js';
import { getDueLessonReviews } from './learn-progress.js';
import { isoDate } from './learner-goals.js';
import { getLessonPosition } from './lesson-positions.js';
import { dayNumber, localDateString, normalizeTimeZone, summarizeActivity } from './streak.js';

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
// TCF and TEF sections run in this order.
export const SKILL_ORDER = ['ecouter', 'lire', 'ecrire', 'parler'];
export const SKILL_LABELS = { ecouter: 'Listening', lire: 'Reading', ecrire: 'Writing', parler: 'Speaking' };
export const WEAKEST_SKILL_DAYS = 30;
export const WEAKEST_SKILL_MIN_ATTEMPTS = 8;
// FRA-269: first tries from this many days feed the practice-grade NCLC estimate.
export const ESTIMATE_DAYS = 90;
// Lesson steps and minutes live in shared/ so My path quotes the same time.
export { LESSON_STEPS, lessonRemainingMinutes };
export const DEFAULT_DAILY_MINUTES = 10;
// One attempt counts for at most 10 minutes, so a tab left open doesn't fill the day.
export const ATTEMPT_CAP_MS = 10 * 60_000;
export const STEP_MINUTES = { drill: 10, words: 3, story: 5, speak: 3 };
const TARGET_SCALES = { tcf_canada: 'nclc', tef_canada: 'nclc', delf_dalf: 'cefr' };

// A recorded skill_id (free text, spoken or written) wins; otherwise the item
// type counts toward every skill it trains (listen_repeat trains listening and
// speaking), as in the Progress page.
function rowSkills(row) {
  return SKILL_ORDER.includes(row.skill_id)
    ? [row.skill_id]
    : SKILL_ORDER.filter(skill => LEARNING_SKILL_ITEM_TYPES[skill].includes(row.item_type));
}

// First-try accuracy and last practice per skill, from attempts grouped by
// item type and skill_id, attributed to skills by rowSkills.
export function skillTotals(rows) {
  const totals = Object.fromEntries(SKILL_ORDER.map(skill => [skill, { attempts: 0, correct: 0, last_at: null }]));
  for (const row of rows) {
    const skills = rowSkills(row);
    const last = row.last_at ? new Date(row.last_at) : null;
    for (const skill of skills) {
      const total = totals[skill];
      total.attempts += Number(row.first_tries) || 0;
      total.correct += Number(row.first_correct) || 0;
      if (last && (!total.last_at || last > total.last_at)) total.last_at = last;
    }
  }
  return totals;
}

// First tries per skill and item CEFR level, attributed to skills as in
// skillTotals. Rows: item_type, skill_id, cefr_level, first_tries, first_correct.
export function levelTotals(rows) {
  const totals = Object.fromEntries(SKILL_ORDER.map(skill => [skill, Object.fromEntries(CEFR_LEVELS.map(level => [level, { attempts: 0, correct: 0 }]))]));
  for (const row of rows) {
    if (!CEFR_LEVELS.includes(row.cefr_level)) continue;
    for (const skill of rowSkills(row)) {
      totals[skill][row.cefr_level].attempts += Number(row.first_tries) || 0;
      totals[skill][row.cefr_level].correct += Number(row.first_correct) || 0;
    }
  }
  return totals;
}

// FRA-269: first tries by item CEFR level over ESTIMATE_DAYS. Shared with
// GET /api/me/exam/overview (FRA-274) so both screens show the same estimate.
// Graded attempts only: speaking prompts, spoken repeats, free text and rubric
// items record correct=true for completion with score NULL, which says
// nothing about accuracy.
export async function loadLevelTotals(query, userId) {
  return levelTotals(await query(`SELECT a.item_type, a.skill_id, i.cefr_level,
      COUNT(*) FILTER (WHERE a.attempt_number=1)::int AS first_tries,
      COUNT(*) FILTER (WHERE a.attempt_number=1 AND a.correct)::int AS first_correct
    FROM learning_attempts a JOIN content_items i ON i.id=a.item_id
    WHERE a.user_id=$1 AND a.item_type IS NOT NULL AND a.score IS NOT NULL AND a.created_at >= NOW() - make_interval(days => $2)
    GROUP BY a.item_type, a.skill_id, i.cefr_level`, [userId, ESTIMATE_DAYS]));
}

const NO_ESTIMATE = { low: null, high: null, point: null, confidence: 'low', attempts: 0 };

// FRA-269: practice-grade NCLC estimate per skill, for TCF and TEF Canada
// goals only (DELF/DALF report CEFR, not NCLC). Always computed on the TCF
// scale (shared/practice-estimate.js). Null when the levels couldn't load.
export function estimatesBlock(kind, byLevel) {
  if (!byLevel || !NCLC_EXAMS.includes(kind)) return null;
  return {
    basis: 'tcf_canada',
    source: NCLC_SOURCE,
    window_days: ESTIMATE_DAYS,
    skills: SKILL_ORDER.map(skill => ({ skill, label: SKILL_LABELS[skill], ...(estimateSkill(skill, byLevel[skill]) ?? NO_ESTIMATE) })),
  };
}

// The skill with the lowest first-try accuracy, among skills with enough
// first tries to judge. Ties go to the earlier exam section.
export function weakestSkill(totals, minAttempts = WEAKEST_SKILL_MIN_ATTEMPTS) {
  let weakest = null;
  for (const skill of SKILL_ORDER) {
    const { attempts, correct } = totals[skill];
    if (attempts < minAttempts) continue;
    const accuracy = correct / attempts;
    if (!weakest || accuracy < weakest.accuracy) weakest = { skill, label: SKILL_LABELS[skill], accuracy, attempts };
  }
  return weakest && { ...weakest, accuracy: Math.round(weakest.accuracy * 100) / 100 };
}

// "Coming up this week": the exam section practised longest ago, never
// practised first, in exam order. A suggestion from history; no schedule
// is stored.
export function nextMockSection(totals) {
  const lastAt = skill => totals[skill].last_at?.getTime() ?? -1;
  const [skill] = [...SKILL_ORDER].sort((a, b) => lastAt(a) - lastAt(b));
  return {
    kind: 'mock_section',
    skill,
    label: SKILL_LABELS[skill],
    last_practiced_at: totals[skill].last_at ? totals[skill].last_at.toISOString() : null,
    link: `/app/exam?section=${skill}`,
  };
}

export function partOfDay(now, timeZone) {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone, hour: 'numeric', hourCycle: 'h23' }).format(now));
  return hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
}

// About 30 seconds per item review and 3 minutes per lesson review, capped.
export function reviewMinutes(items, lessons) {
  return Math.min(15, Math.max(1, Math.ceil(items * 0.5 + lessons * 3)));
}

// Where due reviews are done. SM-2 items come back in a practice session;
// a lesson review reopens the lesson on the path. (/app/review is the
// content-review studio, not a learner screen.)
export function reviewLink(itemCount, nextLesson) {
  if (itemCount > 0 || !nextLesson) return '/app/session';
  return `/app/path?${new URLSearchParams({ level: nextLesson.level, topic: nextLesson.topic_id, subtopic: nextLesson.subtopic_id })}`;
}

// The first playable subtopic not completed, starting with the topic last
// opened. A subtopic is playable when its topic's published pack has its
// lesson (`playable`, the pack's subtopic_lessons keys); the rest show "In
// preparation" on My path, so Today never sends the learner there.
export function nextSubtopic(topics, completedRows, firstTopicId = null) {
  const key = (topicId, subtopicId) => `${topicId}\u0000${subtopicId}`;
  const done = new Set(completedRows.map(row => key(row.topic_id, row.subtopic_id)));
  const ordered = [...topics.filter(t => t.topic_id === firstTopicId), ...topics.filter(t => t.topic_id !== firstTopicId)];
  for (const topic of ordered) {
    const playable = new Set(topic.playable ?? []);
    const index = (topic.metadata_json?.subtopics ?? []).findIndex(s => playable.has(s.subtopic_id) && !done.has(key(topic.topic_id, s.subtopic_id)));
    if (index >= 0) return { topic, index };
  }
  return null;
}

// One example phrase: the published subtopic pack's first example, else
// the topic's own examples.
export function lessonPhrase(packExample, metadata) {
  const text = value => (typeof value === 'string' && value.trim() ? value : null);
  if (text(packExample?.french)) return { french: packExample.french, english: text(packExample.english) };
  const item = metadata?.example_items?.find(row => text(row?.french));
  if (item) return { french: item.french, english: text(item.english) };
  const row = metadata?.examples?.find(entry => Array.isArray(entry) && text(entry[0]));
  return row ? { french: row[0], english: text(row[1]) } : null;
}

export function minutesBlock(row, dailyMinutes) {
  const minutes = Math.floor(Number(row.ms) / 60_000);
  return {
    done: minutes,
    goal: dailyMinutes ?? DEFAULT_DAILY_MINUTES,
    goal_source: dailyMinutes ? 'profile' : 'default',
    // Word-of-the-day answers carry no duration, so they are reported but
    // not added to `done`.
    sources: {
      practice: { counted: true, attempts: row.attempts, minutes },
      words_of_day: { counted: false, answers: row.word_answers },
    },
  };
}

export function examBlock(profile, today, totals, byLevel = null) {
  const date = isoDate(profile.exam_date);
  const days = date ? dayNumber(date) - dayNumber(today) : null;
  return {
    kind: profile.goal_detail ?? null,
    date,
    days_left: days !== null && days >= 0 ? days : null,
    passed: days !== null && days < 0,
    window: profile.exam_window ?? null,
    target_score: profile.target_score ?? null,
    target_scale: TARGET_SCALES[profile.goal_detail] ?? null,
    estimates: estimatesBlock(profile.goal_detail, byLevel),
    coming_up: totals ? nextMockSection(totals) : null,
  };
}

// The ordered plan. Exam mode is the design's three steps (weakest-skill
// drill, a path lesson, reviews); everyday mode fits steps to the daily
// goal. Steps that don't make the plan are offered under `more`.
export function buildPlan({ mode, goalMinutes, weakest, comingUp, lesson, reviews, words, story, speak }) {
  const drillSkill = weakest?.skill ?? comingUp?.skill ?? null;
  const steps = {
    drill: drillSkill && { kind: 'drill', title: `${SKILL_LABELS[drillSkill]} drill`, minutes: STEP_MINUTES.drill, link: `/app/practice?skill=${drillSkill}` },
    lesson: lesson && { kind: 'lesson', title: lesson.title, minutes: lesson.remaining_minutes, link: lesson.link },
    review: reviews?.due ? { kind: 'review', title: `${reviews.due} review${reviews.due === 1 ? '' : 's'} due`, minutes: reviewMinutes(reviews.items, reviews.lessons), link: reviews.link } : null,
    words: words && !words.completed ? { kind: 'words', title: 'Words of the day', minutes: STEP_MINUTES.words, link: words.link } : null,
    story: story && { kind: 'story', title: story.title, minutes: STEP_MINUTES.story, link: story.link },
    speak: speak && { kind: 'speak', title: 'Say it out loud', minutes: STEP_MINUTES.speak, link: speak.link },
  };
  const order = mode === 'exam' ? ['drill', 'lesson', 'review', 'words', 'story', 'speak'] : ['lesson', 'words', 'review', 'story', 'speak'];
  const available = order.map(kind => steps[kind]).filter(Boolean);
  if (mode === 'exam') return { plan: available.slice(0, 3), more: available.slice(3) };
  const plan = [], more = [];
  let used = 0;
  for (const step of available) {
    if (!plan.length || used + step.minutes <= goalMinutes) { plan.push(step); used += step.minutes; }
    else more.push(step);
  }
  return { plan, more };
}

const loaders = {
  async streak({ query }, { userId, today }) {
    const summary = summarizeActivity(await query('SELECT activity_date, attempts_count FROM learner_activity_days WHERE user_id=$1 ORDER BY activity_date', [userId]), today);
    return { current: summary.currentStreak, best: summary.longestStreak, studied_today: summary.studiedToday };
  },

  async minutes({ query }, { userId, timeZone, today, profile }) {
    const [row] = await query(`WITH practice AS (
        SELECT COUNT(*)::int AS attempts, COALESCE(SUM(LEAST(GREATEST(duration_ms,0),$4)),0)::bigint AS ms
        FROM learning_attempts
        WHERE user_id=$1 AND created_at >= (date_trunc('day', NOW() AT TIME ZONE $2) AT TIME ZONE $2))
      SELECT p.attempts, p.ms, (SELECT COUNT(*)::int FROM word_practice_answers WHERE user_id=$1 AND local_date=$3) AS word_answers
      FROM practice p`, [userId, timeZone, today, ATTEMPT_CAP_MS]);
    return minutesBlock(row, profile?.daily_minutes ?? null);
  },

  async skills({ query }, { userId }) {
    // Graded first tries only: speaking prompts, spoken repeats, free text
    // and rubric items record correct=true with score NULL for completion,
    // which says nothing about accuracy (the same rule as loadLevelTotals
    // and the progress summary). last_at still covers every attempt, so
    // ungraded practice counts as practised for "coming up".
    return skillTotals(await query(`SELECT item_type, skill_id,
        COUNT(*) FILTER (WHERE attempt_number=1 AND score IS NOT NULL AND created_at >= NOW() - make_interval(days => $2))::int AS first_tries,
        COUNT(*) FILTER (WHERE attempt_number=1 AND score IS NOT NULL AND correct AND created_at >= NOW() - make_interval(days => $2))::int AS first_correct,
        MAX(created_at) AS last_at
      FROM learning_attempts WHERE user_id=$1 AND item_type IS NOT NULL
      GROUP BY item_type, skill_id`, [userId, WEAKEST_SKILL_DAYS]));
  },

  // FRA-269: first tries by item CEFR level, for the NCLC estimate.
  async levels({ query }, { userId }) {
    return loadLevelTotals(query, userId);
  },

  // The lesson in progress, else the next unfinished subtopic of the topic
  // last opened, else of the learner's level. Only lessons a published pack
  // carries: the rest can't be opened yet.
  async continue({ query }, { userId, level }) {
    const [current] = await query(`SELECT p.topic_id, p.subtopic_id, p.step_scores, c.title, c.level_code, c.metadata_json
      FROM learner_subtopic_progress p JOIN concepts c ON c.slug=p.topic_id AND c.status='active'
      JOIN curriculum_lessons l ON l.topic_id=p.topic_id AND l.published_pack_json IS NOT NULL
      WHERE p.user_id=$1 AND p.status='in_progress' AND l.published_pack_json->'subtopic_lessons'->p.subtopic_id IS NOT NULL
      ORDER BY p.updated_at DESC LIMIT 1`, [userId]);
    const currentIndex = (current?.metadata_json?.subtopics ?? []).findIndex(s => s.subtopic_id === current.subtopic_id);
    let pick = currentIndex >= 0 ? { topic: current, index: currentIndex, state: 'in_progress', stepScores: current.step_scores } : null;
    if (!pick) {
      const opened = (await getLessonPosition(query, userId)).lesson?.slug ?? null;
      const topics = await query(`SELECT c.slug AS topic_id, c.title, c.level_code, c.metadata_json,
        ARRAY(SELECT jsonb_object_keys(CASE WHEN jsonb_typeof(l.published_pack_json->'subtopic_lessons')='object' THEN l.published_pack_json->'subtopic_lessons' END)) AS playable
        FROM concepts c JOIN curriculum_lessons l ON l.topic_id=c.slug AND l.published_pack_json IS NOT NULL
        WHERE c.status='active' AND (c.level_code=$1 OR c.slug=$2) ORDER BY c.list_order NULLS LAST, c.title, c.id`, [level, opened]);
      const completed = topics.length ? await query(`SELECT topic_id, subtopic_id FROM learner_subtopic_progress
        WHERE user_id=$1 AND status='completed' AND topic_id = ANY($2::text[])`, [userId, topics.map(t => t.topic_id)]) : [];
      const next = nextSubtopic(topics, completed, opened);
      pick = next && { ...next, state: 'next', stepScores: null };
    }
    if (!pick) return null;
    const { topic, index } = pick;
    const subtopics = topic.metadata_json.subtopics;
    const subtopic = subtopics[index];
    const [pack] = await query(`SELECT published_pack_json->'subtopic_lessons'->($2::text)->'example_items'->0 AS example
      FROM curriculum_lessons WHERE topic_id=$1 AND published_pack_json IS NOT NULL`, [topic.topic_id, subtopic.subtopic_id]);
    return {
      state: pick.state,
      topic_id: topic.topic_id,
      subtopic_id: subtopic.subtopic_id,
      level: topic.level_code,
      topic_title: topic.title,
      title: subtopic.title ?? topic.title,
      position: { index: index + 1, total: subtopics.length },
      remaining_minutes: lessonRemainingMinutes(pick.stepScores),
      phrase: lessonPhrase(pack?.example, topic.metadata_json),
      link: `/app/path?${new URLSearchParams({ level: topic.level_code, topic: topic.topic_id, subtopic: subtopic.subtopic_id })}`,
    };
  },

  // SM-2 item reviews due now plus lesson reviews due by the end of the day.
  // Items count only when the session would serve them: published, answerable
  // and in the learner's accent (buildSessionPlan's filters), so the review
  // link never sends a learner to a session without those reviews.
  async reviews({ query }, { userId, timeZone, profile }) {
    const [[items], lessons] = await Promise.all([
      query(`SELECT COUNT(*)::int AS count FROM learner_item_state s JOIN content_items i ON i.id=s.item_id
        JOIN content_revisions r ON r.item_id=i.id AND r.revision=i.current_revision
        WHERE s.user_id=$1 AND s.due_at<=NOW() AND i.status='published' AND ${dialectPredicate(profile?.dialect_variant)} AND ${answerableSql()}`, [userId]),
      getDueLessonReviews(query, userId, new URLSearchParams({ due: 'today', tz: timeZone })),
    ]);
    const lessonReviews = lessons.body.reviews;
    return { due: items.count + lessonReviews.length, items: items.count, lessons: lessonReviews.length, next_lesson: lessonReviews[0] ?? null, link: reviewLink(items.count, lessonReviews[0]) };
  },

  async words({ words }, { userId, timeZone }) {
    const result = await words.today(userId, timeZone);
    if (result.status !== 200 || !result.body.words.length) return null;
    const { date, level, answered_count, total_questions, completed } = result.body;
    return {
      date, level, answered_count, total_questions, completed,
      words: result.body.words.map(({ id, word, gloss, part_of_speech, example_fr, example_en }) => ({ id, word, gloss, part_of_speech, example_fr, example_en })),
      link: '/app/library?tab=words',
    };
  },

  // The next unread story at the learner's level.
  async story({ stories }, { userId, level }) {
    const result = await stories.list(userId);
    const next = result.status === 200 ? result.body.stories.find(s => s.level === level && s.state === 'current') : null;
    return next ? { id: next.id, title: next.title, title_en: next.title_en, level: next.level, answered: next.answered, link: `/app/library?tab=stories&story=${encodeURIComponent(next.id)}` } : null;
  },

  // One speaking prompt, rotating daily. The link carries the day's pick so
  // the conversation screen opens this same scenario (its ?pick= matches
  // GET /api/me/conversation-targets?pick=).
  async speak({ query }, { userId, level, today }) {
    const { concepts, personalized } = await conversationConcepts(query, userId, level);
    const pick = dayNumber(today);
    const scenario = conversationScenario(concepts, pick, personalized);
    const target = scenario.targets[0];
    return {
      prompt: scenario.scenario,
      personalized,
      target: target ? { title: target.title, sentence: target.hint.sentence, pointer: target.hint.pointer } : null,
      link: `/app/conversation?pick=${pick}`,
    };
  },
};

// deps: { query, words: createWordsOfDayService(pool), stories: createStoryService(pool) }.
// user: the signed-in users row ({ id, first_name, … }).
export async function getToday(deps, user, searchParams, now = new Date()) {
  const timeZone = normalizeTimeZone(searchParams.get('tz'));
  const today = localDateString(now, timeZone);
  const unavailable = [];
  const safe = async (name, load) => {
    try { return await load(); }
    catch (error) { console.error(`GET /api/me/today: ${name} unavailable`, error); unavailable.push(name); return null; }
  };
  const profile = await safe('profile', async () => (await deps.query('SELECT * FROM learner_profiles WHERE user_id=$1', [user.id]))[0] ?? null);
  const mode = profile?.learning_goal === 'exam' ? 'exam' : 'everyday';
  const level = LEVELS.includes(profile?.current_level) ? profile.current_level : 'A1';
  const context = { userId: user.id, timeZone, today, now, level, profile };
  // The NCLC estimate's levels query only runs for the exam variant.
  const names = ['streak', 'minutes', 'skills', ...(mode === 'exam' ? ['levels'] : []), 'continue', 'reviews', 'words', 'story', 'speak'];
  const values = await Promise.all(names.map(name => safe(name, () => loaders[name](deps, context))));
  const blocks = Object.fromEntries(names.map((name, i) => [name, values[i]]));
  const weakest = blocks.skills ? weakestSkill(blocks.skills) : null;
  const exam = mode === 'exam' && profile ? examBlock(profile, today, blocks.skills, blocks.levels) : null;
  const { plan, more } = buildPlan({
    mode,
    goalMinutes: blocks.minutes?.goal ?? profile?.daily_minutes ?? DEFAULT_DAILY_MINUTES,
    weakest,
    comingUp: exam?.coming_up ?? null,
    lesson: blocks.continue,
    reviews: blocks.reviews,
    words: blocks.words,
    story: blocks.story,
    speak: blocks.speak,
  });
  return {
    status: 200,
    body: {
      mode,
      level,
      greeting: { first_name: user.first_name ?? null, local_date: today, time_zone: timeZone, part_of_day: partOfDay(now, timeZone) },
      streak: blocks.streak,
      minutes: blocks.minutes,
      plan,
      more,
      continue: blocks.continue,
      words: blocks.words,
      story: blocks.story,
      speak: blocks.speak,
      reviews: blocks.reviews,
      weakest_skill: weakest,
      exam,
      unavailable,
    },
  };
}
