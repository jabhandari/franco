import assert from 'node:assert/strict';
import type { GrammarQuestion, GrammarTopic } from './grammar-page.presenter';
import {
  clip, grammarCrumbs, grammarDescription, grammarHeading, grammarLessonHref, grammarLevelGroups, grammarLevelPath, grammarPageTitle,
  grammarSlug, grammarTitle, grammarTopicErrors, grammarTopicPath, lessonTitle, neighbours, publishedGrammarTopics, questionParts,
} from './grammar-page.presenter';

const example = (french: string) => ({ french, english: `${french} (en)` });
const question: GrammarQuestion = { prompt: 'Choose the meaning in this context: Il faut que tu viennes.', choices: [{ id: '0', text: 'You need to come.' }, { id: '1', text: 'I want to leave.' }, { id: '2', text: 'He is here.' }], correct: '0' };
const topic = (overrides: Partial<GrammarTopic> = {}): GrammarTopic => ({
  topicId: 'B1-09', level: 'B1', position: 9, of: 15, title: 'Introduction to Subjunctive',
  outcome: 'I can express a wish.', explanation: 'Use the subjunctive after il faut que and je veux que. '.repeat(5).trim(),
  examples: [example('Il faut que tu viennes.'), example('Je veux que tu restes.')],
  mistakes: [{ wrong: 'a', right: 'b', why: 'c' }, { wrong: 'd', right: 'e', why: 'f' }],
  lessons: [
    { id: 'B1-09-01', title: 'Il faut que', example: example('Il faut que je parte.') },
    { id: 'B1-09-02', title: 'wishes', example: example('Je souhaite que tu viennes.') },
    { id: 'B1-09-03', title: 'necessity', example: example('Il est nécessaire que tu dormes.') },
    { id: 'B1-09-04', title: 'emotions', example: null },
  ],
  question,
  version: 1, updated: '2026-12-01',
  ...overrides,
});

// The publish gate: a complete topic passes; each missing piece keeps it off the site.
assert.deepEqual(grammarTopicErrors(topic()), []);
assert.deepEqual(grammarTopicErrors(topic({ explanation: 'Too short.' })), ['explanation under 200 characters']);
assert.deepEqual(grammarTopicErrors(topic({ examples: [example('Seul.')] })), ['fewer than 2 examples']);
assert.deepEqual(grammarTopicErrors(topic({ mistakes: [] })), ['fewer than 2 common mistakes']);
assert.deepEqual(grammarTopicErrors(topic({ lessons: topic().lessons.map(lesson => ({ ...lesson, example: null })) })), ['fewer than 2 lessons with an example']);
assert.deepEqual(grammarTopicErrors(topic({ question: null })), ['no answerable question']);
assert.deepEqual(grammarTopicErrors(topic({ question: { ...question, correct: '9' } })), ['no answerable question']);
assert.deepEqual(grammarTopicErrors(topic({ question: { ...question, choices: question.choices.slice(0, 2) } })), ['no answerable question']);

// Published topics: public levels only, gate passed, curriculum order.
const b101 = topic({ topicId: 'B1-01', position: 1, title: 'Past Tense Mastery' });
const b110 = topic({ topicId: 'B1-10', position: 10, title: 'Reported Speech' });
const thin = topic({ topicId: 'B1-05', position: 5, title: 'Cause & Consequence', mistakes: [] });
const b2 = topic({ topicId: 'B2-01', level: 'B2', position: 1, title: 'Advanced Past' });
const a1 = topic({ topicId: 'A1-03', level: 'A1', position: 3, title: 'Subject Pronouns' });
const published = publishedGrammarTopics({ topics: [b110, topic(), thin, b2, b101] }, ['B1']);
assert.deepEqual(published.map(item => item.topicId), ['B1-01', 'B1-09', 'B1-10']);
// Every CEFR level is public (FRA-281), ordered A1 → C2, then by course position.
assert.deepEqual(publishedGrammarTopics({ topics: [b2, b101, a1, thin] }).map(item => item.topicId), ['A1-03', 'B1-01', 'B2-01']);
assert.deepEqual(publishedGrammarTopics({ topics: [] }), []);

// Names, paths and links.
assert.equal(grammarTitle(thin), 'Cause and Consequence');
assert.equal(grammarSlug(thin), 'cause-and-consequence');
assert.equal(grammarSlug(topic({ title: 'Passé composé & Imparfait' })), 'passe-compose-and-imparfait');
assert.equal(grammarLevelPath('B1'), '/grammar/b1');
assert.equal(grammarTopicPath(topic()), '/grammar/b1/introduction-to-subjunctive');
assert.equal(grammarHeading(topic()), 'Introduction to Subjunctive: French B1 grammar');
assert.equal(grammarLessonHref(topic()), '/app/path?level=B1&topic=B1-09');
assert.equal(grammarLessonHref(topic(), topic().lessons[1]), '/app/path?level=B1&topic=B1-09&subtopic=B1-09-02');
assert.equal(lessonTitle(topic().lessons[1]), 'Wishes');
assert.deepEqual(grammarCrumbs(), [{ name: 'Home', path: '/' }, { name: 'French grammar', path: '/grammar' }]);
assert.deepEqual(grammarCrumbs('B1', topic()).slice(2), [{ name: 'B1 grammar', path: '/grammar/b1' }, { name: 'Introduction to Subjunctive', path: '/grammar/b1/introduction-to-subjunctive' }]);

// Meta text stays inside the SERP limits and cuts at a word.
assert.equal(clip('short', 10), 'short');
assert.equal(clip('one two three four', 12), 'one two…');
assert.ok(grammarDescription(topic()).length <= 160);
assert.ok(grammarDescription(topic()).startsWith('Introduction to Subjunctive in French (B1): '));
assert.equal(grammarPageTitle(topic()), 'Introduction to Subjunctive: French B1 grammar | Franco');
const long = topic({ title: 'Expressing Purpose & Contrast in Formal Written Arguments' });
assert.ok(grammarPageTitle(long).length <= 60, grammarPageTitle(long));
assert.ok(grammarPageTitle(long).endsWith('| Franco') || grammarPageTitle(long).endsWith('…'));

// The question: the recognition prompt splits into an instruction and its French sentence.
assert.deepEqual(questionParts(question), { instruction: 'What does this mean?', french: 'Il faut que tu viennes.' });
assert.deepEqual(questionParts({ ...question, prompt: 'Pick the right form.' }), { instruction: 'Pick the right form.', french: null });

// Previous/next stay within the level; groups keep level order.
assert.deepEqual(neighbours(published, published[0]), { previous: null, next: published[1] });
assert.deepEqual(neighbours(published, published[2]), { previous: published[1], next: null });
assert.deepEqual(grammarLevelGroups([b101, topic(), b2]).map(group => [group.level, group.topics.length]), [['B1', 2], ['B2', 1]]);

console.log('PASS: grammar page presenter (publish gate, ordering, slugs, links, crumbs, meta limits, question, neighbours, groups)');
