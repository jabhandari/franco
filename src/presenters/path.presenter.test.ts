// FRA-252: My path presenter. Run with tsx (in npm test).
import assert from 'node:assert/strict';
import type { ContentConcept } from '../api/client';
import type { CefrLevel, CurriculumLesson, CurriculumProvenance, LearnProgressRow } from '../types';
import { topicCards } from './learn.presenter';
import {
  type ProgressState, CLB_NOTE, cefrBand, clbLabel, examTagLabels, lessonTitle, levelHeading, pathLevels, topicLessons, topicMark, topicMeta, topicsDoneLine, upNext, upNextLine,
} from './path.presenter';

const provenance: CurriculumProvenance = { kind: 'original', source_url: null, source_author: 'Franco', license_id: 'original', attribution_text: 'Franco' };
type LessonFields = Pick<CurriculumLesson, 'level' | 'outcome' | 'explanation' | 'example_items' | 'recognition' | 'guided_production' | 'reading' | 'realistic_use' | 'feedback' | 'mastery' | 'version' | 'review_due_policy'>;
const lessonFields = (level: CefrLevel): LessonFields => ({
  level, outcome: '', explanation: '', example_items: [], recognition: [], guided_production: [],
  reading: { french: '', english: '', prompt: '', provenance },
  realistic_use: { prompt: '', rubric: [], model: '', model_translation: '' },
  feedback: { rule: '', error: '', remediation: '' },
  mastery: [], version: 1, review_due_policy: { initial_days: 1, subsequent_days: [3, 7] },
});
const lesson = (subtopicId: string, level: CefrLevel, reviewStatus = 'published'): CurriculumLesson => ({
  ...lessonFields(level), subtopic_id: subtopicId, topic_id: '', review_status: reviewStatus,
});
// Published topics carry a lesson pack whose subtopic lessons are
// published; `unpublished` lists lessons still in review ('generated').
const topic = (slug: string, level: CefrLevel, count: number, unpublished: readonly string[] = []): ContentConcept => {
  const subtopics = Array.from({ length: count }, (_, i) => ({ subtopic_id: `${slug}-${i + 1}`, title: `Lesson ${slug} ${i + 1}` }));
  const pack: CurriculumLesson = {
    ...lessonFields(level), topic_id: slug, review_status: 'published',
    subtopic_lessons: Object.fromEntries(subtopics.map(s => [s.subtopic_id, lesson(s.subtopic_id, level, unpublished.includes(s.subtopic_id) ? 'generated' : 'published')])),
  };
  return {
    id: slug, slug, title: `Topic ${slug}`, description: null, concept_type: 'grammar', level_code: level, parent_id: null, status: 'active',
    prerequisites: [], metadata: { stub: false, review_status: 'published', lesson: pack, theory: [], vocabulary: [], examples: [], sources: [], subtopics },
  };
};
// A seeded draft topic (scripts/seed-concepts.mjs): stub, no lesson pack.
const draftTopic = (slug: string, level: CefrLevel, count: number): ContentConcept => {
  const built = topic(slug, level, count);
  return { ...built, metadata: { stub: true, review_status: 'draft', theory: [], vocabulary: [], examples: [], sources: [], subtopics: built.metadata.subtopics ?? [] } };
};
const concepts = [topic('A1-01', 'A1', 2), topic('A1-02', 'A1', 1), topic('B1-01', 'B1', 3), topic('B1-02', 'B1', 2)];
const blank = { step_scores: {}, best_score: null, attempts: 0, completed_at: null, review_step: 0, next_review_at: null };
const row = (topic_id: string, n: number, status: LearnProgressRow['status'], updated_at = '2026-12-01T10:00:00Z'): LearnProgressRow => ({ topic_id, subtopic_id: `${topic_id}-${n}`, status, updated_at, ...blank });
const rows = [row('A1-01', 1, 'completed'), row('A1-01', 2, 'completed'), row('A1-02', 1, 'completed'), row('B1-01', 1, 'completed'), row('B1-01', 2, 'in_progress')];

// CEFR → CLB (approximate) and bands.
assert.deepEqual(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map(clbLabel), ['CLB 1–2', 'CLB 3–4', 'CLB 5–6', 'CLB 7', 'CLB 8–9', 'CLB 10–12']);
assert.equal(clbLabel('Z9'), '');
assert.match(CLB_NOTE, /approximate/);
assert.deepEqual(['A2', 'B1', 'C1'].map(cefrBand), ['Basic user', 'Independent user', 'Proficient user']);
assert.equal(levelHeading('B1'), 'B1 · Independent user');

// Level state: the learner's level is current, fully done levels are done.
const levels = pathLevels(concepts, rows, 'B1', 'ready');
assert.deepEqual(levels.map(l => l.state), ['done', 'ahead', 'current', 'ahead', 'ahead', 'ahead']);
assert.deepEqual(levels.map(l => l.stateLabel), ['Done', '', 'You are here', '', '', '']);
assert.deepEqual(levels.map(l => l.percent), [100, 0, 20, 0, 0, 0]);
assert.equal(levels[2].href, '/app/path?level=B1');
assert.equal(levels[2].clb, 'CLB 5–6');
// No known level: the first unfinished level is current.
assert.equal(pathLevels(concepts, rows, null, 'ready').find(l => l.state === 'current')?.level, 'A2');
assert.equal(pathLevels(concepts, rows, 'X9', 'ready').find(l => l.state === 'current')?.level, 'A2');
// Pending or failed progress: no percent, nothing done (never "0 done").
const notReady: ProgressState[] = ['pending', 'unavailable'];
for (const state of notReady) {
  const shown = pathLevels(concepts, rows, null, state);
  assert.ok(shown.every(l => l.percent === null), state);
  assert.ok(!shown.some(l => l.state === 'done'), state);
  assert.equal(shown.find(l => l.state === 'current')?.level, 'A1');
}
// The learner's level stays current even when it is all done.
assert.equal(pathLevels(concepts, rows, 'A1', 'ready')[0].state, 'current');

// Level header line.
const a1 = topicCards(concepts, rows, 'A1');
const b1 = topicCards(concepts, rows, 'B1');
assert.equal(topicsDoneLine(a1, 'ready'), '2 of 2 topics done');
assert.equal(topicsDoneLine(b1, 'ready'), '0 of 2 topics done');
assert.equal(topicsDoneLine(b1, 'pending'), 'Progress loading…');
assert.equal(topicsDoneLine(b1, 'unavailable'), 'Progress unavailable');

// Up next: the lesson in progress first.
const next = upNext(b1, rows, 'B1', 'ready');
assert.deepEqual(next && { slug: next.slug, subtopicId: next.subtopicId, position: next.position, count: next.count, started: next.started, minutes: next.minutes }, { slug: 'B1-01', subtopicId: 'B1-01-2', position: 2, count: 3, started: true, minutes: 6 });
assert.equal(next?.href, '/app/path?level=B1&topic=B1-01&subtopic=B1-01-2');
assert.equal(next && upNextLine(next), 'Topic B1-01 · lesson 2 of 3 · 6 min');
// Saved step scores shorten the time left.
const scored = rows.map(r => r.subtopic_id === 'B1-01-2' ? { ...r, step_scores: { learn: { correct: 1, total: 1 }, quick_check: { correct: 3, total: 5 } } } : r);
assert.equal(upNext(b1, scored, 'B1', 'ready')?.minutes, 4);
// The most recently saved lesson in progress wins.
const two = [...rows, row('B1-02', 1, 'in_progress', '2026-12-02T10:00:00Z')];
assert.equal(upNext(topicCards(concepts, two, 'B1'), two, 'B1', 'ready')?.subtopicId, 'B1-02-1');
// A lesson in progress in another level is ignored.
assert.equal(upNext(a1, rows, 'A1', 'ready'), null);
// Then the first lesson not completed, in topic order.
const noneStarted = rows.filter(r => r.status === 'completed');
const first = upNext(topicCards(concepts, noneStarted, 'B1'), noneStarted, 'B1', 'ready');
assert.deepEqual(first && [first.subtopicId, first.started, first.minutes], ['B1-01-2', false, 6]);
assert.equal(upNext(topicCards(concepts, [], 'B1'), [], 'B1', 'ready')?.subtopicId, 'B1-01-1');
// Not before progress is ready.
assert.equal(upNext(b1, rows, 'B1', 'pending'), null);
assert.equal(upNext(b1, rows, 'B1', 'unavailable'), null);
// Draft topics are never Up next: the first playable lesson wins, even
// when the draft topic comes first, and a lesson in progress on a draft
// topic is skipped too.
const draftFirst = [draftTopic('B1-00', 'B1', 2), ...concepts.filter(c => c.level_code === 'B1')];
assert.equal(upNext(topicCards(draftFirst, [], 'B1'), [], 'B1', 'ready')?.subtopicId, 'B1-01-1');
const draftStarted = [row('B1-00', 1, 'in_progress')];
assert.equal(upNext(topicCards(draftFirst, draftStarted, 'B1'), draftStarted, 'B1', 'ready')?.subtopicId, 'B1-01-1');
// Nothing playable in the level: no Up next at all.
assert.equal(upNext(topicCards([draftTopic('B1-00', 'B1', 2)], [], 'B1'), [], 'B1', 'ready'), null);
// A published topic with one lesson still in review: that lesson is skipped.
assert.equal(upNext(topicCards([topic('B1-09', 'B1', 2, ['B1-09-1'])], [], 'B1'), [], 'B1', 'ready')?.subtopicId, 'B1-09-2');
// topicCards carries the eligibility the player gates on.
assert.deepEqual(topicCards(draftFirst, [], 'B1')[0].subtopics.map(s => s.playable), [false, false]);
assert.ok(topicCards(draftFirst, [], 'B1')[1].subtopics.every(s => s.playable));

// Topic rows: meta, mark and lessons.
assert.equal(topicMeta(a1[0], 'ready'), '2 lessons · done');
assert.equal(topicMeta(a1[1], 'ready'), '1 lesson · done');
assert.equal(topicMeta(b1[0], 'ready'), '1 of 3 done');
assert.equal(topicMeta(b1[1], 'ready'), '2 lessons');
assert.equal(topicMeta(topicCards(concepts, [row('B1-02', 1, 'in_progress')], 'B1')[1], 'ready'), '2 lessons · started');
assert.equal(topicMeta(a1[0], 'pending'), '2 lessons');
assert.equal(topicMark(a1[0], null, 'ready'), 'done');
assert.equal(topicMark(a1[0], null, 'pending'), 'todo');
assert.equal(topicMark(b1[0], next, 'ready'), 'current');
assert.equal(topicMark(b1[1], next, 'ready'), 'todo');
assert.deepEqual(topicLessons(b1[0], 'B1', next, 'ready').map(l => [l.stateLabel, l.tone]), [['Done', 'done'], ['Up next', 'next'], ['', 'none']]);
assert.equal(topicLessons(b1[0], 'B1', next, 'ready')[2].href, '/app/path?level=B1&topic=B1-01&subtopic=B1-01-3');
const elsewhere = upNext(b1, two, 'B1', 'ready');
assert.deepEqual(topicLessons(b1[0], 'B1', elsewhere, 'ready').map(l => l.stateLabel), ['Done', 'In progress', '']);
assert.deepEqual(topicLessons(b1[0], 'B1', next, 'pending').map(l => l.stateLabel), ['', '', '']);

// Lesson titles start with a capital.
assert.equal(lessonTitle('wishes'), 'Wishes');
assert.equal(lessonTitle('être et avoir'), 'Être et avoir');
assert.equal(lessonTitle('Il faut que'), 'Il faut que');
assert.equal(lessonTitle(''), '');
const lower = topicCards([{ ...topic('B1-03', 'B1', 1), metadata: { ...topic('B1-03', 'B1', 1).metadata, subtopics: [{ subtopic_id: 'B1-03-1', title: 'wishes' }] } }], [], 'B1');
assert.equal(topicLessons(lower[0], 'B1', null, 'ready')[0].title, 'Wishes');
assert.equal(upNext(lower, [], 'B1', 'ready')?.title, 'Wishes');

// FRA-248 exam tags: the learner's exam only, one badge per skill, unknown tags skipped.
const tags = ['tcf_listening', 'tcf_writing_t1', 'tcf_writing_t3', 'tef_writing_b', 'tef_speaking_b', 'delf_writing', 'delf_speaking'];
assert.deepEqual(examTagLabels(tags, 'tcf_canada'), ['TCF listening', 'TCF writing']);
assert.deepEqual(examTagLabels(tags, 'tef_canada'), ['TEF writing', 'TEF speaking']);
assert.deepEqual(examTagLabels(tags, 'delf_dalf'), ['DELF writing', 'DELF speaking']);
assert.deepEqual(examTagLabels(tags, 'travel'), [], 'everyday learners see no exam badges');
assert.deepEqual(examTagLabels(tags, null), []);
assert.deepEqual(examTagLabels(['tef_listening'], 'tcf_canada'), [], 'another exam only');
assert.deepEqual(examTagLabels(['ielts_writing', 'tcf', 'tcf_cooking', ''], 'tcf_canada'), []);
assert.deepEqual(examTagLabels(undefined, 'tcf_canada'), []);
assert.deepEqual(topicCards(concepts, [], 'B1')[0].examTags, []);

console.log('path.presenter: ok (CLB labels, level state, pending progress, up next, playable up next, topic rows, exam tags)');
