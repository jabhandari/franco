import assert from 'node:assert/strict';
import { ACTION_LABELS, aiReports, auditNote, diffValue, findingLines, type AiReview } from './review-studio.presenter';

const finding = { question_id: 'q', issue: 'Contexte ambigu', reason: 'Précisez le moment.' };
assert.deepEqual(findingLines([finding, { ...finding, issue: 'Accent', reason: 'é' }]), ['Contexte ambigu: Précisez le moment.', 'Accent: é']);
assert.deepEqual(findingLines([]), []);

// Reports: both reviewers always appear, in order; a missing one is waiting.
const reject: AiReview = { stage: 2, verdict: 'reject', model: 'two', findings: [finding] };
assert.deepEqual(aiReports([reject]), [
  { id: '1', title: 'AI reviewer 1 · Waiting', lines: [], empty: 'No review yet.' },
  { id: '2', title: 'AI reviewer 2 · reject', lines: ['Contexte ambigu: Précisez le moment.'], empty: 'No issues reported.' },
]);
assert.equal(aiReports([{ stage: 1, verdict: 'approve', model: 'one', findings: [] }, reject])[0].empty, 'No issues reported.');

// History: force publish keeps its override reason and the AI it overrode.
const created = '2026-12-01T10:00:00Z';
const forced = auditNote({ version: '1:0:9be24892092730b309fec', reviewer: 'Juhi', note: 'Checked.', action: 'force_publish', override_note: 'Native speaker check', overridden_reviews: [reject], created_at: created }, 3);
assert.deepEqual(forced, {
  id: '3', title: 'Force published · Juhi', meta: `${new Date(created).toLocaleString()} · version 1:0:9be24892092730`,
  lines: ['Checked.', 'Override reason: Native speaker check', 'Overridden AI 2: reject', 'Contexte ambigu: Précisez le moment.'],
});
// A return labels the verdicts "at return"; empty notes drop; unknown actions show as sent.
const returned = auditNote({ version: 'v', reviewer: 'Sam', note: '', action: 'return', overridden_reviews: [reject], created_at: created }, 0);
assert.deepEqual(returned.lines, ['AI at return 2: reject', 'Contexte ambigu: Précisez le moment.']);
assert.equal(returned.title, `${ACTION_LABELS.return} · Sam`);
assert.equal(auditNote({ version: 'v', reviewer: 'Sam', note: 'n', action: 'archived', overridden_reviews: [], created_at: created }, 0).title, 'archived · Sam');

assert.equal(diffValue('Vous arrivez.'), 'Vous arrivez.');
assert.equal(diffValue({ choices: ['a'] }), '{\n  "choices": [\n    "a"\n  ]\n}');
assert.equal(diffValue(null), 'null');
console.log('review studio presenter tests passed');
