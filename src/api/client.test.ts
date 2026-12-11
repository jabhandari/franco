// Reads that reflect lesson progress wait for queued lesson saves (Codex
// finding on #218): finish a lesson, open Today before the save settles, and
// Today must not recommend the lesson again. Run with tsx (in npm test).
import assert from 'node:assert/strict';
import type { LearnProgressInput } from '../types';
import { apiGet, saveLearnProgress, saveProfile } from './client';

const requests: string[] = [];
let failNext = false;
let release = () => {};
let held = Promise.resolve();
const hold = () => { held = new Promise<void>(resolve => { release = resolve; }); };
const reply = (status: number) => new Response(JSON.stringify(status === 200 ? { saved: true } : { error: 'Down' }), { status, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = `${init?.method ?? 'GET'} ${String(input)}`;
  requests.push(request);
  if (init?.method !== 'POST') return reply(200);
  await held;
  if (failNext) { failNext = false; return reply(503); }
  return reply(200);
};
const settle = () => new Promise(resolve => setTimeout(resolve, 20));
const lesson: LearnProgressInput = { topic_id: 'A1-01', subtopic_id: 'A1-01-1', status: 'completed' };

// A save in flight holds back Today and My path reads, not unrelated ones.
hold();
const save = saveLearnProgress(lesson, 'token');
const today = apiGet('/api/me/today?tz=UTC', 'token');
const path = apiGet('/api/me/learn/progress?level=all', 'token');
const summary = apiGet('/api/me/progress/summary?range=7d&tz=UTC', 'token');
const words = apiGet('/api/me/words/today', 'token');
await words;
await settle();
assert.ok(requests.includes('POST /api/me/learn/progress'));
assert.ok(requests.includes('GET /api/me/words/today'), 'unrelated reads go straight out');
assert.equal(requests.some(r => r.startsWith('GET /api/me/today') || r.startsWith('GET /api/me/learn/') || r.startsWith('GET /api/me/progress/summary')), false, 'Today, My path and Progress wait for the save');
release();
await Promise.all([save, today, path, summary]);
const post = requests.indexOf('POST /api/me/learn/progress');
assert.ok(requests.indexOf('GET /api/me/today?tz=UTC') > post);
assert.ok(requests.indexOf('GET /api/me/learn/progress?level=all') > post);
assert.ok(requests.indexOf('GET /api/me/progress/summary?range=7d&tz=UTC') > post);

// A failed save still releases the reads.
requests.length = 0;
hold();
failNext = true;
const failed = saveLearnProgress(lesson, 'token');
const after = apiGet('/api/me/today?tz=UTC', 'token');
release();
await assert.rejects(failed);
await after;
assert.deepEqual(requests, ['POST /api/me/learn/progress', 'GET /api/me/today?tz=UTC']);

// Profile saves run one at a time, so a slow earlier save's full-row
// snapshot can never land after a newer save and overwrite it (Codex
// finding on #218: goal saved, then the accent changed, goal response
// arriving last would have reverted the accent in shared state).
requests.length = 0;
hold();
const firstProfile = saveProfile({ daily_minutes: 30 }, 'token');
const secondProfile = saveProfile({ dialect_variant: 'france' }, 'token');
await settle();
assert.deepEqual(requests, ['POST /api/me/profile'], 'second profile save waits for the first');
release();
await firstProfile;
await settle();
assert.equal(requests.filter(request => request === 'POST /api/me/profile').length, 2, 'second profile save goes out after the first settles');
await secondProfile;

// A failed profile save still releases the next one.
requests.length = 0;
hold();
failNext = true;
const failedProfile = saveProfile({ daily_minutes: 30 }, 'token');
const nextProfile = saveProfile({ dialect_variant: 'france' }, 'token');
release();
await assert.rejects(failedProfile);
await nextProfile;
assert.deepEqual(requests, ['POST /api/me/profile', 'POST /api/me/profile']);

// A Today read waits for a queued profile save, so changing the goal or
// daily time in Profile and opening Today before the save settles can't
// build the plan from the previous profile (Codex finding on #218: the
// read waited for learnWrites but not profileWrites, and Today's request
// key doesn't change when the save lands, so the stale plan stayed).
requests.length = 0;
hold();
const pendingProfile = saveProfile({ daily_minutes: 10 }, 'token');
const todayAfterProfile = apiGet('/api/me/today?tz=UTC', 'token');
await settle();
assert.deepEqual(requests, ['POST /api/me/profile'], 'Today waits for the profile save');
release();
await pendingProfile;
await todayAfterProfile;
assert.deepEqual(requests, ['POST /api/me/profile', 'GET /api/me/today?tz=UTC']);

// Progress and Mistakes wait too: both count reviews with the learner's
// accent, so switching Both → France and opening them before the save
// settles would count Québec-only items Today no longer serves (Codex
// finding on #218).
requests.length = 0;
hold();
const accentSave = saveProfile({ dialect_variant: 'france' }, 'token');
const progressAfterProfile = apiGet('/api/me/progress/summary?range=7d&tz=UTC', 'token');
const mistakesAfterProfile = apiGet('/api/me/mistakes?limit=0', 'token');
await settle();
assert.deepEqual(requests, ['POST /api/me/profile'], 'Progress and Mistakes wait for the profile save');
release();
await accentSave;
await Promise.all([progressAfterProfile, mistakesAfterProfile]);
assert.deepEqual(requests.slice(1).sort(), ['GET /api/me/mistakes?limit=0', 'GET /api/me/progress/summary?range=7d&tz=UTC']);

// Exam prep waits too: with no ?exam= the overview picks the profile's exam
// goal, so switching TCF Canada → DELF/DALF and opening Exam prep before the
// save settles would show the previous exam, and its request key doesn't
// change when the save lands (Codex finding on #218).
requests.length = 0;
hold();
const examSave = saveProfile({ learning_goal: 'exam', goal_detail: 'delf_dalf' }, 'token');
const overviewAfterProfile = apiGet('/api/me/exam/overview', 'token');
await settle();
assert.deepEqual(requests, ['POST /api/me/profile'], 'Exam prep waits for the profile save');
release();
await examSave;
await overviewAfterProfile;
assert.deepEqual(requests, ['POST /api/me/profile', 'GET /api/me/exam/overview']);

console.log('api client: ok (Today, My path and Progress reads wait for queued lesson saves; profile saves run one at a time; Today, Progress, Mistakes and Exam prep wait for queued profile saves)');
