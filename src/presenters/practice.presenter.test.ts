import assert from 'node:assert/strict';
import {
  practiceHref, practiceParams, practiceSkill, PRACTICE_SKILLS, questionNextLabel, questionPosition, questionTypeChips,
  questionTypeLinks, readPracticeLocation, recordResult, scenarioLinks, setDoneCopy, setTally, skillTileStats,
} from './practice.presenter';
import type { SkillProgress } from '../types';

// Location: unknown values read as null; a type outside the skill is dropped.
assert.deepEqual(readPracticeLocation(''), { skill: null, level: null, type: null });
assert.deepEqual(readPracticeLocation('?skill=lire&level=b1&type=reading'), { skill: 'lire', level: 'B1', type: 'reading' });
assert.deepEqual(readPracticeLocation('?skill=lire&level=Z9&type=word_order'), { skill: 'lire', level: null, type: null });
assert.deepEqual(readPracticeLocation('?skill=talk&level=A2'), { skill: null, level: 'A2', type: null });
assert.equal(practiceHref({ skill: null, level: null, type: null }), '/app/practice');
assert.equal(practiceHref({ skill: null, level: 'B1', type: null }), '/app/practice?level=B1');
assert.equal(practiceHref({ skill: 'ecrire', level: 'B1', type: 'word_order' }), '/app/practice?skill=ecrire&level=B1&type=word_order');
assert.equal(practiceParams({ skill: null, level: 'A2', type: 'reading' }).toString(), 'level=A2', 'no type without a skill');

// Skills: the board's order, and a lookup that never fails.
assert.deepEqual(PRACTICE_SKILLS.map(skill => skill.abbr), ['CO', 'CE', 'EE', 'EO']);
assert.equal(practiceSkill('parler').name, 'Speaking');

// Skill tiles: count at the level, accuracy of the graded answers there.
const rows: SkillProgress[] = [
  { skill: 'lire', level: 'B1', exercises_total: 80, exercises_done: 32, exercises_correct: 25, exercises_graded: 32, percent: 40 },
  { skill: 'lire', level: 'A2', exercises_total: 40, exercises_done: 0, exercises_correct: 0, exercises_graded: 0, percent: 0 },
  // Speaking: 2 of 8 graded right, 30 spoken repeats done (ungraded).
  { skill: 'parler', level: 'B1', exercises_total: 60, exercises_done: 38, exercises_correct: 2, exercises_graded: 8, percent: 63 },
  { skill: 'parler', level: 'A2', exercises_total: 20, exercises_done: 3, exercises_correct: 0, exercises_graded: 0, percent: 15 },
];
assert.deepEqual(skillTileStats(rows, 'lire', 'B1'), { count: '80 at B1', accuracy: 78, accuracyLabel: '78% correct' });
assert.deepEqual(skillTileStats(rows, 'parler', 'B1'), { count: '60 at B1', accuracy: 25, accuracyLabel: '25% correct' }, 'ungraded repeats are not right answers');
assert.deepEqual(skillTileStats(rows, 'parler', 'A2'), { count: '20 at A2', accuracy: null, accuracyLabel: '3 answered' }, 'only ungraded answers: no accuracy yet');
assert.deepEqual(skillTileStats(rows, 'lire', 'A2'), { count: '40 at A2', accuracy: null, accuracyLabel: 'Not started' });
assert.deepEqual(skillTileStats(rows, 'ecouter', 'C2'), { count: 'None at C2 yet', accuracy: null, accuracyLabel: 'Not started' });

// Question types: only types with questions, commonest first, each into its skill.
const links = questionTypeLinks({ reading: 44, multiple_choice: 36, word_order: 0, listen_repeat: 12, free_text: 14, unknown_type: 3 }, 'B1');
assert.deepEqual(links.map(link => link.id), ['multiple_choice', 'reading', 'free_text', 'listen_repeat']);
assert.equal(links[0].label, 'Multiple choice');
assert.equal(links[0].count, 36);
assert.equal(links[2].href, '/app/practice?skill=ecrire&level=B1&type=free_text', 'a shared type opens its first skill');
assert.equal(links[3].href, '/app/practice?skill=ecouter&level=B1&type=listen_repeat');
assert.deepEqual(questionTypeLinks({}, 'C1'), []);

// Scenarios: every situation the partner has, each by its pick.
const scenarios = scenarioLinks('B1');
assert.equal(scenarios.length, 4);
assert.deepEqual(scenarios[0], { title: 'Roleplay an everyday situation', meta: 'B1 · 2 min', href: '/app/conversation?pick=0' });
assert.equal(scenarios[3].href, '/app/conversation?pick=3');

// FRA-284 position line: one question's name, never fewer questions than the number.
assert.equal(questionPosition(13, 36, 'listening'), 'Question 13 of 36 · Listening passage');
assert.equal(questionPosition(1, 4, 'cloze'), 'Question 1 of 4 · Fill in the blank');
assert.equal(questionPosition(5, 4, 'mystery'), 'Question 5 of 5', 'unknown type: no name; the total keeps up');

// Results: the first one counts; a retry doesn't make a miss right first time.
let results = recordResult({}, 'a', { correct: true, score: 1 });
results = recordResult(results, 'b', { correct: false, score: 0 });
results = recordResult(results, 'b', { correct: true, score: 1 });
results = recordResult(results, 'c', {});
// Ungraded completions (free text, spoken repeats) come back correct with score null: answered, not right.
results = recordResult(results, 'd', { correct: true, score: null });
assert.deepEqual(results, { a: true, b: false, c: null, d: null });
assert.deepEqual(setTally(results, 36), { answered: 4, right: 1, missed: 1, ungraded: 2, left: 32, percent: 11 });
assert.deepEqual(setTally({}, 0), { answered: 0, right: 0, missed: 0, ungraded: 0, left: 0, percent: 0 });
assert.equal(setTally({ a: true, b: true }, 1).percent, 100, 'clamped when the inventory shrinks');

// Footer: Skip until answered, then Next, then Finish on the last question.
assert.equal(questionNextLabel(false, false), 'Skip');
assert.equal(questionNextLabel(false, true), 'Skip');
assert.equal(questionNextLabel(true, false), 'Next question');
assert.equal(questionNextLabel(true, true), 'Finish the set');

// Type chips: the skill's types, with counts once they load (0 when a type has none).
assert.deepEqual(questionTypeChips('ecouter', null), [
  { value: 'listening', label: 'Listening passages' },
  { value: 'listen_repeat', label: 'Listen & repeat' },
]);
assert.deepEqual(questionTypeChips('ecouter', { listening: 36 }).map(chip => chip.label), ['Listening passages · 36', 'Listen & repeat · 0']);

// End of the set.
assert.equal(setDoneCopy(setTally({}, 10)).title, 'End of the set');
assert.deepEqual(setDoneCopy(setTally({ a: true, b: true }, 2)), { title: 'Set done', text: '2 answered, 2 right first time.' });
assert.equal(setDoneCopy(setTally({ a: true, b: false }, 2)).text, '2 answered, 1 right first time. The one you missed comes back in Review your mistakes.');
assert.equal(setDoneCopy(setTally({ a: false, b: false }, 2)).text, '2 answered, 0 right first time. The 2 you missed come back in Review your mistakes.');
assert.equal(setDoneCopy(setTally({ a: null, b: null, c: null }, 3)).text, '3 answered.', 'only ungraded answers: no right-first-time count');
assert.equal(setDoneCopy(setTally({ a: true, b: null, c: null }, 3)).text, '3 answered, 1 right first time, 2 not marked.');

console.log('practice presenter: ok');
