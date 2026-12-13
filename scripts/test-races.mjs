import assert from 'node:assert/strict';
import { abandonedRacePlayer, canStartRace, nextRaceSeat, publicRaceQuestion, raceWinner, raceWinningSeats, validRaceConfig } from '../server/race-rules.js';
import { evaluate } from '../server/evaluate.js';
import { originalChoiceId, usesWordBank } from '../server/puzzle-rules.js';

const config = { source: 'lesson_exercises', level: 'A1', question_count: 10, lives: 3, timer_seconds: 300 };
assert.equal(validRaceConfig(config), true);
assert.equal(validRaceConfig({ ...config, lives: null, timer_seconds: null }), true);
assert.equal(validRaceConfig({ ...config, question_count: 0 }), false);
assert.equal(validRaceConfig({ ...config, source: 'arbitrary' }), false);
assert.equal(validRaceConfig({ ...config, timer_seconds: 0 }), false);

const canonical = { id: 'content-1', item_type: 'multiple_choice', cefr_level: 'A1', prompt: 'Choose bonjour',
  response_json: { choices: [{ id: 'a', text: 'Bonjour' }, { id: 'b', text: 'Bonsoir' }], answer: 'a' },
  evaluation_json: { mode: 'choice' } };
const canonicalShown = publicRaceQuestion(canonical, 'room-secret');
assert.equal(canonicalShown.choices.length, 2);
assert.equal(JSON.stringify(canonicalShown).includes('"answer"'), false);
assert.equal(originalChoiceId(canonical, canonicalShown.choices[0].id, 'room-secret'), 'a');
assert.equal(evaluate(canonical, originalChoiceId(canonical, canonicalShown.choices[0].id, 'room-secret')), true);
const wordOrder = { id: 'content-2', item_type: 'word_order', cefr_level: 'A1', prompt: 'Put the words in order',
  response_json: { tokens: ['canadien', 'suis', 'Je'], expected: 'Je suis canadien' },
  evaluation_json: { mode: 'token_order' } };
const orderShown = publicRaceQuestion(wordOrder, 'room-secret');
assert.equal(orderShown.kind, 'word_order');
assert.equal(usesWordBank(['Je', 'suis', 'canadien'], wordOrder.response_json.tokens), true);
assert.equal(evaluate(wordOrder, ['Je', 'suis', 'canadien']), true);
assert.equal(evaluate(wordOrder, ['suis', 'Je', 'canadien']), false);

const finished = '2026-10-16T10:00:00Z';
assert.equal(canStartRace([{ seat: 1 }]), false);
for (let size = 2; size <= 5; size += 1) assert.equal(canStartRace(Array.from({ length: size }, (_, index) => ({ seat: index + 1 }))), true);
assert.equal(nextRaceSeat([{ seat: 1 }]), 2);
assert.equal(nextRaceSeat([{ seat: 1 }, { seat: 2 }, { seat: 4 }]), 3);
assert.equal(nextRaceSeat([1, 2, 3, 4, 5].map((seat) => ({ seat }))), null);
assert.equal(raceWinner([{ seat: 1, correct_count: 8, finished_at: finished },
  { seat: 2, correct_count: 6, finished_at: finished }]), 1);
assert.equal(raceWinner([{ seat: 1, correct_count: 8, finished_at: finished },
  { seat: 2, correct_count: 8, finished_at: finished }]), 'tie');
assert.equal(raceWinner([{ seat: 1, correct_count: 8, finished_at: finished },
  { seat: 2, correct_count: 8, finished_at: '2026-10-16T10:00:01Z' }]), 'tie');
assert.equal(raceWinner([{ seat: 1, correct_count: 8, finished_at: finished, forfeited_at: finished },
  { seat: 2, correct_count: 6, finished_at: '2026-10-16T10:00:01Z' }]), 1);
assert.equal(raceWinner([{ seat: 1, correct_count: 1, finished_at: finished, forfeited_at: finished, lives_left: 1 },
  { seat: 2, correct_count: 0, finished_at: finished, lives_left: 0 }]), 1);
assert.equal(raceWinner([{ seat: 1, correct_count: 0, finished_at: finished, lives_left: 0 },
  { seat: 2, correct_count: 1, finished_at: finished, forfeited_at: finished, lives_left: 1 }]), 2);
assert.equal(raceWinner([{ seat: 1, correct_count: 1, finished_at: finished, forfeited_at: finished },
  { seat: 2, correct_count: 1, finished_at: '2026-10-16T10:00:01Z' }]), 'tie');
assert.equal(raceWinner([{ seat: 1, correct_count: 2, final_score: 2, finished_at: finished, forfeited_at: finished },
  { seat: 2, correct_count: 2, final_score: 2, finished_at: '2026-10-16T10:00:01Z' }]), 'tie');
assert.equal(raceWinner([{ seat: 1, correct_count: 0, final_score: 1, finished_at: finished },
  { seat: 2, correct_count: 2, final_score: 0, finished_at: finished }]), 1);
assert.equal(raceWinner([{ seat: 1, correct_count: 8, finished_at: null },
  { seat: 2, correct_count: 6, finished_at: finished }]), null);
assert.equal(raceWinner([{ seat: 1, correct_count: 4, finished_at: finished },
  { seat: 2, correct_count: 7, finished_at: finished },
  { seat: 3, correct_count: 6, finished_at: finished }]), 2);
assert.deepEqual(raceWinningSeats([{ seat: 1, correct_count: 7, finished_at: finished },
  { seat: 2, correct_count: 7, finished_at: finished },
  { seat: 3, correct_count: 2, finished_at: finished }]), [1, 2]);
assert.equal(raceWinner([{ seat: 1, correct_count: 7, finished_at: finished },
  { seat: 2, correct_count: 7, finished_at: finished },
  { seat: 3, correct_count: 2, finished_at: finished }]), 'tie');
assert.deepEqual(raceWinningSeats([{ seat: 1, correct_count: 7, finished_at: finished },
  { seat: 2, correct_count: 3, finished_at: null },
  { seat: 3, correct_count: 2, finished_at: finished }]), []);
assert.equal(abandonedRacePlayer([{ finished_at: finished, last_seen_at: finished },
  { finished_at: null, last_seen_at: '2026-10-16T10:01:00Z' }], Date.parse('2026-10-16T10:12:00Z'))?.last_seen_at, '2026-10-16T10:01:00Z');
assert.equal(abandonedRacePlayer([{ finished_at: finished, last_seen_at: finished },
  { finished_at: null, last_seen_at: '2026-10-16T10:08:00Z' }], Date.parse('2026-10-16T10:12:00Z')), null);
assert.equal(abandonedRacePlayer([{ finished_at: '2026-10-16T10:09:00Z', last_seen_at: finished },
  { finished_at: null, last_seen_at: finished }], Date.parse('2026-10-16T10:12:00Z')), null);
assert.equal(abandonedRacePlayer([{ finished_at: null, last_seen_at: finished },
  { finished_at: null, last_seen_at: finished }], Date.parse('2026-10-16T10:12:00Z')), null);
assert.equal(abandonedRacePlayer([{ seat: 1, finished_at: finished, last_seen_at: finished },
  { seat: 2, finished_at: null, last_seen_at: finished },
  { seat: 3, finished_at: null, last_seen_at: '2026-10-16T10:11:00Z' }], Date.parse('2026-10-16T10:12:00Z'))?.seat, 2);
console.log('race rules checks passed');

// Real transaction boundary behavior: rollback before retry, no duplicate commit,
// release every client, and never retry validation or unrelated database errors.
const { raceTransaction } = await import('../server/race-transaction.js');
const events = [];
const fakePool = { connect: async () => ({ query: async (sql) => events.push(sql), release: () => events.push('release') }) };
let calls = 0;
assert.equal(await raceTransaction(fakePool, async () => {
  calls += 1;
  if (calls === 1) throw Object.assign(new Error('deadlock detected'), { code: '40P01' });
  return 'joined';
}), 'joined');
assert.deepEqual(events, ['BEGIN', 'ROLLBACK', 'release', 'BEGIN', 'COMMIT', 'release']);
assert.equal(calls, 2);
calls = 0;
await assert.rejects(raceTransaction(fakePool, async () => { calls += 1; throw new Error('room full'); }), /room full/);
assert.equal(calls, 1);
calls = 0;
await assert.rejects(raceTransaction(fakePool, async () => {
  calls += 1; throw Object.assign(new Error('deadlock detected'), { code: '40P01' });
}), /race is busy/);
assert.equal(calls, 3);

// Verify the real selector uses the existing published content pool and
// snapshots its revision and answer without querying a second source.
const { readFile } = await import('node:fs/promises');
const { runInNewContext } = await import('node:vm');
const raceSource = await readFile(new URL('../server/races.js', import.meta.url), 'utf8');
const selectorSource = raceSource.slice(raceSource.indexOf('const ELIGIBLE_CONTENT ='), raceSource.indexOf('export async function createRoom'));
const { answerableSql } = await import('../server/item-integrity.js');
const selectQuestions = runInNewContext(`${selectorSource}; selectQuestions`, { answerableSql, RaceError: class extends Error { constructor(status, message) { super(message); this.status = status; } } });
const poolCalls = [];
const poolClient = { query: async (sql, params) => {
  poolCalls.push({ sql, params });
  return { rows: [{ ...canonical, current_revision: 3 }] };
} };
const selectedPool = await selectQuestions(poolClient, { ...config, question_count: 1 });
assert.equal(poolCalls.length, 1);
assert.match(poolCalls[0].sql, /FROM content_items i JOIN content_revisions/);
assert.match(poolCalls[0].sql, /i.status='published'/);
assert.match(poolCalls[0].sql, /i.item_type='word_order'/);
assert(poolCalls[0].sql.includes(answerableSql()), 'races only pick items a learner can answer (FRA-300)');
assert.deepEqual(Array.from(poolCalls[0].params), ['A1']);
assert.equal(selectedPool[0].kind, 'content_item');
assert.equal(selectedPool[0].revision, 3);
assert.equal(selectedPool[0].row.response_json.answer, 'a');
await assert.rejects(selectQuestions(poolClient, { ...config, question_count: 2 }), /Only 1 race-ready lesson exercises/);
assert.equal(publicRaceQuestion(null, 'room-secret'), null);
console.log('Content-only race selection and insufficient-pool checks passed');
