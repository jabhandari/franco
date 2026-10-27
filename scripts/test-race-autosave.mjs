import assert from 'node:assert/strict';
import { canStartWithSavedRules, createRaceConfigSaver } from '../src/race/configSaver.ts';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

const first = deferred();
const last = deferred();
const calls = [];
const states = [];
const saver = createRaceConfigSaver(async (draft) => {
  calls.push(draft);
  await (calls.length === 1 ? first.promise : last.promise);
}, (state) => states.push(state));
const firstRun = saver.enqueue({ level: 'A1', lives: 3 });
saver.enqueue({ level: 'B1', lives: 3 });
saver.enqueue({ level: 'B1', lives: 5 });
assert.deepEqual(calls, [{ level: 'A1', lives: 3 }], 'only one PATCH is in flight');
assert.equal(canStartWithSavedRules(5, false, saver.state()), false, 'Start waits for the latest selection');
first.resolve();
await new Promise((resolve) => setImmediate(resolve));
assert.deepEqual(calls, [{ level: 'A1', lives: 3 }, { level: 'B1', lives: 5 }],
  'the latest full ruleset follows the first PATCH; no stale request overwrites it');
assert.equal(canStartWithSavedRules(5, true, saver.state()), false, 'Start waits for the in-flight PATCH');
last.resolve();
await firstRun;
assert.deepEqual(saver.state(), { saving: false, pending: false, error: null });
assert.equal(canStartWithSavedRules(5, true, saver.state()), true);
assert.equal(canStartWithSavedRules(1, true, saver.state()), false);
assert.equal(canStartWithSavedRules(6, true, saver.state()), false);

const failed = deferred();
const retryCalls = [];
let shouldFail = true;
const retrySaver = createRaceConfigSaver(async (draft) => {
  retryCalls.push(draft);
  if (shouldFail) { shouldFail = false; await failed.promise; }
}, () => {});
const failedRun = retrySaver.enqueue({ level: 'A2' });
failed.reject(new Error('Save unavailable'));
await failedRun;
assert.deepEqual(retrySaver.state(), { saving: false, pending: true, error: 'Save unavailable' });
assert.equal(canStartWithSavedRules(2, false, retrySaver.state()), false, 'Start stays blocked after failure');
await retrySaver.retry();
assert.deepEqual(retryCalls, [{ level: 'A2' }, { level: 'A2' }]);
assert.deepEqual(retrySaver.state(), { saving: false, pending: false, error: null });

const failedWithNewer = deferred();
const newerCalls = [];
let newerAttempt = 0;
const latestSaver = createRaceConfigSaver(async (draft) => {
  newerCalls.push(draft);
  newerAttempt += 1;
  if (newerAttempt === 1) await failedWithNewer.promise;
}, () => {});
const newerRun = latestSaver.enqueue({ level: 'A1', lives: 3 });
latestSaver.enqueue({ level: 'C1', lives: 5 });
failedWithNewer.reject(new Error('First save failed'));
await newerRun;
assert.deepEqual(latestSaver.state(), { saving: false, pending: true, error: 'First save failed' });
await latestSaver.retry();
assert.deepEqual(newerCalls, [{ level: 'A1', lives: 3 }, { level: 'C1', lives: 5 }],
  'retry sends the newest draft after an older in-flight save fails');
assert.ok(states.some((state) => state.saving && state.pending));
console.log('Race autosave serialization, retry and Start gating passed.');
