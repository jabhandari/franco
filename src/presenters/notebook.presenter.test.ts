import assert from 'node:assert/strict';
import { NOTEBOOK_BATCH, importBatches, isDiaryEntry, localNotebook, mergeNotebook, notebookGlossItems, notebookKey } from './notebook.presenter';
import type { DiaryEntry } from '../types';

const entry = (id: string, text: string, savedAt: string, extra: Partial<DiaryEntry> = {}): DiaryEntry => ({
  id, text, translation: `${text} (en)`, source: 'fr', target: 'en', saved_at: savedAt, ...extra,
});
const bonjour = entry('a', 'bonjour', '2026-11-02T10:00:00.000Z');
const merci = entry('b', 'merci', '2026-11-01T10:00:00.000Z');

// The old local copy: valid rows only, anything unreadable reads as empty.
assert.deepEqual(localNotebook(null), []);
assert.deepEqual(localNotebook('not json'), []);
assert.deepEqual(localNotebook('{"text":"bonjour"}'), []);
assert.deepEqual(localNotebook(JSON.stringify([bonjour, { ...merci, source: 'de' }, 7, null, merci])), [bonjour, merci]);
assert.equal(isDiaryEntry({ ...bonjour, saved_at: 3 }), false);

// One key per phrase and direction, ignoring letter case.
assert.equal(notebookKey({ text: 'Bonjour', source: 'fr' }), notebookKey(bonjour));
assert.notEqual(notebookKey({ text: 'bonjour', source: 'en' }), notebookKey(bonjour));

// Merging: a server row replaces the same phrase (any case), newest first.
const resaved = entry('server-1', 'BONJOUR', '2026-12-08T09:00:00.000Z', { translation: 'hi' });
assert.deepEqual(mergeNotebook([bonjour, merci], [resaved]), [resaved, merci]);
assert.deepEqual(mergeNotebook([], [merci, bonjour]).map(row => row.id), ['a', 'b']);
assert.deepEqual(mergeNotebook([bonjour], []), [bonjour]);

// Import batches keep dates, drop local ids, and split at the server's limit.
assert.deepEqual(importBatches([]), []);
assert.deepEqual(importBatches([bonjour]), [[{ text: 'bonjour', translation: 'bonjour (en)', source: 'fr', target: 'en', saved_at: bonjour.saved_at }]]);
const many = Array.from({ length: NOTEBOOK_BATCH + 2 }, (_, index) => entry(`l${index}`, `mot ${index}`, bonjour.saved_at));
assert.deepEqual(importBatches(many).map(batch => batch.length), [NOTEBOOK_BATCH, 2]);

// Library rows: the French side is the term, whichever way it was translated.
assert.deepEqual(notebookGlossItems([bonjour, { ...merci, source: 'en', target: 'fr', text: 'thanks', translation: 'merci' }]), [
  { id: 'a', term: 'bonjour', gloss: 'bonjour (en)' },
  { id: 'b', term: 'merci', gloss: 'thanks' },
]);

console.log('notebook.presenter: ok (local import, keys, merge, batches, Library rows)');
