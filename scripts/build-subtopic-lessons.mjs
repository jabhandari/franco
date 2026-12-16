// Offline authoring tool. Emits reviewable lesson packs; never publishes or writes the database.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { textbookErrors } from '../shared/textbook-contract.js';
import { enrichLesson, enrichPack } from './curriculum-enrichment.mjs';
import { applyPractice, applyTopicQuiz } from './curriculum-practice.mjs';
const directory = new URL('../content/curriculum/', import.meta.url);
const topics = JSON.parse(await readFile(new URL('topics.json', directory), 'utf8'));
const source = await readFile(new URL('subtopics.source.txt', directory), 'utf8');
const authored = new Map();
let current;
for (const line of source.split('\n')) {
  if (!line || line.startsWith('#')) continue;
  if (line.startsWith('[') && line.endsWith(']')) {
    current = line.slice(1, -1);
    if (authored.has(current)) throw new Error(`Duplicate source topic ${current}`);
    authored.set(current, []);
  } else {
    const fields = line.split('|').map(value => value.trim());
    if (!current || fields.length !== 3 || fields.some(value => !value)) throw new Error(`Invalid authored row: ${line}`);
    authored.get(current).push(fields);
  }
}
// Optional textbook blocks (Content Redesign): content/curriculum/textbook/<topic_id>.json
// maps subtopic IDs to a `textbook` object. Every block is validated here.
const textbookDirectory = new URL('textbook/', directory);
const textbooks = new Map();
for (const name of (await readdir(textbookDirectory).catch(error => { if (error.code === 'ENOENT') return []; throw error; })).filter(file => file.endsWith('.json')).sort()) {
  const topicId = name.slice(0, -'.json'.length);
  const topic = topics.find(row => row.topic_id === topicId);
  if (!topic) throw new Error(`Textbook file for unknown topic: ${name}`);
  const blocks = JSON.parse(await readFile(new URL(name, textbookDirectory), 'utf8'));
  for (const [subtopicId, textbook] of Object.entries(blocks)) {
    if (!topic.subtopics.some(subtopic => subtopic.subtopic_id === subtopicId)) throw new Error(`Textbook for unknown subtopic: ${subtopicId}`);
    const errors = textbookErrors(textbook);
    if (errors.length) throw new Error(`Invalid textbook ${subtopicId}: ${errors.join('; ')}`);
    textbooks.set(subtopicId, textbook);
  }
}
// FRA-249: levels with an enrichment file (glossed passages, word banks with
// distractors, common mistakes) take its version; the others stay at 3.
const enrichments = new Map();
for (const name of (await readdir(directory)).filter(name => name.endsWith('.enrichment.json'))) {
  const enrichment = JSON.parse(await readFile(new URL(name, directory), 'utf8'));
  if (`${enrichment.level}.enrichment.json` !== name || !Number.isInteger(enrichment.version) || enrichment.version <= 3) throw new Error(`Invalid enrichment file: ${name}`);
  for (const [topicId, entry] of Object.entries(enrichment.topics)) {
    const topic = topics.find(row => row.topic_id === topicId && row.level === enrichment.level);
    if (!topic) throw new Error(`${name}: ${topicId} is not a ${enrichment.level} topic`);
    for (const id of Object.keys(entry.subtopics ?? {})) if (!topic.subtopics.some(row => row.subtopic_id === id)) throw new Error(`${name}: ${id} is not a lesson of ${topicId}`);
  }
  enrichments.set(enrichment.level, enrichment);
}
// FRA-326: authored practice, content/curriculum/practice/<topic_id>.json:
// { common_mistakes, topic_quiz, lessons: { <subtopic_id>: { examples, quick_check, ... } } }.
const practiceDirectory = new URL('practice/', directory);
const practice = new Map();
for (const name of (await readdir(practiceDirectory).catch(error => { if (error.code === 'ENOENT') return []; throw error; })).filter(file => file.endsWith('.json')).sort()) {
  const topicId = name.slice(0, -'.json'.length);
  const topic = topics.find(row => row.topic_id === topicId);
  if (!topic) throw new Error(`Practice file for unknown topic: ${name}`);
  const entry = JSON.parse(await readFile(new URL(name, practiceDirectory), 'utf8'));
  const unknown = Object.keys(entry).filter(key => !['common_mistakes', 'topic_quiz', 'lessons'].includes(key));
  if (unknown.length) throw new Error(`Practice file ${name}: unknown field ${unknown.join(', ')}`);
  for (const subtopicId of Object.keys(entry.lessons ?? {})) if (!topic.subtopics.some(subtopic => subtopic.subtopic_id === subtopicId)) throw new Error(`Practice for unknown subtopic: ${subtopicId}`);
  practice.set(topicId, entry);
}
const provenance = { kind: 'original', source_url: null, source_author: 'Franco', license_id: 'original', attribution_text: 'Original Franco subtopic lesson.' };
for (const filename of (await readdir(directory)).filter(name => name.endsWith('.lessons.json'))) {
  const packs = JSON.parse(await readFile(new URL(filename, directory), 'utf8'));
  for (const pack of packs) {
    const topic = topics.find(row => row.topic_id === pack.topic_id);
    const enrichment = enrichments.get(pack.level);
    const topicEnrichment = enrichment?.topics[pack.topic_id];
    if (enrichment && !topicEnrichment) throw new Error(`No enrichment for ${pack.topic_id}`);
    const rows = authored.get(pack.topic_id);
    if (!topic || rows?.length !== topic.subtopics.length) throw new Error(`Incomplete subtopic source: ${pack.topic_id}`);
    // Textbook-bearing packs advance additional versions so a rewritten pack
    // can replace an already-seeded pilot at the same version: +2 for the
    // textbook, +1 more for the FRA-344 review-finding fixes (generated
    // questions and lesson text), so the seed re-queues the fixed packs.
    const version = (topicEnrichment ? enrichment.version : 3) + (topic.subtopics.some(subtopic => textbooks.has(subtopic.subtopic_id)) ? 3 : 0) + (practice.has(pack.topic_id) ? 1 : 0);
    // FRA-326: authored practice adds one more, so a topic that gains it after
    // its textbook was seeded re-enters review.
    pack.version = version;
    pack.review_status = 'generated';
    pack.subtopic_lessons = Object.fromEntries(topic.subtopics.map((subtopic, index) => {
      const [rule, french, english] = rows[index];
      const id = subtopic.subtopic_id;
      const feedback = { rule, error: 'Check the spelling and word order.', remediation: 'Compare your answer with the French example, then try again.' };
      const question = (suffix, prompt, answers, choices) => ({ id: `${id}-${suffix}`, prompt, ...(choices ? { choices } : {}), correct_answers: answers, feedback, provenance });
      const otherRows = rows.filter((_, i) => i !== index);
      const choices = (correct, distractors) => [...new Set([correct, ...distractors])].slice(0, 3).map((text, i) => ({ id: String(i), text }));
      const tokens = french.split(/\s+/).map(token => token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).filter(Boolean);
      const last = tokens.at(-1);
      const lesson = {
        topic_id: pack.topic_id, subtopic_id: id, level: pack.level,
        outcome: `I can recognise and use ${subtopic.title.toLowerCase()} in French.`,
        explanation: rule,
        ...(textbooks.has(id) ? { textbook: textbooks.get(id) } : {}),
        example_items: [{ french, english, provenance }],
        recognition: [
          question('meaning', `What does this mean? ${french}`, ['0'], choices(english, otherRows.map(row => row[2]))),
          question('order', `Which French wording matches: ${english}`, ['0'], choices(french, [tokens.toReversed().join(' '), [...tokens.slice(1), tokens[0]].join(' ')])),
        ],
        // FRA-344: one keyed answer only. A free translation ("write") had
        // several correct answers (he/she, tu/vous, synonyms) and repeated the
        // mastery build, so it is gone; the blank names its first letter and
        // length, which rules out synonyms and gender variants. The generated
        // "which statement explains" question is gone too: its distractors
        // were true rules from sibling lessons.
        guided_production: [
          question('complete', `Complete the missing word (${[...last].filter(char => /\p{L}/u.test(char)).length} letters, starts with “${last[0]}”): ${tokens.slice(0, -1).join(' ')} ___. Meaning: ${english}`, [last]),
        ],
        reading: { french, english, prompt: 'Try to understand the passage. Translate if you need a hand.', provenance },
        realistic_use: {
          prompt: `Write a short situation using ${subtopic.title.toLowerCase()}.`,
          rubric: ['Make the intended meaning clear.', 'Use the lesson pattern appropriately.'],
          model: french, model_translation: english,
        },
        feedback,
        mastery: [question('build', `Build the French sentence: ${english} Word bank: ${tokens.toReversed().join(' / ')}`, [french])],
        review_status: 'generated', version, review_due_policy: pack.review_due_policy,
      };
      const authored = practice.get(pack.topic_id)?.lessons?.[id];
      // Enrichment first: it rebuilds the reading and mastery bank from the
      // generated lesson, so authored practice applied before it would be
      // overwritten (a bank for the generated answer, the authored reading
      // discarded). Authored practice wins where a topic has both.
      const enriched = topicEnrichment ? enrichLesson(lesson, topicEnrichment.subtopics?.[id], tokens, version) : lesson;
      return [id, authored ? applyPractice(enriched, authored, provenance) : enriched];
    }));
    // The topic overview remains available in editorial review, with honest typing instructions.
    for (const section of ['guided_production', 'mastery']) for (const question of pack[section]) {
      question.prompt = question.prompt.replace(/ Use the wording from the example, including accents and punctuation\./g, ' Use the expressions from the lesson.').replace(/, keeping accents and punctuation/g, '');
    }
    pack.reading.prompt = 'Try to understand the passage. Translate if you need a hand.';
    // Enrichment before the authored topic quiz and common mistakes, for the
    // same reason as the lessons above: enrichPack rebuilds the mastery banks
    // (and expects enrichment distractors for the generated question IDs) and
    // sets common_mistakes, so authored fields applied first would be lost.
    if (topicEnrichment) Object.assign(pack, enrichPack(pack, topicEnrichment, version));
    // Authored common mistakes feed Watch out in every lesson of the topic.
    const mistakes = practice.get(pack.topic_id)?.common_mistakes;
    if (mistakes) pack.common_mistakes = mistakes;
    // The topic quiz replaces the topic pack's own generated questions.
    const quiz = practice.get(pack.topic_id)?.topic_quiz;
    if (quiz) Object.assign(pack, applyTopicQuiz(pack, quiz, provenance));
  }
  const serialized = `${JSON.stringify(packs, null, 2)}\n`;
  if (process.argv.includes('--check')) {
    if (serialized !== await readFile(new URL(filename, directory), 'utf8')) throw new Error(`Stale authored output: ${filename}`);
  } else await writeFile(new URL(filename, directory), serialized);
}
console.log(`Built ${topics.reduce((sum, topic) => sum + topic.subtopics.length, 0)} focused subtopic lessons across ${topics.length} topics. Packs remain generated for editorial review.`);
