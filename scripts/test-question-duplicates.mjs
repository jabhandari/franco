import assert from 'node:assert/strict';
import { auditQuestionDuplicates, compareQuestions, normalizeQuestionText } from '../server/question-duplicates.js';

assert.equal(normalizeQuestionText('  Où  est l’école? '), 'ou est l ecole');
const first = { kind: 'content', id: '1', prompt: 'Où est la bibliothèque ?', context: 'Dans cette ville', answer: 'Au centre' };
const same = { kind: 'drill', id: '2', prompt: 'OÙ EST LA BIBLIOTHÈQUE?', context: 'Dans cette ville.', answer: 'Au centre' };
const conflicting = { kind: 'learn', id: '3', prompt: 'Où est la bibliothèque?', context: 'Dans cette ville', answer: 'À gauche' };
const different = { kind: 'content', id: '4', prompt: 'Où est la gare?', context: 'Dans cette ville', answer: 'Au centre' };
assert.equal(compareQuestions(first, same)?.kind, 'exact');
assert.equal(compareQuestions(first, conflicting)?.kind, 'answer_conflict');
assert.equal(compareQuestions(first, first), null);
assert.equal(compareQuestions(first, different), null);
const matches = auditQuestionDuplicates([first, same, conflicting, different]);
assert.equal(matches.length, 3);
assert.ok(matches.some(match => match.kind === 'answer_conflict'));

assert.equal(compareQuestions(first, { ...same, prompt: 'Ou est la bibliotheque ?' })?.kind, 'exact', 'accent-variant exact');
assert.equal(compareQuestions(first, { ...conflicting, prompt: 'Ou est la bibliotheque ?' })?.kind, 'answer_conflict', 'accent-variant answer_conflict');
assert.equal(compareQuestions({ ...first, prompt: 'Où est le cœur ?', answer: 'Cœur' }, { ...same, prompt: 'Ou est le coeur ?', answer: 'Coeur' })?.kind, 'exact', 'œ variant');
assert.equal(normalizeQuestionText('Æ æ Œ œ'), 'ae ae oe oe', 'ligature folding');
console.log('Question duplicate checks passed.');
