import assert from 'node:assert/strict';
import { validExamVariant, loadExamVariant, examRegionWhere } from '../server/exam-variant.js';
import { learnerVariant, dialectPredicate } from '../server/dialects.js';
import { answerableSql } from '../server/item-integrity.js';

for (const value of ['france', 'quebec', 'mixed']) assert.equal(validExamVariant(value), true);
for (const value of ['', null, 'Québec', 'canada', 'FRANCE']) assert.equal(validExamVariant(value), false);
const france = Object.freeze({ items: Object.freeze(['f1', 'f2', 'f3', 'f4', 'f5', 'f6']), mediaByItem: { f1: ['France audio'] } });
const quebec = Object.freeze({ items: Object.freeze(['q1', 'q2', 'q3', 'q4']), mediaByItem: { q1: ['Québec audio'] } });
const calls = [];
const load = async (region, limit) => { calls.push([region, limit]); return region === 'france' ? france : quebec; };
assert.equal(await loadExamVariant('quebec', load), quebec);
assert.deepEqual(calls, [['quebec', 6]]); // France content is never loaded or edited.
assert.equal(await loadExamVariant('france', load), france);
const mixed = await loadExamVariant('mixed', load);
assert.deepEqual(mixed.items, ['f1', 'q1', 'f2', 'q2', 'f3', 'q3']);
assert.deepEqual(mixed.mediaByItem, { f1: ['France audio'], q1: ['Québec audio'] });
const sparse = await loadExamVariant('mixed', async (region) => region === 'france' ? france : { items: [], mediaByItem: {} });
assert.deepEqual(sparse.items, france.items);
const empty = await loadExamVariant('mixed', async () => ({ items: [], mediaByItem: {} }));
assert.deepEqual(empty.items, []); // No fallback to unclassified passages.
await assert.rejects(loadExamVariant('invalid', load), RangeError);
assert.match(examRegionWhere(), /context_region/);
assert.match(examRegionWhere(), /listening_accent/);
assert.match(examRegionWhere(), /audio.kind = 'audio'/);
assert.match(examRegionWhere(), /i.item_type = 'listen_repeat'/); // Existing renderer can play the selected audio.
console.log('Exam variant selection checks passed');

// Exercise the actual planner with database/media boundaries stubbed: no live DB
// or provider calls. This catches wiring/parameter-order and legacy regressions.
const { readFile } = await import('node:fs/promises');
const { runInNewContext } = await import('node:vm');
const server = await readFile(new URL('../server/index.js', import.meta.url), 'utf8');
const plannerSource = server.slice(server.indexOf('async function buildSessionPlan('), server.indexOf('\nasync function ingestBatch('));
const regionalCalls = [];
const databaseCalls = [];
const planner = runInNewContext(`${plannerSource}; buildSessionPlan`, {
  USABLE_STATUSES: "('published')", STATUS_ORDER: 'i.status', loadExamVariant, examRegionWhere,
  learnerVariant, dialectPredicate, answerableSql,
  query: async (sql, params) => {
    databaseCalls.push({ sql, params });
    if (sql.includes('COUNT(*)')) return [{ count: 0 }];
    return [];
  },
  sessionContentItems: async (where, params, order, limit) => {
    if (!where.includes('context_region')) return { items: [{ id: 'adaptive' }], mediaByItem: {} };
    regionalCalls.push({ where, params, order, limit });
    return { items: [{ id: params[1] }], mediaByItem: {} };
  },
  shapeContentItem: (row, queueKind) => ({ id: row.id, item_kind: 'content_item', queue_kind: queueKind }),
});
const oldPlan = await planner('learner', 'B1');
// FRA-321: legacy exercise_items drills are never served.
assert.equal(databaseCalls.some((call) => call.sql.includes('exercise_items')), false);
assert.equal(oldPlan.queue.some((entry) => entry.queue_kind === 'drill' || entry.item_kind === 'exercise'), false);
assert.equal(oldPlan.queue.some((entry) => entry.queue_kind === 'exam'), false);
assert.equal(oldPlan.examVariant, undefined);
assert.equal(regionalCalls.length, 0);
databaseCalls.length = 0;
const regionalPlan = await planner('learner', 'B1', 'quebec');
assert.equal(regionalPlan.examVariant, 'quebec');
assert.equal(regionalPlan.examVariantScope, 'exam-practice');
assert.equal(regionalPlan.examPracticeCount, 1);
assert.match(regionalPlan.scoreDisclaimer, /not an official/);
assert.equal(regionalPlan.queue[0].id, 'adaptive');
assert.equal(regionalPlan.queue[1].id, 'quebec');
assert.equal(regionalCalls.length, 1);
const selection = regionalCalls[0];
assert.deepEqual(Array.from(selection.params).slice(0, 4), ['B1', 'quebec', 'quebec', 'learner']);
assert.deepEqual(Array.from(selection.params[4]), ['adaptive']);
assert.match(selection.where, /published/);
assert.match(selection.where, /NOT EXISTS.*learning_attempts/s);
assert.match(selection.where, /NOT \(i.id = ANY/);
assert.equal(selection.limit, 6);
console.log('Session planner variant integration checks passed');
