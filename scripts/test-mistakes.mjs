// FRA-51: the mistake review's pure parts, without a database.
import assert from 'node:assert/strict';
import { MISTAKE_SKILLS, missedAnswerText } from '../server/mistakes.js';

const choices = { choices: [{ id: '0', text: 'finissions' }, { key: 'B', text: 'finissons' }], answer: '0' };
// A choice key reads as the option's words, ids and keys alike, in any case.
assert.equal(missedAnswerText(choices, '0'), 'finissions');
assert.equal(missedAnswerText(choices, 'b'), 'finissons');
assert.equal(missedAnswerText({ choices: { A: 'oui', B: 'non' } }, 'B'), 'non', 'object-shaped choices');
assert.equal(missedAnswerText(choices, '7'), '7', 'an unknown key stays as given');
assert.equal(missedAnswerText(null, 3), '3');
// Word order reads as the sentence the learner built; typed answers as typed.
assert.equal(missedAnswerText({ tokens: ['Je', 'sais'] }, ['sais', 'Je']), 'sais Je');
assert.equal(missedAnswerText(null, '  je finis  '), 'je finis');
assert.equal(missedAnswerText(null, { modality: 'typed', text: 'Bonjour' }), 'Bonjour');
assert.equal(missedAnswerText(null, { typed_text: 'la gare' }), 'la gare');
// Nothing to show: no answer, a blank one, a spoken one with no transcript.
for (const response of [null, undefined, '', '   ', [], { completed: true, transcription_id: 'x' }, true]) assert.equal(missedAnswerText(choices, response), null);
// Long answers are cut to 200 characters.
const long = missedAnswerText(null, 'a'.repeat(500));
assert.equal(long.length, 200);
assert.ok(long.endsWith('…'));
assert.deepEqual(MISTAKE_SKILLS, ['ecouter', 'lire', 'ecrire', 'parler'], 'exam order');
console.log('mistakes: ok');
