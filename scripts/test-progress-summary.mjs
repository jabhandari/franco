// FRA-258: the pure parts of GET /api/me/progress/summary.
import assert from 'node:assert/strict';
import { conceptLink, getProgressSummary, heatmapDays, lessonScores, rangeStart, skillList, topicsMastered, weakConcepts } from '../server/progress-summary.js';
import { skillTotals } from '../server/today.js';

// Ranges count today: 7 days back to 6 days ago; all time has no start.
assert.equal(rangeStart('7d', '2026-12-08'), '2026-12-02');
assert.equal(rangeStart('12w', '2026-12-08'), '2026-09-16');
assert.equal(rangeStart('all', '2026-12-08'), null);
assert.equal(rangeStart('7d', '2026-03-03'), '2026-02-25', 'across a month end');

// The heatmap fills days without activity, oldest first.
assert.deepEqual(heatmapDays([{ date: '2026-12-01', attempts: 9 }, { date: '2026-12-03', attempts: 2 }, { date: '2026-12-05', attempts: 1 }], '2026-12-02', '2026-12-04'),
  [{ date: '2026-12-02', attempts: 0 }, { date: '2026-12-03', attempts: 2 }, { date: '2026-12-04', attempts: 0 }]);
assert.equal(heatmapDays([], '2026-09-15', '2026-12-07').length, 84);

// A topic is mastered when every lesson is done, as My path counts it.
const topics = [{ slug: 'B1-01', subtopic_ids: ['a', 'b'] }, { slug: 'B1-02', subtopic_ids: ['a'] }, { slug: 'B1-03', subtopic_ids: [] }];
assert.equal(topicsMastered(topics, [{ topic_id: 'B1-01', subtopic_id: 'a' }, { topic_id: 'B1-01', subtopic_id: 'b' }, { topic_id: 'B1-02', subtopic_id: 'z' }]), 1);
assert.equal(topicsMastered(topics, [{ topic_id: 'B1-02', subtopic_id: 'a' }, { topic_id: 'B1-01', subtopic_id: 'a' }]), 1, 'half a topic is not mastered');
assert.equal(topicsMastered(topics, []), 0, 'a topic without lessons is never mastered');

// Skills use the same item-type mapping as Today and Practice.
const skills = skillList(skillTotals([
  { item_type: 'listen_repeat', skill_id: null, first_tries: 4, first_correct: 3 },
  { item_type: 'free_text', skill_id: 'ecrire', first_tries: 2, first_correct: 0 },
  { item_type: 'multiple_choice', skill_id: null, first_tries: 3, first_correct: 2 },
]));
assert.deepEqual(skills, [
  { skill: 'ecouter', label: 'Listening', answered: 4, correct: 3, accuracy: 0.75 },
  { skill: 'lire', label: 'Reading', answered: 3, correct: 2, accuracy: 0.67 },
  { skill: 'ecrire', label: 'Writing', answered: 2, correct: 0, accuracy: 0 },
  { skill: 'parler', label: 'Speaking', answered: 4, correct: 3, accuracy: 0.75 },
]);

// Lesson step scores sum per topic.
assert.deepEqual(lessonScores([
  { slug: 'B1-09', title: 'Subjunctive', level_code: 'B1', step_scores: { quick_check: { correct: 2, total: 5 }, your_turn: { correct: 1, total: 3 } } },
  { slug: 'B1-09', title: 'Subjunctive', level_code: 'B1', step_scores: { quick_check: { correct: 4, total: 4 } } },
  { slug: 'B1-10', title: 'Relatives', level_code: 'B1', step_scores: {} },
]), [
  { slug: 'B1-09', title: 'Subjunctive', level: 'B1', right: 7, total: 12 },
  { slug: 'B1-10', title: 'Relatives', level: 'B1', right: 0, total: 0 },
]);

// Completion markers are not answers: 5 of 7 questions right stays 5/7
// (and so stays below the 80 % weak-concept line), not 8/10; a lesson with
// only markers contributes no answers at all.
assert.deepEqual(lessonScores([
  { slug: 'B1-09', title: 'Subjunctive', level_code: 'B1', step_scores: { learn: { correct: 1, total: 1 }, quick_check: { correct: 3, total: 4 }, your_turn: { correct: 1, total: 2 }, read: { correct: 1, total: 1 }, watch_out: { correct: 1, total: 1 }, master_it: { correct: 1, total: 1 } } },
  { slug: 'B1-10', title: 'Relatives', level_code: 'B1', step_scores: { learn: { correct: 1, total: 1 }, read: { correct: 1, total: 1 } } },
]), [
  { slug: 'B1-09', title: 'Subjunctive', level: 'B1', right: 5, total: 7 },
  { slug: 'B1-10', title: 'Relatives', level: 'B1', right: 0, total: 0 },
]);

// Lesson links only for curriculum topics.
assert.equal(conceptLink('B1-09', 'B1'), '/app/path?level=B1&topic=B1-09');
assert.equal(conceptLink('relative-pronouns', 'B1'), null);
assert.equal(conceptLink('B1-09', null), null);

// Weak concepts: merged per concept, enough answers, below 80 %, lowest first.
const weak = weakConcepts([
  { slug: 'B1-09', title: 'Subjunctive', level: 'B1', right: 2, total: 4 },
  { slug: 'B1-09', title: 'Subjunctive', level: 'B1', right: 1, total: 4 },
  { slug: 'few', title: 'Too few', level: 'B1', right: 0, total: 4 },
  { slug: 'good', title: 'Known', level: 'B1', right: 8, total: 10 },
  { slug: 'grammar', title: 'Pronouns', level: 'B1', right: 3, total: 10 },
  { slug: 'tie-big', title: 'Tie', level: 'B1', right: 6, total: 20 },
]);
assert.deepEqual(weak.map(entry => [entry.slug, entry.right, entry.total, entry.accuracy, entry.link]), [
  ['tie-big', 6, 20, 0.3, null],
  ['grammar', 3, 10, 0.3, null],
  ['B1-09', 3, 8, 0.38, '/app/path?level=B1&topic=B1-09'],
], 'ties go to the concept with more answers; 80 % is not weak; 4 answers are too few');
assert.equal(weakConcepts(Array.from({ length: 9 }, (_, n) => ({ slug: `c${n}`, title: 'x', level: 'A1', right: n, total: 10 }))).length, 5, 'five at most');
assert.deepEqual(weakConcepts([]), []);

// Lesson evidence in a range is dated by first completion, not by the
// row's last touch: a lesson whose Quick check is weeks old but was
// reopened today counts in `all` but not in 7d, while a lesson completed
// in range does. The fake query emulates the database: it filters the
// lesson rows by completed_at only when the SQL asks for it, so dropping
// the predicate fails this test.
const lessonFixture = [
  { slug: 'B1-09', title: 'Subjunctive', level_code: 'B1', step_scores: { quick_check: { correct: 2, total: 5 }, your_turn: { correct: 1, total: 3 } }, completed_at: '2026-11-15T10:00:00Z' },
  { slug: 'B1-10', title: 'Relatives', level_code: 'B1', step_scores: { quick_check: { correct: 4, total: 5 }, your_turn: { correct: 2, total: 3 } }, completed_at: '2026-12-05T10:00:00Z' },
  { slug: 'B1-11', title: 'Conditionals', level_code: 'B1', step_scores: { quick_check: { correct: 1, total: 5 }, your_turn: { correct: 1, total: 3 } }, completed_at: null },
];
async function summaryQuery(sql, params = []) {
  if (sql.includes('FROM learner_profiles')) return [{ current_level: 'B1' }];
  if (sql.includes('COUNT(*)::int AS answers')) return [{ answers: 0, first_tries: 0, first_correct: 0 }];
  if (sql.includes('GROUP BY item_type, skill_id')) return [];
  if (sql.includes('FROM learner_activity_days')) return [];
  if (sql.includes("FROM concepts WHERE status='active'")) return [];
  if (sql.includes('SELECT p.topic_id, p.subtopic_id FROM learner_subtopic_progress')) return [];
  if (sql.includes('FROM learner_item_state')) return [{ due: 0, learned: 0 }];
  if (sql.includes('p.step_scores')) {
    const [, since] = params;
    if (!sql.includes('completed_at') || since === null) return lessonFixture;
    const start = Date.parse(`${since}T00:00:00Z`);
    return lessonFixture.filter(row => row.completed_at && Date.parse(row.completed_at) >= start);
  }
  if (sql.includes('next_review_at')) return [];
  if (sql.includes('FROM learning_attempts a JOIN content_concepts')) return [];
  throw new Error(`unexpected query: ${sql}`);
}
const summaryNow = new Date('2026-12-08T12:00:00Z');
const week = await getProgressSummary(summaryQuery, 'user-1', new URLSearchParams({ range: '7d', tz: 'UTC' }), summaryNow);
assert.deepEqual(week.body.weak_concepts.map(entry => entry.slug), ['B1-10'],
  '7d counts only the lesson completed in range, not the reopened stale one or the unfinished one');
const allTime = await getProgressSummary(summaryQuery, 'user-1', new URLSearchParams({ range: 'all', tz: 'UTC' }), summaryNow);
assert.deepEqual(allTime.body.weak_concepts.map(entry => entry.slug), ['B1-11', 'B1-09', 'B1-10'],
  'all time still counts every lesson, lowest accuracy first');
console.log('Progress summary: ranges, heatmap days, topics mastered, skills, lesson scores, concept links and weak concepts.');
