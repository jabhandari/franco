// FRA-188: oral segments are cached at capture, uploaded in order, and
// recovered once each in capture order.
import assert from 'node:assert/strict';
import { queueRecording, unsentRecordings } from './exam-recordings';
import type { PendingExamRecording } from '../types';

const tick = () => new Promise<void>(resolve => setTimeout(resolve, 0));
const segment = (id: string, recordingId: string, sequence: number, capturedAt: number): PendingExamRecording =>
  ({ id, examId: 'exam', taskId: 'po', audio: 'YWJj', mimeType: 'audio/webm', chunkId: id, recordingId, sequence, capturedAt });

// A stalled upload: every later segment is still cached at once, none is sent.
{
  const cached: string[] = [], sent: string[] = [];
  let tail: Promise<void> = new Promise<void>(() => {});
  for (const id of ['a', 'b', 'c']) {
    const queued = queueRecording(tail, async () => { cached.push(id); }, async () => { sent.push(id); }, () => {});
    tail = queued.tail;
    await queued.cached;
  }
  await tick();
  assert.deepEqual(cached, ['a', 'b', 'c'], 'cached while the first upload stalls');
  assert.deepEqual(sent, [], 'nothing jumps the stalled upload');
}

// Uploads run one at a time in capture order; a failure or a failed cache stops nothing.
{
  const events: string[] = [];
  let errors = 0;
  let tail: Promise<void> = Promise.resolve();
  for (const id of ['a', 'b', 'c']) {
    const queued = queueRecording(tail,
      async () => { if (id === 'c') throw new Error('no IndexedDB'); events.push(`cache ${id}`); },
      async () => { await tick(); if (id === 'b') throw new Error('offline'); events.push(`send ${id}`); },
      () => { errors += 1; });
    tail = queued.tail;
    await queued.cached;
  }
  await tail;
  assert.deepEqual(events, ['cache a', 'cache b', 'send a', 'send c']);
  assert.equal(errors, 1, 'the failed upload is reported once');
}

// Recovery: cache and memory merged once each, ordered by take then sequence.
{
  const late = segment('t2-0', 't2', 0, 5000);
  const first = segment('t1-1', 't1', 1, 1000);
  const second = segment('t1-0', 't1', 0, 1000);
  const ordered = unsentRecordings([late, first], [second, { ...first }]);
  assert.deepEqual(ordered.map(chunk => chunk.id), ['t1-0', 't1-1', 't2-0']);
  assert.deepEqual(unsentRecordings([], []), []);
}

console.log('exam recordings: ok');
