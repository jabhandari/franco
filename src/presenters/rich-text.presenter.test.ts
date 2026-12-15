import assert from 'node:assert/strict';
import { parseRichText, plainRichText } from './rich-text.presenter';

const plain = (text: string) => ({ text, bold: false, italic: false });
assert.deepEqual(parseRichText('Je monte dans le bus.'), [plain('Je monte dans le bus.')]);
assert.deepEqual(parseRichText(''), []);
assert.deepEqual(parseRichText('Use **dans** here.'), [plain('Use '), { text: 'dans', bold: true, italic: false }, plain(' here.')]);
assert.deepEqual(parseRichText('*Je quitte* Montréal'), [{ text: 'Je quitte', bold: false, italic: true }, plain(' Montréal')]);
assert.deepEqual(parseRichText('***Rien n\'**est simple.*'), [
  { text: 'Rien n\'', bold: true, italic: true },
  { text: 'est simple.', bold: false, italic: true },
]);
assert.deepEqual(parseRichText('**a** **b**'), [{ text: 'a', bold: true, italic: false }, plain(' '), { text: 'b', bold: true, italic: false }]);
// Unbalanced markers never restyle the rest of a lesson.
assert.deepEqual(parseRichText('5 * 3 = 15'), [plain('5 * 3 = 15')]);
assert.deepEqual(parseRichText('**open bold'), [plain('**open bold')]);
assert.equal(plainRichText('Use **dans** with *entrer*.'), 'Use dans with entrer.');
assert.equal(plainRichText('5 * 3'), '5 * 3');
console.log('Rich text presenter passed.');
