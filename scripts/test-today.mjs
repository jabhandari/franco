// FRA-251: GET /api/me/today composition (server/today.js) without a
// database: pure helpers, both modes, a new user, an exam with no date, and
// blocks degrading to null. The API round trip on real Postgres runs in
// scripts/test-today-api.mjs (CI Integration B).
import assert from 'node:assert/strict';
import { NCLC_SOURCE } from '../shared/nclc.js';
import {
  DEFAULT_DAILY_MINUTES, buildPlan, estimatesBlock, examBlock, getToday, lessonPhrase, lessonRemainingMinutes, levelTotals, minutesBlock,
  nextMockSection, nextSubtopic, partOfDay, reviewLink, reviewMinutes, skillTotals, weakestSkill,
} from '../server/today.js';

const now = new Date('2026-12-08T15:30:00Z');

// Skill totals: a recorded skill_id wins; otherwise the item type counts for every skill it trains.
const totals = skillTotals([
  { item_type: 'listening', skill_id: null, first_tries: 10, first_correct: 4, last_at: '2026-12-01T10:00:00Z' },
  { item_type: 'listen_repeat', skill_id: null, first_tries: 2, first_correct: 2, last_at: '2026-12-07T10:00:00Z' },
  { item_type: 'multiple_choice', skill_id: null, first_tries: 9, first_correct: 8, last_at: '2026-11-20T10:00:00Z' },
  { item_type: 'free_text', skill_id: 'parler', first_tries: 3, first_correct: 1, last_at: '2026-12-02T10:00:00Z' },
  { item_type: 'unknown_type', skill_id: null, first_tries: 50, first_correct: 0, last_at: '2026-12-08T10:00:00Z' },
]);
assert.deepEqual(Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, [v.attempts, v.correct]])), {
  ecouter: [12, 6], lire: [9, 8], ecrire: [0, 0], parler: [5, 3],
});
assert.equal(totals.ecouter.last_at.toISOString(), '2026-12-07T10:00:00.000Z');
// Level totals: same skill attribution, by item CEFR level; unknown levels are ignored.
const byLevel = levelTotals([
  { item_type: 'listening', skill_id: null, cefr_level: 'B1', first_tries: 10, first_correct: 7 },
  { item_type: 'listen_repeat', skill_id: null, cefr_level: 'B1', first_tries: 2, first_correct: 2 },
  { item_type: 'free_text', skill_id: 'parler', cefr_level: 'A2', first_tries: 3, first_correct: 1 },
  { item_type: 'listening', skill_id: null, cefr_level: 'Z9', first_tries: 99, first_correct: 99 },
]);
assert.deepEqual(byLevel.ecouter.B1, { attempts: 12, correct: 9 });
assert.deepEqual(byLevel.parler.B1, { attempts: 2, correct: 2 });
assert.deepEqual(byLevel.parler.A2, { attempts: 3, correct: 1 });
assert.deepEqual(byLevel.lire.B1, { attempts: 0, correct: 0 });
// Estimates only for NCLC exams.
assert.equal(estimatesBlock('delf_dalf', byLevel), null);
assert.equal(estimatesBlock(null, byLevel), null);

// Weakest: lowest first-try accuracy among skills with at least 8 first tries.
assert.deepEqual(weakestSkill(totals), { skill: 'ecouter', label: 'Listening', accuracy: 0.5, attempts: 12 });
assert.deepEqual(weakestSkill(totals, 4), { skill: 'ecouter', label: 'Listening', accuracy: 0.5, attempts: 12 }, 'ties go to exam order');
assert.equal(weakestSkill(skillTotals([])), null, 'no sample, no weakest skill');
// Coming up: never-practised sections first, then the oldest.
assert.equal(nextMockSection(totals).skill, 'ecrire');
assert.equal(nextMockSection(totals).last_practiced_at, null);
assert.equal(nextMockSection({ ...totals, ecrire: { attempts: 1, correct: 1, last_at: new Date('2026-12-08T00:00:00Z') } }).skill, 'lire');
assert.equal(nextMockSection(skillTotals([])).skill, 'ecouter');

// Small helpers.
assert.equal(partOfDay(now, 'UTC'), 'afternoon');
assert.equal(partOfDay(now, 'America/Toronto'), 'morning');
assert.equal(partOfDay(now, 'Asia/Kolkata'), 'evening');
assert.equal(partOfDay(now, 'Asia/Tokyo'), 'morning', 'past midnight');
assert.equal(lessonRemainingMinutes(null), 6);
assert.equal(lessonRemainingMinutes({ learn: { correct: 1, total: 1 }, quick_check: { correct: 2, total: 3 } }), 4);
assert.equal(lessonRemainingMinutes(Object.fromEntries(['learn', 'quick_check', 'your_turn', 'read', 'watch_out', 'master_it'].map(s => [s, { correct: 1, total: 1 }]))), 1);
assert.equal(reviewMinutes(4, 1), 5);
assert.equal(reviewMinutes(100, 10), 15);
assert.equal(reviewMinutes(1, 0), 1);
assert.deepEqual(lessonPhrase({ french: 'Bonjour.', english: 'Hello.' }, null), { french: 'Bonjour.', english: 'Hello.' });
assert.deepEqual(lessonPhrase(null, { examples: [['Salut !', 'Hi!']] }), { french: 'Salut !', english: 'Hi!' });
assert.deepEqual(lessonPhrase({ french: ' ' }, { example_items: [{ french: 'Merci.' }] }), { french: 'Merci.', english: null });
assert.equal(lessonPhrase(null, {}), null);
const topics = [
  { topic_id: 'A1-01', metadata_json: { subtopics: [{ subtopic_id: 'A1-01-1' }, { subtopic_id: 'A1-01-2' }] }, playable: ['A1-01-1', 'A1-01-2'] },
  { topic_id: 'A1-02', metadata_json: { subtopics: [{ subtopic_id: 'A1-02-1' }] }, playable: ['A1-02-1'] },
];
assert.deepEqual(nextSubtopic(topics, [], null), { topic: topics[0], index: 0 });
assert.deepEqual(nextSubtopic(topics, [{ topic_id: 'A1-01', subtopic_id: 'A1-01-1' }], null), { topic: topics[0], index: 1 });
assert.deepEqual(nextSubtopic(topics, [], 'A1-02'), { topic: topics[1], index: 0 }, 'the topic last opened comes first');
assert.equal(nextSubtopic(topics, [{ topic_id: 'A1-01', subtopic_id: 'A1-01-1' }, { topic_id: 'A1-01', subtopic_id: 'A1-01-2' }, { topic_id: 'A1-02', subtopic_id: 'A1-02-1' }]), null);
// Lessons the published pack doesn't carry yet ("In preparation") are skipped.
const partial = [{ ...topics[0], playable: ['A1-01-2'] }, { ...topics[1], playable: [] }];
assert.deepEqual(nextSubtopic(partial, [], null), { topic: partial[0], index: 1 }, 'the first lesson is still in preparation');
assert.equal(nextSubtopic(partial, [{ topic_id: 'A1-01', subtopic_id: 'A1-01-2' }], null), null, 'a topic with no published pack is skipped');
assert.equal(nextSubtopic([{ topic_id: 'A1-03', metadata_json: { subtopics: [{ subtopic_id: 'A1-03-1' }] } }], [], null), null, 'no playable list: nothing to open');
assert.deepEqual(minutesBlock({ attempts: 3, ms: '754000', word_answers: 4 }, null), {
  done: 12, goal: DEFAULT_DAILY_MINUTES, goal_source: 'default',
  sources: { practice: { counted: true, attempts: 3, minutes: 12 }, words_of_day: { counted: false, answers: 4 } },
});
assert.equal(minutesBlock({ attempts: 0, ms: 0, word_answers: 0 }, 20).goal_source, 'profile');

// Exam block: days left from the local date; a past exam reads as passed; no date stays null.
const examProfile = { goal_detail: 'tcf_canada', exam_window: '1_3m', exam_date: new Date(2027, 0, 15), target_score: 7 };
assert.deepEqual(examBlock(examProfile, '2026-12-08', totals), {
  kind: 'tcf_canada', date: '2027-01-15', days_left: 38, passed: false, window: '1_3m', target_score: 7, target_scale: 'nclc',
  estimates: null, coming_up: nextMockSection(totals),
});
assert.equal(examBlock(examProfile, '2026-12-08', totals, levelTotals([])).estimates.skills.length, 4, 'levels loaded: an estimate block');
assert.equal(examBlock({ ...examProfile, exam_date: '2026-12-01' }, '2026-12-08', null).passed, true);
assert.equal(examBlock({ ...examProfile, exam_date: '2026-12-01' }, '2026-12-08', null).days_left, null);
const undated = examBlock({ goal_detail: 'delf_dalf', exam_window: 'none', exam_date: null, target_score: null }, '2026-12-08', null);
assert.deepEqual([undated.date, undated.days_left, undated.passed, undated.target_scale, undated.coming_up], [null, null, false, 'cefr', null]);

// Review links: items are reviewed in a session; a lesson review alone
// reopens that lesson on the path.
const dueLesson = { level: 'A1', topic_id: 'A1-01', subtopic_id: 'A1-01-2' };
assert.equal(reviewLink(0, null), '/app/session');
assert.equal(reviewLink(3, dueLesson), '/app/session');
assert.equal(reviewLink(0, dueLesson), '/app/path?level=A1&topic=A1-01&subtopic=A1-01-2');

// Plans.
const lesson = { title: 'Alphabet', remaining_minutes: 6, link: '/app/path?level=A1' };
const reviews = { due: 5, items: 4, lessons: 1, link: '/app/session' };
const words = { completed: false, link: '/app/library?tab=words' };
const story = { title: 'Le café', link: '/app/library?tab=stories&story=story-01' };
const speak = { link: '/app/conversation' };
let built = buildPlan({ mode: 'exam', goalMinutes: 10, weakest: { skill: 'lire' }, comingUp: { skill: 'ecrire' }, lesson, reviews, words, story, speak });
assert.deepEqual(built.plan.map(s => s.kind), ['drill', 'lesson', 'review']);
assert.deepEqual(built.plan[0], { kind: 'drill', title: 'Reading drill', minutes: 10, link: '/app/practice?skill=lire' });
assert.deepEqual(built.plan[2], { kind: 'review', title: '5 reviews due', minutes: 5, link: '/app/session' });
assert.deepEqual(built.more.map(s => s.kind), ['words', 'story', 'speak']);
built = buildPlan({ mode: 'exam', goalMinutes: 10, weakest: null, comingUp: { skill: 'ecrire' }, lesson: null, reviews: { ...reviews, due: 0 }, words, story, speak });
assert.deepEqual(built.plan.map(s => s.kind), ['drill', 'words', 'story'], 'without a weakest skill the drill follows the coming-up section');
assert.equal(built.plan[0].link, '/app/practice?skill=ecrire');
built = buildPlan({ mode: 'everyday', goalMinutes: 10, weakest: { skill: 'lire' }, comingUp: null, lesson, reviews, words, story, speak });
assert.deepEqual(built.plan.map(s => s.kind), ['lesson', 'words'], 'fits the 10-minute goal');
assert.deepEqual(built.more.map(s => s.kind), ['review', 'story', 'speak']);
built = buildPlan({ mode: 'everyday', goalMinutes: 5, weakest: null, comingUp: null, lesson, reviews: null, words: { ...words, completed: true }, story: null, speak: null });
assert.deepEqual(built.plan.map(s => s.kind), ['lesson'], 'the first step always makes the plan');
assert.deepEqual(buildPlan({ mode: 'everyday', goalMinutes: 10 }), { plan: [], more: [] });

// getToday with a fake database.
function fakeDb(data) {
  const calls = [];
  const routes = [
    [/FROM learner_profiles/, () => data.profile ? [data.profile] : []],
    [/learner_activity_days/, () => data.activity ?? []],
    [/WITH practice/, () => [data.minutes ?? { attempts: 0, ms: '0', word_answers: 0 }]],
    [/GROUP BY item_type, skill_id/, () => data.skills ?? []],
    [/GROUP BY a\.item_type, a\.skill_id, i\.cefr_level/, () => data.levels ?? []],
    [/p\.status='in_progress'/, () => data.inProgress ?? []],
    [/learner_lesson_positions/, () => data.position ?? []],
    [/slug AS topic_id/, () => data.topics ?? []],
    [/status='completed' AND topic_id = ANY/, () => data.completed ?? []],
    [/AS example\s+FROM curriculum_lessons/, () => data.pack ?? []],
    [/learner_item_state/, () => [{ count: data.itemReviews ?? 0 }]],
    [/next_review_at IS NOT NULL/, () => data.lessonReviews ?? []],
    [/learner_concept_mastery/, () => data.weak ?? []],
    [/FROM concepts WHERE level_code=\$1/, () => data.starters ?? []],
  ];
  const query = async (sql, params) => {
    calls.push(sql);
    const route = routes.find(([pattern]) => pattern.test(sql));
    if (!route) throw new Error(`unexpected SQL: ${sql}`);
    if (data.fail?.test(sql)) throw new Error('boom');
    return route[1](params);
  };
  return { query, calls };
}
const wordsService = body => ({ today: async () => ({ status: 200, body }) });
const storiesService = list => ({ list: async () => ({ status: 200, body: { stories: list } }) });
const quietly = async run => { const error = console.error; console.error = () => {}; try { return await run(); } finally { console.error = error; } };
const user = { id: 'u1', first_name: 'Lina' };
const params = new URLSearchParams({ tz: 'America/Toronto' });
const subtopics = [{ subtopic_id: 'A1-01-1', title: 'Alphabet' }, { subtopic_id: 'A1-01-2', title: 'Greetings' }];

// A new user with no data: everything empty degrades to null, nothing fails.
let db = fakeDb({});
let today = (await getToday({ query: db.query, words: wordsService({ words: [] }), stories: storiesService([]) }, { id: 'new', first_name: null }, new URLSearchParams(), now)).body;
assert.equal(today.mode, 'everyday');
assert.equal(today.level, 'A1');
assert.deepEqual(today.greeting, { first_name: null, local_date: '2026-12-08', time_zone: 'UTC', part_of_day: 'afternoon' });
assert.deepEqual(today.streak, { current: 0, best: 0, studied_today: false });
assert.equal(today.minutes.done, 0);
assert.equal(today.minutes.goal, DEFAULT_DAILY_MINUTES);
for (const block of ['continue', 'words', 'story', 'weakest_skill', 'exam']) assert.equal(today[block], null, block);
assert.deepEqual(today.reviews, { due: 0, items: 0, lessons: 0, next_lesson: null, link: '/app/session' });
assert.equal(today.speak.target, null);
assert.match(today.speak.prompt, /introduce yourself/);
assert.deepEqual(today.plan.map(s => s.kind), ['speak']);
assert.deepEqual(today.unavailable, []);

// Everyday mode with data.
const everydayData = {
  profile: { learning_goal: 'everyday', goal_detail: 'travel', current_level: 'A1', daily_minutes: 10 },
  activity: [{ activity_date: '2026-12-07', attempts_count: 3 }, { activity_date: '2026-12-08', attempts_count: 2 }],
  minutes: { attempts: 6, ms: '250000', word_answers: 4 },
  inProgress: [{ topic_id: 'A1-01', subtopic_id: 'A1-01-2', step_scores: { learn: { correct: 1, total: 1 } }, title: 'French basics', level_code: 'A1', metadata_json: { subtopics } }],
  pack: [{ example: { french: 'Bonjour, Lina !', english: 'Hello, Lina!' } }],
  itemReviews: 3,
  lessonReviews: [{ topic_id: 'A1-01', subtopic_id: 'A1-01-1', next_review_at: new Date('2026-12-08T12:00:00Z'), review_step: 0, level_code: 'A1', title: 'French basics', metadata_json: { subtopics }, policy: null }],
  starters: [{ id: 'c1', slug: 'A1-01', title: 'French basics', description: 'Say hello.', level_code: 'A1', metadata_json: { examples: [['Bonjour !', 'Hello!']] } }],
};
const dailyWords = { date: '2026-12-08', level: 'A1', words: [{ id: 'w1', word: 'le pain', gloss: 'bread', part_of_speech: 'noun', example_fr: 'Le pain est chaud.', example_en: 'The bread is warm.', is_recycled: false }], questions: [{ id: 'q' }], answered: {}, answered_count: 4, total_questions: 10, completed: false };
const storyPath = [
  { id: 'story-01', title: 'Le café', title_en: 'The café', level: 'A1', order_index: 1, state: 'completed', answered: 3 },
  { id: 'story-02', title: 'Le marché', title_en: 'The market', level: 'A1', order_index: 2, state: 'current', answered: 0 },
  { id: 'story-10', title: 'Le train', title_en: 'The train', level: 'A2', order_index: 10, state: 'current', answered: 0 },
];
db = fakeDb(everydayData);
today = (await getToday({ query: db.query, words: wordsService(dailyWords), stories: storiesService(storyPath) }, user, params, now)).body;
assert.equal(today.mode, 'everyday');
assert.deepEqual(today.greeting, { first_name: 'Lina', local_date: '2026-12-08', time_zone: 'America/Toronto', part_of_day: 'morning' });
assert.deepEqual(today.streak, { current: 2, best: 2, studied_today: true });
assert.deepEqual([today.minutes.done, today.minutes.goal, today.minutes.goal_source, today.minutes.sources.words_of_day.answers], [4, 10, 'profile', 4]);
assert.deepEqual(today.continue, {
  state: 'in_progress', topic_id: 'A1-01', subtopic_id: 'A1-01-2', level: 'A1', topic_title: 'French basics', title: 'Greetings',
  position: { index: 2, total: 2 }, remaining_minutes: 5, phrase: { french: 'Bonjour, Lina !', english: 'Hello, Lina!' },
  link: '/app/path?level=A1&topic=A1-01&subtopic=A1-01-2',
});
assert.equal(today.words.words.length, 1);
assert.equal(today.words.questions, undefined, 'questions stay on the words page');
assert.deepEqual([today.words.answered_count, today.words.total_questions, today.words.completed], [4, 10, false]);
assert.deepEqual(today.story, { id: 'story-02', title: 'Le marché', title_en: 'The market', level: 'A1', answered: 0, link: '/app/library?tab=stories&story=story-02' });
assert.equal(today.reviews.due, 4);
assert.equal(today.reviews.next_lesson.review_number, 1);
assert.equal(today.speak.target.sentence, 'Bonjour !');
assert.equal(today.exam, null, 'no exam block in everyday mode');
assert.deepEqual(today.plan.map(s => s.kind), ['lesson', 'words']);
assert.deepEqual(today.more.map(s => s.kind), ['review', 'story', 'speak']);
assert.equal(db.calls.some(sql => /learner_lesson_positions/.test(sql)), false, 'an in-progress lesson skips the fallback lookups');

// Continue falls back to the next unfinished subtopic of the topic last opened.
db = fakeDb({
  ...everydayData,
  inProgress: [],
  position: [{ slug: 'A2-05', title: 'Past tense', level_code: 'A2', position: 5, total: 9, section: 'theory', updated_at: now }],
  topics: [
    { topic_id: 'A1-01', title: 'French basics', level_code: 'A1', metadata_json: { subtopics }, playable: subtopics.map(s => s.subtopic_id) },
    { topic_id: 'A2-05', title: 'Past tense', level_code: 'A2', metadata_json: { subtopics: [{ subtopic_id: 'A2-05-1', title: 'Avoir' }, { subtopic_id: 'A2-05-2', title: 'Être' }] }, playable: ['A2-05-1', 'A2-05-2'] },
  ],
  completed: [{ topic_id: 'A2-05', subtopic_id: 'A2-05-1' }],
  pack: [],
});
today = (await getToday({ query: db.query, words: wordsService(dailyWords), stories: storiesService(storyPath) }, user, params, now)).body;
assert.deepEqual([today.continue.state, today.continue.subtopic_id, today.continue.position.index, today.continue.remaining_minutes, today.continue.phrase], ['next', 'A2-05-2', 2, 6, null]);

// Exam mode: three steps led by the weakest skill, the exam block with days left.
const skillRows = [
  { item_type: 'listening', skill_id: null, first_tries: 10, first_correct: 3, last_at: '2026-12-07T10:00:00Z' },
  { item_type: 'reading', skill_id: null, first_tries: 10, first_correct: 9, last_at: '2026-12-06T10:00:00Z' },
];
const levelRows = [
  { item_type: 'listening', skill_id: null, cefr_level: 'A1', first_tries: 20, first_correct: 20 },
  { item_type: 'listening', skill_id: null, cefr_level: 'A2', first_tries: 20, first_correct: 20 },
  { item_type: 'listening', skill_id: null, cefr_level: 'B1', first_tries: 20, first_correct: 20 },
];
db = fakeDb({ ...everydayData, profile: { learning_goal: 'exam', goal_detail: 'tef_canada', exam_window: '1_3m', exam_date: '2027-01-15', target_score: 9, current_level: 'B1', daily_minutes: 20 }, skills: skillRows, levels: levelRows });
today = (await getToday({ query: db.query, words: wordsService(dailyWords), stories: storiesService(storyPath) }, user, params, now)).body;
assert.equal(today.mode, 'exam');
assert.equal(today.level, 'B1');
assert.equal(today.story, null, 'no story left at B1');
assert.deepEqual(today.weakest_skill, { skill: 'ecouter', label: 'Listening', accuracy: 0.3, attempts: 10 });
assert.deepEqual(today.plan.map(s => s.kind), ['drill', 'lesson', 'review']);
assert.equal(today.plan[0].link, '/app/practice?skill=ecouter');
assert.deepEqual([today.exam.kind, today.exam.date, today.exam.days_left, today.exam.target_score, today.exam.target_scale, today.exam.estimates], ['tef_canada', '2027-01-15', 38, 9, 'nclc', today.exam.estimates]);
assert.equal(today.exam.estimates.basis, 'tcf_canada');
assert.deepEqual(today.exam.estimates.skills.map(s => s.skill), ['ecouter', 'lire', 'ecrire', 'parler']);
const [listening, ...others] = today.exam.estimates.skills;
assert.deepEqual([listening.low, listening.point, listening.high, listening.confidence, listening.attempts], [6, 6, 6, 'fair', 60], '60 clean first tries through B1 is NCLC 6 on the TCF scale');
assert.ok(others.every(s => s.point === null && s.confidence === 'low' && s.attempts === 0), 'no level data: no NCLC, low confidence');
assert.deepEqual(today.exam.estimates.source, NCLC_SOURCE);
assert.ok(db.calls.some(sql => /i\.cefr_level/.test(sql)), 'the exam variant loads first tries by level');
assert.equal(today.exam.coming_up.skill, 'ecrire');

// A failing levels query leaves the exam page without estimates (the focus panel stands in) and names the block.
db = fakeDb({ ...everydayData, profile: { learning_goal: 'exam', goal_detail: 'tcf_canada', exam_window: '1_3m', exam_date: '2027-01-15', target_score: 7, current_level: 'B1', daily_minutes: 20 }, skills: skillRows, fail: /i\.cefr_level/ });
today = (await quietly(() => getToday({ query: db.query, words: wordsService(dailyWords), stories: storiesService(storyPath) }, user, params, now))).body;
assert.equal(today.exam.estimates, null);
assert.deepEqual(today.unavailable, ['levels']);
assert.equal(today.weakest_skill.skill, 'ecouter', 'the rest of the exam block is unaffected');
// Everyday mode never runs the levels query.
db = fakeDb(everydayData);
await getToday({ query: db.query, words: wordsService(dailyWords), stories: storiesService(storyPath) }, user, params, now);
assert.ok(!db.calls.some(sql => /i\.cefr_level/.test(sql)), 'everyday: no levels query');

// Exam mode with no date yet.
db = fakeDb({ ...everydayData, profile: { learning_goal: 'exam', goal_detail: 'tcf_canada', exam_window: 'none', exam_date: null, target_score: null, current_level: 'A2', daily_minutes: null } });
today = (await getToday({ query: db.query, words: wordsService(dailyWords), stories: storiesService(storyPath) }, user, params, now)).body;
assert.equal(today.mode, 'exam');
assert.deepEqual([today.exam.date, today.exam.days_left, today.exam.passed, today.exam.target_score], [null, null, false, null]);
assert.equal(today.weakest_skill, null);
assert.equal(today.plan[0].link, '/app/practice?skill=ecouter', 'no history: the drill starts at the first section');
assert.equal(today.minutes.goal_source, 'default');

// A failing source degrades its block to null and is named; the rest still renders.
db = fakeDb({ ...everydayData, fail: /learner_item_state|learner_activity_days/ });
const failingStories = { list: async () => { throw new Error('catalog unreadable'); } };
today = (await quietly(() => getToday({ query: db.query, words: wordsService(dailyWords), stories: failingStories }, user, params, now))).body;
assert.equal(today.reviews, null);
assert.equal(today.streak, null);
assert.equal(today.story, null);
assert.deepEqual(today.unavailable.sort(), ['reviews', 'story', 'streak']);
assert.equal(today.continue.subtopic_id, 'A1-01-2');
assert.deepEqual(today.plan.map(s => s.kind), ['lesson', 'words']);
// Even the profile failing leaves an everyday page.
db = fakeDb({ ...everydayData, fail: /FROM learner_profiles/ });
today = (await quietly(() => getToday({ query: db.query, words: wordsService(dailyWords), stories: storiesService(storyPath) }, user, params, now))).body;
assert.deepEqual([today.mode, today.level, today.unavailable], ['everyday', 'A1', ['profile']]);

console.log('today: ok (skills, weakest skill, coming up, plans, both modes, new user, undated exam, degraded blocks)');
