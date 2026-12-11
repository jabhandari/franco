import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import type { CurriculumLesson, CurriculumQuestion } from '../types';
import { curriculumAnswer, curriculumCorrectAnswerText, masteryBank, parseWordBank, passageSegments, questionParts, typedAnswerMatch } from './curriculum.presenter';
const question: CurriculumQuestion = { id:'q', prompt:'Translate', correct_answers:["J'aime le café."], provenance:{kind:'original',source_url:null,source_author:'Franco',license_id:'original',attribution_text:'Franco'}, feedback:{rule:'Keep the accent.',error:'Check the spelling.',remediation:'Reread the example.'} };
assert.equal(curriculumAnswer(question,'  J’aime le café.  ').correct,true);
assert.equal(curriculumAnswer(question,'J’aime le cafe.').correct,true);
assert.match(curriculumAnswer(question,'incorrect').message,/Reread/);
// Correct-answer display text: free text renders as authored; choice ids
// resolve to their labels.
assert.equal(curriculumCorrectAnswerText(question),"J'aime le café.");
const choiceQuestion = { ...question, choices:[{id:'a',text:'Bonjour'},{id:'b',text:'Merci'}], correct_answers:['b'] };
assert.equal(curriculumCorrectAnswerText(choiceQuestion),'Merci');
// Word bank parsing: marker splits prompt from tokens, order preserved,
// punctuation stays attached to its token.
const bank = parseWordBank("Reconstruct this new French message from the word bank, keeping accents and punctuation: Good evening, my name is Sami. Word bank: Sami. / m'appelle / je / Bonsoir,");
assert.deepEqual(bank?.tokens,['Sami.',"m'appelle",'je','Bonsoir,']);
assert.equal(bank?.prompt,'Reconstruct this new French message from the word bank, keeping accents and punctuation: Good evening, my name is Sami.');
assert.equal(parseWordBank('Translate this sentence.'),null);
assert.equal(parseWordBank('Build it. Word bank: '),null);
console.log('Curriculum answer feedback and review metadata passed.');

// FRA-253 typed answers: case, spacing and apostrophe style never cost a
// mark; a missed accent is still right, and feedback shows the spelling.
const wish = ['Je veux que vous veniez demain.'];
assert.deepEqual(typedAnswerMatch(wish, 'je veux que vous veniez demain'), { correct: true, accentsMissed: null });
assert.deepEqual(typedAnswerMatch(wish, '  JE   veux que VOUS veniez demain !'), { correct: true, accentsMissed: null });
assert.deepEqual(typedAnswerMatch(["J’aime le café."], "j'aime le café"), { correct: true, accentsMissed: null });
assert.deepEqual(typedAnswerMatch(["J'aime le café."], 'J’aime le cafe'), { correct: true, accentsMissed: "J'aime le café." });
assert.deepEqual(typedAnswerMatch(['Il est né.'], 'il est ne'), { correct: true, accentsMissed: 'Il est né.' });
assert.deepEqual(typedAnswerMatch(['Où es-tu ?'], 'ou es tu'), { correct: true, accentsMissed: 'Où es-tu ?' });
assert.deepEqual(typedAnswerMatch(['un cœur'], 'un coeur'), { correct: true, accentsMissed: null });
assert.deepEqual(typedAnswerMatch(wish, 'Je veux que vous venez demain.'), { correct: false, accentsMissed: null });
assert.deepEqual(typedAnswerMatch(wish, '   '), { correct: false, accentsMissed: null });
// Any authored answer that matches exactly wins over an accent-less one.
assert.deepEqual(typedAnswerMatch(['a', 'à'], 'à'), { correct: true, accentsMissed: null });

// Question prompts in parts: the ask, the sentence, its language, a meaning.
assert.deepEqual(questionParts('What does this mean? Je veux que vous veniez demain.'), { ask: 'What does this mean?', text: 'Je veux que vous veniez demain.', lang: 'fr', meaning: null });
assert.deepEqual(questionParts('Which French wording matches: I want you to come tomorrow.'), { ask: 'Which French wording matches?', text: 'I want you to come tomorrow.', lang: 'en', meaning: null });
assert.deepEqual(questionParts('Complete the missing word or expression: Je veux que vous veniez ___. Meaning: I want you to come tomorrow.'), { ask: 'Complete the missing word or expression', text: 'Je veux que vous veniez ___.', lang: 'fr', meaning: 'I want you to come tomorrow.' });
assert.deepEqual(questionParts("Write this in French using the lesson's expressions: I want you to come tomorrow."), { ask: "Write this in French using the lesson's expressions", text: 'I want you to come tomorrow.', lang: 'en', meaning: null });
assert.deepEqual(questionParts('Which statement explains wishes in this lesson?'), { ask: 'Which statement explains wishes in this lesson?', text: null, lang: null, meaning: null });
assert.deepEqual(questionParts('Translate'), { ask: 'Translate', text: null, lang: null, meaning: null });
assert.deepEqual(questionParts('Note: something odd'), { ask: 'Note', text: 'something odd', lang: null, meaning: null });

for (const answer of ["J'AIME LE CAFE", "jAiMeLeCaFe", " j ’ aime  le café !!! ", "J’aime le cafe\u0301."]) assert.equal(curriculumAnswer(question,answer).correct,true,answer);
for (const answer of ["le cafe j'aime", "J'aime le caffe", "!!!", ""]) assert.equal(curriculumAnswer(question,answer).correct,false,answer);
assert.equal(curriculumAnswer(choiceQuestion,'B').correct,false);
assert.equal(curriculumAnswer(choiceQuestion,'b').correct,true);

// All authored free-text and tile answers must tolerate typing conventions,
// and reject changed letters or a reordered sentence.
const directory = new URL('../../content/curriculum/', import.meta.url);
let checked = 0;
let masteryChecked = 0;
for (const filename of readdirSync(directory).filter(name => name.endsWith('.lessons.json'))) {
  const packs: CurriculumLesson[] = JSON.parse(readFileSync(new URL(filename, directory), 'utf8'));
  for (const pack of packs) for (const lesson of Object.values(pack.subtopic_lessons ?? {})) {
    for (const item of [...lesson.guided_production, ...lesson.mastery]) {
      const expected = item.correct_answers[0];
      const relaxed = expected.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().replace(/[\p{P}\p{Z}]/gu, '');
      assert.equal(curriculumAnswer(item, ` !! ${relaxed} ! `).correct, true, item.id);
      assert.equal(curriculumAnswer(item, `${expected}z`).correct, false, item.id);
      const tokens = expected.split(/\s+/);
      const reordered = [...tokens].reverse().join(' ');
      if (tokens.length > 1 && reordered !== expected) assert.equal(curriculumAnswer(item, reordered).correct, false, item.id);
      checked++;
    }
    // Every authored prompt splits into an ask, and French sentences are tagged.
    for (const item of [...lesson.recognition, ...lesson.guided_production]) {
      const parts = questionParts(item.prompt);
      assert.ok(parts.ask.length > 0, item.id);
      if (/^(What does this mean|Complete the missing)/.test(item.prompt)) assert.equal(parts.lang, 'fr', item.id);
    }
    // Every mastery item has a bank whose tokens build its answer, and an
    // English sentence to build (FRA-255). An in-prompt bank holds exactly
    // the answer's words; a FRA-249 word_bank adds distractors.
    for (const item of lesson.mastery) {
      const bank = masteryBank(item);
      assert.ok(bank, item.id);
      const letters = (value: string) => [...value.normalize('NFC').toLowerCase().replace(/[\p{P}\p{Z}]/gu, '')].sort().join('');
      if (item.word_bank) {
        const word = (value: string) => value.normalize('NFC').toLowerCase().replace(/[\p{P}\p{Z}]/gu, '');
        const left = bank.tokens.map(word);
        for (const needed of item.correct_answers[0].split(/\s+/).map(word).filter(Boolean)) {
          const at = left.indexOf(needed);
          assert.ok(at >= 0, `${item.id}: the bank lacks ${needed}`);
          left.splice(at, 1);
        }
        assert.ok(left.length > 0, `${item.id}: a distractor`);
      } else assert.equal(letters(bank.tokens.join('')), letters(item.correct_answers[0]), item.id);
      const parts = questionParts(bank.prompt);
      assert.equal(parts.lang, 'en', item.id);
      assert.ok(parts.text, item.id);
      masteryChecked++;
    }
  }
}
console.log(`Typing variants, misspellings and word order verified for ${checked} authored answers.`);
assert.ok(masteryChecked >= 364, `${masteryChecked} mastery banks`);

// FRA-255: mastery banks prefer the FRA-249 word_bank, else the prompt's.
const mastery = { ...question, prompt: 'Build the French sentence: I want you to come tomorrow. Word bank: demain / veniez / vous / que / veux / Je' };
assert.deepEqual(masteryBank(mastery), { prompt: 'Build the French sentence: I want you to come tomorrow.', tokens: ['demain', 'veniez', 'vous', 'que', 'veux', 'Je'] });
assert.deepEqual(masteryBank({ ...mastery, word_bank: [' Je ', 'veux', 'que', 'vous', 'veniez', 'demain', 'viens', ''] })?.tokens, ['Je', 'veux', 'que', 'vous', 'veniez', 'demain', 'viens']);
assert.deepEqual(masteryBank({ ...mastery, prompt: 'Build the French sentence: Hello.', word_bank: ['Bonjour.'] }), { prompt: 'Build the French sentence: Hello.', tokens: ['Bonjour.'] });
assert.equal(masteryBank({ ...mastery, prompt: 'Write it.' }), null);

// FRA-255: passage segments. Without glosses, every word is its own tappable segment.
const words = (segments: ReturnType<typeof passageSegments>) => segments.filter(segment => segment.kind === 'word').map(segment => segment.text);
const plain = passageSegments('Je veux que vous veniez demain.');
assert.deepEqual(words(plain), ['Je', 'veux', 'que', 'vous', 'veniez', 'demain']);
assert.equal(plain.map(segment => segment.text).join(''), 'Je veux que vous veniez demain.');
assert.ok(plain.every(segment => segment.kind === 'text' || segment.gloss === null));
// Elisions and hyphens stay one word.
assert.deepEqual(words(passageSegments("Il faut qu’il vienne à l'heure, est-ce clair ?")), ['Il', 'faut', 'qu’il', 'vienne', 'à', "l'heure", 'est-ce', 'clair']);
// Glosses: whole words, any case, either apostrophe, phrases longest first, every occurrence.
const glosses = [
  { text: 'viennes', lemma: 'venir', gloss: '(you) come' },
  { text: 'il faut que', lemma: 'falloir', gloss: 'it is necessary that' },
  { text: 'faut', lemma: 'falloir', gloss: 'is needed' },
  { text: "l'heure", lemma: 'heure', gloss: 'the time' },
  { text: 'tu', lemma: 'tu', gloss: 'you' },
];
const glossed = passageSegments('Il faut que tu viennes à l’heure. Tu viennes ? Tutu.', glosses);
assert.equal(glossed.map(segment => segment.text).join(''), 'Il faut que tu viennes à l’heure. Tu viennes ? Tutu.');
const notes = glossed.flatMap(segment => segment.kind === 'word' ? [[segment.text, segment.gloss?.gloss ?? null]] : []);
assert.deepEqual(notes, [
  ['Il faut que', 'it is necessary that'], ['tu', 'you'], ['viennes', '(you) come'], ['à', null], ['l’heure', 'the time'],
  ['Tu', 'you'], ['viennes', '(you) come'], ['Tutu', null],
]);
// A gloss that is not in the passage, or is blank, changes nothing.
assert.deepEqual(passageSegments('Bonjour.', [{ text: 'merci', lemma: 'merci', gloss: 'thanks' }, { text: ' ', lemma: '', gloss: '' }]), [{ kind: 'word', text: 'Bonjour', gloss: null }, { kind: 'text', text: '.' }]);
// Regex characters in a gloss are literal.
assert.equal(words(passageSegments('Prix : 3.5 (env.)', [{ text: '3.5 (env.', lemma: '', gloss: 'about 3.5' }]))[1], '3.5 (env.');
console.log('Mastery banks and passage segments verified.');
