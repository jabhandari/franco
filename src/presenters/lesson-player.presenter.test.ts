// FRA-253/255: lesson player presenter. Run with tsx (in npm test).
import assert from 'node:assert/strict';
import type { CurriculumQuestion } from '../types';
import {
  continueLabel, finishedStepScores, firstTryScore, lessonMeta, lessonWatchOut, playerSteps, resumeStepIndex, stepEyebrow, stepScores, stepStartNote, stepStates,
} from './lesson-player.presenter';

const q = (id: string): CurriculumQuestion => ({
  id, prompt: 'What does this mean? Bonjour.', correct_answers: ['0'], choices: [{ id: '0', text: 'Hello' }],
  feedback: { rule: '', error: '', remediation: '' },
  provenance: { kind: 'original', source_url: null, source_author: 'Franco', license_id: 'original', attribution_text: 'Franco' },
});
const lesson = { recognition: [q('r1'), q('r2'), q('r3')], guided_production: [q('g1'), q('g2')], mastery: [q('m1')] };

// Five steps in order, with their score keys and questions.
const steps = playerSteps(lesson);
assert.deepEqual(steps.map(step => step.id), ['learn', 'quick_check', 'your_turn', 'read', 'master_it']);
assert.deepEqual(steps.map(step => step.detail), ['The idea and examples', '3 questions', 'Write 2 answers', 'A short passage', 'Watch out, then 1 question']);
assert.deepEqual(steps[3].scoreKeys, ['read']);
// Watch out shows on Master it (FRA-255), so Master it covers its key.
assert.deepEqual(steps[4].scoreKeys, ['watch_out', 'master_it']);
assert.deepEqual(steps[1].questionIds, ['r1', 'r2', 'r3']);
// Steps without questions drop out; Learn and Read stay.
assert.deepEqual(playerSteps({ recognition: [], guided_production: [q('g1')], mastery: [] }).map(step => step.id), ['learn', 'your_turn', 'read']);
// FRA-293: a textbook lesson says what Learn and Read hold; the steps stay the same.
{
  const textbook = { objectives: ['a', 'b'], big_picture: 'b', core_concepts: [], worked_example: { task: 't', steps: ['s'] }, pitfalls: { headline: 'h', points: [] }, tef_link: 't', canadian_note: 'c', listening_script: { lines: [{ text: 'Bonjour.' }] } };
  const plain = playerSteps({ recognition: [], guided_production: [q('g1')], mastery: [] });
  const taught = playerSteps({ recognition: [], guided_production: [q('g1')], mastery: [], textbook });
  assert.deepEqual(taught.map(step => step.id), plain.map(step => step.id));
  assert.equal(plain[0].detail, 'The idea and examples');
  assert.equal(taught[0].detail, 'Rules, a worked example and pitfalls');
  assert.equal(taught.at(-1)?.detail, 'A short passage, then listen');
}

// Resume at the first step without a saved score.
const seen = { correct: 1, total: 1 };
assert.equal(resumeStepIndex(steps, null, false), 0);
assert.equal(resumeStepIndex(steps, {}, false), 0);
assert.equal(resumeStepIndex(steps, { learn: seen }, false), 1);
assert.equal(resumeStepIndex(steps, { learn: seen, quick_check: { correct: 2, total: 3 } }, false), 2);
// Master it needs both of its keys.
assert.equal(resumeStepIndex(steps, { learn: seen, quick_check: seen, your_turn: seen }, false), 3);
assert.equal(resumeStepIndex(steps, { learn: seen, quick_check: seen, your_turn: seen, read: seen }, false), 4);
assert.equal(resumeStepIndex(steps, { learn: seen, quick_check: seen, your_turn: seen, read: seen, watch_out: seen }, false), 4);
// Every step saved but not completed: the last step. Completed: start over.
const all = { learn: seen, quick_check: seen, your_turn: seen, read: seen, watch_out: seen, master_it: seen };
assert.equal(resumeStepIndex(steps, all, false), 4);
assert.equal(resumeStepIndex(steps, all, true), 0);
assert.equal(resumeStepIndex([], all, false), 0);

// Stepper states and the eyebrow.
assert.deepEqual(stepStates(steps, 1).map(step => [step.state, step.detail]), [['done', 'The idea and examples'], ['current', 'You are here'], ['todo', 'Write 2 answers'], ['todo', 'A short passage'], ['todo', 'Watch out, then 1 question']]);
assert.equal(stepEyebrow(steps, 1), 'Step 2 of 5 · Quick check');
assert.equal(stepEyebrow(steps, 9), '');

// Scores count first tries only.
assert.deepEqual(firstTryScore({ r1: true, r2: false, r3: true }, ['r1', 'r2', 'r3']), { correct: 2, total: 3 });
assert.deepEqual(firstTryScore({}, ['r1', 'r2', 'r3']), { correct: 0, total: 3 });
assert.deepEqual(stepScores(steps[1], { r1: true, r2: true, r3: false, g1: true }), { quick_check: { correct: 2, total: 3 } });
assert.deepEqual(stepScores(steps[0], {}), { learn: seen });
assert.deepEqual(stepScores(steps[3], {}), { read: seen });
// Master it: watch_out is seen, master_it is the first-try score.
assert.deepEqual(stepScores(steps[4], { m1: false }), { watch_out: seen, master_it: { correct: 0, total: 1 } });
assert.deepEqual(stepScores(steps[4], { m1: true }), { watch_out: seen, master_it: seen });
// Finishing a step again after a resume keeps its saved score: Back into
// Quick check answers only its last question in this visit.
const saved = { learn: seen, quick_check: { correct: 3, total: 3 }, watch_out: seen, master_it: { correct: 0, total: 1 } };
assert.deepEqual(finishedStepScores(steps[1], { r3: false }, saved), { quick_check: { correct: 3, total: 3 } });
assert.deepEqual(finishedStepScores(steps[4], {}, saved), { watch_out: seen, master_it: { correct: 0, total: 1 } });
// Answered in full this visit (first tries stick), or never saved: scored now.
assert.deepEqual(finishedStepScores(steps[1], { r1: true, r2: false, r3: true }, saved), { quick_check: { correct: 2, total: 3 } });
assert.deepEqual(finishedStepScores(steps[1], { r3: true }, { learn: seen }), { quick_check: { correct: 1, total: 3 } });
assert.deepEqual(finishedStepScores(steps[0], {}, saved), { learn: seen });

// Copy around the step buttons.
assert.equal(stepStartNote(steps[1]), '3 questions · about a minute');
assert.equal(stepStartNote(steps[4]), '1 question · about a minute');
assert.equal(stepStartNote(steps[3]), 'About a minute');
assert.equal(stepStartNote(undefined), '');
assert.equal(continueLabel(steps[1]), 'Start the quick check');
assert.equal(continueLabel(steps[2]), 'Continue to Your turn');
assert.equal(continueLabel(undefined), 'Finish');
assert.equal(lessonMeta('B1', 'Introduction to Subjunctive', 2, 5), 'B1 · Introduction to Subjunctive · Lesson 2 of 5');
assert.equal(lessonMeta('B1', 'Topic', 0, 5), 'B1 · Topic');

// Watch out: one topic mistake per lesson, rotating; else the lesson's error feedback.
const feedback = { rule: 'Rule.', error: 'Check the word order.', remediation: 'Compare with the example.' };
const mistakes = [
  { wrong: 'Je veux que je parte.', right: 'Je veux partir.', why: 'Same person: no que.' },
  { wrong: 'Il faut que tu viens.', right: 'Il faut que tu viennes.', why: 'Il faut que takes the subjunctive.' },
  { wrong: 'x', right: '', why: 'Incomplete, skipped.' },
];
assert.deepEqual(lessonWatchOut({ feedback }, mistakes, 0), { wrong: 'Je veux que je parte.', right: 'Je veux partir.', why: 'Same person: no que.' });
assert.equal(lessonWatchOut({ feedback }, mistakes, 1).right, 'Il faut que tu viennes.');
assert.equal(lessonWatchOut({ feedback }, mistakes, 2).right, 'Je veux partir.');
assert.equal(lessonWatchOut({ feedback }, mistakes, -1).right, 'Je veux partir.');
assert.deepEqual(lessonWatchOut({ feedback }, undefined, 0), { wrong: null, right: null, why: 'Check the word order.' });
assert.deepEqual(lessonWatchOut({ feedback: { rule: '', error: ' Check it. ', remediation: 'Try again.' } }, [], 3), { wrong: null, right: null, why: 'Check it.' });

console.log('lesson-player.presenter: ok (steps, resume, stepper, first-try scores, copy, watch out)');
