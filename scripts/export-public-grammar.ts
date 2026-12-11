// FRA-280: snapshot reviewed grammar lessons for the static public pages.
//
//   npx tsx scripts/export-public-grammar.ts <api-base-url>
//
// Reads GET <api>/api/content/v1/concepts, the public endpoint that serves a
// topic's lesson only once it is published through the review flow, and writes
// src/content/public-grammar.ts. Run it after publishing lessons, commit the
// diff, and the next build publishes the pages that pass the content gate.
// This is a content operation: it reads public data and writes one file.
import { readFile, writeFile } from 'node:fs/promises';
import { grammarLevels, grammarTopicErrors } from '../src/presenters/grammar-page.presenter';
import type { GrammarTopic } from '../src/presenters/grammar-page.presenter';
import { grammarSnapshot } from '../src/content/public-grammar';
import { carryDates, snapshotModule, topicFromPack } from './public-grammar';
import { isObject, parseJson } from './seo-audit';
import type { JsonObject } from './seo-audit';

const base = (process.argv[2] || '').replace(/\/+$/, '');
if (!/^https?:\/\//.test(base)) {
  console.error('Usage: npx tsx scripts/export-public-grammar.ts <api-base-url>');
  process.exit(2);
}
const response = await fetch(`${base}/api/content/v1/concepts`);
if (!response.ok) throw new Error(`GET /api/content/v1/concepts: HTTP ${response.status}`);
const body = parseJson(await response.text());
const concepts = isObject(body) && Array.isArray(body.concepts) ? body.concepts.filter(isObject) : [];
const text = (value: JsonObject[string]) => typeof value === 'string' ? value : '';
const today = new Date().toISOString().slice(0, 10);

const topics: GrammarTopic[] = [];
for (const level of grammarLevels) {
  const levelConcepts = concepts
    .filter(concept => new RegExp(`^${level}-\\d{2}$`).test(text(concept.slug)))
    .sort((a, b) => Number(a.list_order) - Number(b.list_order));
  levelConcepts.forEach((concept, index) => {
    const metadata = isObject(concept.metadata) ? concept.metadata : {};
    // Drafts come back as stubs without a lesson; only reviewed, published lessons are exported.
    if (metadata.stub !== false || metadata.review_status !== 'published' || !isObject(metadata.lesson)) return;
    const subtopics = Array.isArray(metadata.subtopics) ? metadata.subtopics.filter(isObject).map(subtopic => ({ id: text(subtopic.subtopic_id), title: text(subtopic.title) })) : [];
    const topic = topicFromPack(metadata.lesson, { title: text(concept.title), position: index + 1, of: levelConcepts.length, subtopics }, today);
    if (topic) topics.push(topic);
  });
}
const snapshot = { topics: carryDates(topics, grammarSnapshot, today) };
const target = new URL('../src/content/public-grammar.ts', import.meta.url);
const before = await readFile(target, 'utf8');
const after = snapshotModule(snapshot);
await writeFile(target, after);
for (const topic of snapshot.topics) {
  const errors = grammarTopicErrors(topic);
  console.log(`${topic.topicId} ${topic.title}: ${errors.length ? `not published (${errors.join('; ')})` : 'published'}`);
}
console.log(`${snapshot.topics.length} reviewed topic(s) exported; ${before === after ? 'no change' : 'src/content/public-grammar.ts updated'}.`);
