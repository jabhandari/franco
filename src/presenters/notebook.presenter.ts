import type { JsonValue } from '../api/client';
import type { DiaryEntry, TranslationResult } from '../types';
import { frenchText } from './language-tools.presenter';

// FRA-263: the notebook lives on the server. These helpers read the old
// browser copy (imported once), merge server rows into the list the
// language tools show, and split an import into request-sized batches.

/** The most entries one POST /api/me/notebook takes (server/notebook.js MAX_BATCH). */
export const NOTEBOOK_BATCH = 500;

/** An entry to save: a live save (the server stamps it) or an import that keeps its date. */
export type NotebookEntryInput = TranslationResult & { saved_at?: string };

const language = (value: JsonValue | undefined) => value === 'fr' || value === 'en';

export function isDiaryEntry(value: JsonValue): value is DiaryEntry {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value)
    && typeof value.id === 'string' && typeof value.saved_at === 'string'
    && typeof value.text === 'string' && typeof value.translation === 'string'
    && language(value.source) && language(value.target));
}

/** The entries in a browser's old local notebook (`franco_diary_<userId>`); unreadable data reads as none. */
export function localNotebook(raw: string | null): DiaryEntry[] {
  if (!raw) return [];
  try {
    const parsed: JsonValue = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isDiaryEntry) : [];
  } catch {
    return [];
  }
}

/** One key per phrase and direction, as the server's unique index has it. */
export function notebookKey(entry: Pick<TranslationResult, 'text' | 'source'>): string {
  return `${entry.source}:${entry.text.toLocaleLowerCase()}`;
}

/** `incoming` rows replace rows for the same phrase; newest first. */
export function mergeNotebook(current: readonly DiaryEntry[], incoming: readonly DiaryEntry[]): DiaryEntry[] {
  const byKey = new Map<string, DiaryEntry>();
  for (const entry of current) byKey.set(notebookKey(entry), entry);
  for (const entry of incoming) byKey.set(notebookKey(entry), entry);
  return [...byKey.values()].sort((a, b) => b.saved_at.localeCompare(a.saved_at) || a.id.localeCompare(b.id));
}

/** A local notebook as import requests: dates kept, local ids dropped, at most NOTEBOOK_BATCH per request. */
export function importBatches(entries: readonly DiaryEntry[]): NotebookEntryInput[][] {
  const inputs: NotebookEntryInput[] = entries.map(entry => ({
    text: entry.text, translation: entry.translation, source: entry.source, target: entry.target, saved_at: entry.saved_at,
  }));
  const batches: NotebookEntryInput[][] = [];
  for (let start = 0; start < inputs.length; start += NOTEBOOK_BATCH) batches.push(inputs.slice(start, start + NOTEBOOK_BATCH));
  return batches;
}

/** Notebook rows for the Library (FRA-264): the French side as the term, whichever way it was translated. */
export function notebookGlossItems(entries: readonly DiaryEntry[]): { id: string; term: string; gloss: string }[] {
  return entries.map(entry => ({ id: entry.id, term: frenchText(entry), gloss: entry.source === 'fr' ? entry.translation : entry.text }));
}
