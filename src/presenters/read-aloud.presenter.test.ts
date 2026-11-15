// Unit checks for the FRA-198 read-aloud sentence splitter.
import { splitParagraphs, splitSentences } from './read-aloud.presenter.ts';

function assert(cond: boolean, message: string) {
  if (!cond) throw new Error(`FAIL: ${message}`);
  console.log(`ok - ${message}`);
}

assert(JSON.stringify(splitSentences('Bonjour. Je m’appelle Léa.')) === JSON.stringify(['Bonjour.', 'Je m’appelle Léa.']), 'split: two plain sentences');
assert(JSON.stringify(splitSentences('Tu viens ? Oui !')) === JSON.stringify(['Tu viens ?', 'Oui !']), 'split: French spaced ? and !');
assert(JSON.stringify(splitSentences('Il a dit « bonjour ». Elle rit.')) === JSON.stringify(['Il a dit « bonjour ».', 'Elle rit.']), 'split: closing quote after the mark');
assert(JSON.stringify(splitSentences('« Bonjour ! » Elle rit.')) === JSON.stringify(['« Bonjour ! »', 'Elle rit.']), 'split: spaced closing quote stays with its sentence');
assert(JSON.stringify(splitSentences('M. Dupont est venu. Il sourit.')) === JSON.stringify(['M. Dupont est venu.', 'Il sourit.']), 'split: M. abbreviation does not split mid-name');
assert(JSON.stringify(splitSentences('Voici M. Dupont.')) === JSON.stringify(['Voici M. Dupont.']), 'split: M. after other words does not split mid-name');
assert(JSON.stringify(splitSentences('Voici M. Dupont. Il sourit.')) === JSON.stringify(['Voici M. Dupont.', 'Il sourit.']), 'split: mid-sentence M. joins, following sentence stays separate');
assert(JSON.stringify(splitSentences('Il parla à Mme Martin. Elle rit.')) === JSON.stringify(['Il parla à Mme Martin.', 'Elle rit.']), 'split: mid-sentence Mme. joins');
assert(JSON.stringify(splitSentences('Elle hésita… puis elle partit.')) === JSON.stringify(['Elle hésita…', 'puis elle partit.']), 'split: ellipsis ends a sentence');
assert(JSON.stringify(splitSentences('Sans point final')) === JSON.stringify(['Sans point final']), 'split: trailing fragment without punctuation survives');
assert(JSON.stringify(splitSentences('  ')) === JSON.stringify([]), 'split: blank text gives no sentences');
assert(JSON.stringify(splitSentences('')) === JSON.stringify([]), 'split: empty text gives no sentences');

// Paragraph boundaries: a blank line ends the current sentence group even
// without terminal punctuation, and the flat order stays paragraph-major
// so playback indices and highlight indices can never drift apart.
assert(JSON.stringify(splitParagraphs('Premier paragraphe. Deuxième phrase.\n\nSecond paragraphe.')) === JSON.stringify([['Premier paragraphe.', 'Deuxième phrase.'], ['Second paragraphe.']]), 'paragraphs: blank line splits groups, sentences stay in order');
assert(JSON.stringify(splitParagraphs('  ')) === JSON.stringify([]), 'paragraphs: blank text gives no groups');
assert(JSON.stringify(splitParagraphs('')) === JSON.stringify([]), 'paragraphs: empty text gives no groups');
assert(JSON.stringify(splitSentences('Para one.\n\nPara two.')) === JSON.stringify(['Para one.', 'Para two.']), 'split: flat order is paragraph-major');
assert(JSON.stringify(splitSentences('line one\n\nline two')) === JSON.stringify(['line one', 'line two']), 'split: a paragraph break is a sentence boundary');
assert(JSON.stringify(splitParagraphs('Para one.\n\n\nPara two.')) === JSON.stringify([['Para one.'], ['Para two.']]), 'paragraphs: multiple blank lines collapse to one break');

console.log('read-aloud presenter checks passed');
