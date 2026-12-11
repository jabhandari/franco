// FRA-254: Today copy. Run with tsx (in npm test).
import assert from 'node:assert/strict';
import type { TodayContinue, TodayExam, TodayMinutes, TodayResponse, TodayStep, TodayWeakestSkill } from '../types';
import {
  cardMeta, dateLabel, examName, examNote, focusLine, greetingTitle, lastPractisedNote, lessonProgress, lessonProgressLabel,
  minutesLabel, moreTimeLinks, paceLine, planMeta, planMinutes, sectionCode, stepDescription, stepKicker, stepMinutes,
  streakLabel, streakNote, targetLabel, todayPath, topicLink,
} from './today.presenter';

const steps: TodayStep[] = [
  { kind: 'drill', title: 'Listening drill', minutes: 10, link: '/app/practice?skill=ecouter' },
  { kind: 'lesson', title: 'Greetings', minutes: 4, link: '/app/path?level=A1&topic=A1-01&subtopic=A1-01-2' },
  { kind: 'review', title: '4 reviews due', minutes: 5, link: '/app/session' },
];
const lesson: TodayContinue = {
  state: 'in_progress', topic_id: 'A1-01', subtopic_id: 'A1-01-2', level: 'A1', topic_title: 'Saying hello', title: 'Greetings',
  position: { index: 2, total: 3 }, remaining_minutes: 4, phrase: null, link: '/app/path?level=A1&topic=A1-01&subtopic=A1-01-2',
};

// Paths and dates.
assert.equal(todayPath('America/Toronto'), '/api/me/today?tz=America%2FToronto');
assert.equal(todayPath(''), '/api/me/today?tz=UTC');
assert.equal(dateLabel('2026-12-08'), 'Tuesday 8 December');
assert.equal(dateLabel('2027-01-15', true), '15 January 2027');
assert.equal(dateLabel('not a date'), 'not a date');

// Greeting.
assert.equal(greetingTitle({ first_name: 'Lina', local_date: '2026-12-08', time_zone: 'UTC', part_of_day: 'morning' }), 'Bonjour, Lina');
assert.equal(greetingTitle({ first_name: 'Lina', local_date: '2026-12-08', time_zone: 'UTC', part_of_day: 'evening' }), 'Bonsoir, Lina');
assert.equal(greetingTitle({ first_name: null, local_date: '2026-12-08', time_zone: 'UTC', part_of_day: 'afternoon' }), 'Bonjour');

// Plan.
assert.equal(planMinutes(steps), 19);
assert.equal(planMeta(steps), '3 steps · about 19 min');
assert.equal(planMeta(steps.slice(0, 1)), '1 step · about 10 min');

// Pace line, exam mode.
const exam: TodayExam = { kind: 'tcf_canada', date: '2027-01-15', days_left: 38, passed: false, window: '1_3m', target_score: 7, target_scale: 'nclc', estimates: null, coming_up: null };
const minutes = (done: number, goal = 10): TodayMinutes => ({ done, goal, goal_source: 'profile', sources: { practice: { counted: true, attempts: 1, minutes: done }, words_of_day: { counted: false, answers: 0 } } });
const base: Pick<TodayResponse, 'mode' | 'plan' | 'minutes' | 'exam' | 'continue'> = { mode: 'exam', plan: steps, minutes: minutes(0), exam, continue: lesson };
assert.equal(paceLine(base), '19 minutes today keeps you on pace for your target.');
assert.equal(paceLine({ ...base, exam: { ...exam, date: null, days_left: null } }), '19 minutes today builds toward your exam.');
assert.equal(paceLine({ ...base, minutes: minutes(20) }), "You've put in 20 minutes today. Anything more is a bonus.");
assert.equal(paceLine({ ...base, plan: [] }), 'Nothing planned yet. Start with a drill below.');
// Everyday mode.
const everyday: typeof base = { ...base, mode: 'everyday', exam: null };
assert.equal(paceLine(everyday), 'Your 10 minutes are ready. Pick up where you left off.');
assert.equal(paceLine({ ...everyday, continue: { ...lesson, state: 'next' } }), 'Your 10 minutes are ready. Start with your next lesson.');
assert.equal(paceLine({ ...everyday, continue: null, minutes: null }), 'Your 10 minutes are ready.');
assert.equal(paceLine({ ...everyday, minutes: minutes(12, 10) }), 'Goal met: 12 of 10 minutes today.');

// Step labels.
const weakest: TodayWeakestSkill = { skill: 'ecouter', label: 'Listening', accuracy: 0.3, attempts: 10 };
assert.equal(stepKicker(steps[0], weakest), 'Weakest skill');
assert.equal(stepKicker(steps[0], null), 'Exam practice');
assert.equal(stepKicker(steps[1], weakest), 'From your path');
assert.equal(stepDescription(steps[1], { continue: lesson, speak: null }), 'Saying hello · lesson 2 of 3');
assert.equal(stepDescription(steps[1], { continue: null, speak: null }), null);
assert.equal(stepDescription({ kind: 'speak', title: 'Say it out loud', minutes: 3, link: '/app/conversation' }, { continue: null, speak: { prompt: 'Describe your street.', personalized: false, target: null, link: '/app/conversation' } }), 'Describe your street.');
assert.equal(stepMinutes({ plan: steps, more: [{ kind: 'story', title: 'Le café', minutes: 5, link: '/x' }] }, 'story'), 5);
assert.equal(stepMinutes({ plan: steps, more: [] }, 'words'), null);
assert.equal(cardMeta('C2', 5), 'C2 · 5 min');
assert.equal(cardMeta('C2', null), 'C2');

// Exam block.
assert.equal(examName('tef_canada'), 'TEF Canada');
assert.equal(examName(null), 'Your exam');
assert.equal(targetLabel(exam), 'Target NCLC 7');
assert.equal(targetLabel({ target_score: 4, target_scale: 'cefr' }), 'Target B2');
assert.equal(targetLabel({ target_score: null, target_scale: 'nclc' }), null);
assert.equal(examNote(exam), 'Exam on 15 January 2027');
assert.equal(examNote({ date: '2026-11-01', passed: true }), 'Exam was on 1 November 2026');
assert.equal(examNote({ date: null, passed: false }), 'No exam date set yet');
assert.equal(sectionCode('ecrire'), 'EE');
assert.equal(lastPractisedNote(null, '2026-12-08'), 'Not practised yet');
assert.equal(lastPractisedNote('2026-12-08T09:00:00Z', '2026-12-08'), 'Last practised today');
assert.equal(lastPractisedNote('2026-12-07T23:00:00Z', '2026-12-08'), 'Last practised yesterday');
assert.equal(lastPractisedNote('2026-11-26T10:00:00Z', '2026-12-08'), 'Last practised 12 days ago');

// Streak and minutes.
assert.equal(streakLabel({ current: 6, best: 11, studied_today: false }), '6-day streak');
assert.equal(streakLabel({ current: 0, best: 3, studied_today: false }), 'No streak yet');
assert.equal(streakNote({ current: 0, best: 0, studied_today: false }), 'Answer one question today to start one.');
assert.equal(streakNote({ current: 6, best: 11, studied_today: false }), 'Best: 11 days. One answer today keeps it going.');
assert.equal(streakNote({ current: 1, best: 1, studied_today: true }), 'Done for today. Best: 1 day.');
assert.equal(minutesLabel(minutes(4)), '4 of 10 min today');

// Continue card.
assert.equal(lessonProgress(lesson), 50);
assert.equal(lessonProgress({ ...lesson, state: 'next', position: { index: 1, total: 4 } }), 0);
assert.equal(lessonProgress({ ...lesson, position: { index: 1, total: 0 } }), 0);
assert.equal(lessonProgressLabel(lesson), 'Lesson 2 of 3 · 4 min left');
assert.equal(lessonProgressLabel({ ...lesson, state: 'next', remaining_minutes: 6 }), 'Lesson 2 of 3 · about 6 min');
assert.equal(topicLink(lesson), '/app/path?level=A1&topic=A1-01');

// Focus and more time.
assert.equal(focusLine(weakest), "30% right on the first try in Listening over the last 30 days. Today's plan starts there.");
assert.match(focusLine(null), /where to focus/);
assert.deepEqual(moreTimeLinks(null).map(link => link.href), ['/app/play', '/app/race', '/app/conversation']);
assert.deepEqual(moreTimeLinks({ due: 1, items: 0, lessons: 1, next_lesson: null, link: '/app/path?level=A1' }).at(-1), { label: 'Do 1 review', href: '/app/path?level=A1' });

console.log('today.presenter: ok (dates, greeting, pace, plan steps, exam block, streak, continue, more time)');
