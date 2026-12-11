import React from 'react';
import { ApiError, apiGet, apiPost, apiRequest, type NotebookDeleteResponse, type NotebookResponse } from '../api/client';
import { importBatches, localNotebook, mergeNotebook, notebookKey } from '../presenters/notebook.presenter';
import type { DiaryEntry, TranslationResult } from '../types';

function readLocal(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function writeLocal(key: string, rows: readonly DiaryEntry[]): void {
  try {
    if (rows.length) localStorage.setItem(key, JSON.stringify(rows));
    else localStorage.removeItem(key);
  } catch { /* storage unavailable: the entry returns on the next visit */ }
}
function clearLocal(key: string): void {
  // The import is idempotent, so a key that cannot be cleared only means the
  // next visit sends the same entries again, harmlessly.
  try { localStorage.removeItem(key); } catch { /* storage unavailable */ }
}

// FRA-263: the notebook lives on the server (/api/me/notebook), so it follows
// the learner across devices. A browser's notebook from before is uploaded
// once, then its local key is cleared; until that upload succeeds its
// entries stay listed and each sync retries it. `sync` runs on mount and when
// the notebook opens, so changes from other devices show up.
//
// Requests run one at a time, in order: a removal made while the import is
// uploading waits for it, then deletes the stored copy (found by phrase), so
// the import cannot bring a removed phrase back.
const SYNC_ERROR = 'Your notebook could not sync. Phrases saved on this device will upload next time.';
const LOAD_ERROR = 'Your notebook could not be loaded. Check your connection and try again.';

export type Notebook = {
  entries: DiaryEntry[];
  error: string;
  // False until the first sync has finished (or failed): until then an empty
  // list means "not known yet", not "nothing saved".
  loaded: boolean;
  save: (result: TranslationResult) => Promise<boolean>;
  remove: (id: string) => Promise<void>;
  refresh: () => Promise<void>;
};

function useNotebook(userId: string, token: string | null): Notebook {
  const key = `franco_diary_${userId}`;
  // The old local notebook, until it has been uploaded, and its ids (never server ids).
  const pending = React.useRef<DiaryEntry[] | null>(null);
  const localIds = React.useRef<ReadonlySet<string>>(new Set());
  if (pending.current === null) {
    pending.current = localNotebook(readLocal(key));
    localIds.current = new Set(pending.current.map(row => row.id));
  }
  // Every row this device knows; `entries` leaves out phrases being removed.
  const rows = React.useRef<DiaryEntry[]>(pending.current);
  const removing = React.useRef(new Set<string>());
  const [entries, setEntries] = React.useState<DiaryEntry[]>(rows.current);
  const [error, setError] = React.useState('');
  const [loaded, setLoaded] = React.useState(false);
  const queue = React.useRef<Promise<void>>(Promise.resolve());

  const commit = React.useCallback((next: DiaryEntry[]) => {
    rows.current = next;
    setEntries(next.filter(row => !removing.current.has(notebookKey(row))));
  }, []);
  const enqueue = React.useCallback(<T>(work: () => Promise<T>): Promise<T> => {
    const run = queue.current.then(work);
    queue.current = run.then(() => undefined, () => undefined);
    return run;
  }, []);

  const sync = React.useCallback(() => enqueue(async (): Promise<void> => {
    if (!token) { setLoaded(true); return; }
    let uploadFailed = false;
    const local = pending.current ?? [];
    if (local.length) {
      try {
        const stored: DiaryEntry[] = [];
        for (const batch of importBatches(local)) {
          stored.push(...(await apiPost<NotebookResponse>('/api/me/notebook', { entries: batch }, token)).entries);
        }
        pending.current = [];
        clearLocal(key);
        commit(mergeNotebook(rows.current, stored));
      } catch {
        uploadFailed = true;
      }
    }
    try {
      const server = await apiGet<NotebookResponse>('/api/me/notebook', token);
      commit(mergeNotebook(pending.current ?? [], server.entries));
      setError(uploadFailed ? SYNC_ERROR : '');
    } catch {
      setError(uploadFailed ? SYNC_ERROR : LOAD_ERROR);
    }
    setLoaded(true);
  }), [commit, enqueue, key, token]);

  React.useEffect(() => { void sync(); }, [sync]);

  function save(result: TranslationResult): Promise<boolean> {
    if (!token) return Promise.resolve(false);
    return enqueue(async () => {
      try {
        const saved = await apiPost<NotebookResponse>('/api/me/notebook', { entries: [result] }, token);
        commit(mergeNotebook(rows.current, saved.entries));
        setError('');
        return true;
      } catch {
        setError('Your notebook could not be saved. Check your connection and try again.');
        return false;
      }
    });
  }

  function remove(id: string): Promise<void> {
    const entry = rows.current.find(row => row.id === id);
    if (!entry) return Promise.resolve();
    const phrase = notebookKey(entry);
    removing.current.add(phrase);
    commit(rows.current);
    return enqueue(async () => {
      const finish = (gone: boolean) => {
        removing.current.delete(phrase);
        commit(gone ? rows.current.filter(row => notebookKey(row) !== phrase) : rows.current);
      };
      // Not uploaded yet: drop it from this browser's copy.
      const local = pending.current ?? [];
      if (local.some(row => notebookKey(row) === phrase)) {
        pending.current = local.filter(row => notebookKey(row) !== phrase);
        writeLocal(key, pending.current);
      }
      // The stored copy, if the server has one.
      const stored = rows.current.find(row => notebookKey(row) === phrase && !localIds.current.has(row.id));
      if (!stored || !token) { finish(true); return; }
      try {
        await apiRequest<NotebookDeleteResponse>(`/api/me/notebook/${encodeURIComponent(stored.id)}`, 'DELETE', undefined, token);
        setError('');
        finish(true);
      } catch (failure) {
        // Already gone (removed on another device).
        if (failure instanceof ApiError && failure.status === 404) { finish(true); return; }
        finish(false);
        setError('That entry could not be removed. Please try again.');
      }
    });
  }

  return { entries, error, loaded, save, remove, refresh: sync };
}

// One notebook per signed-in learner (FRA-264): the language tools and the
// Library read the same entries, so a save or removal in one shows in the
// other, and the old local copy is imported once.
const NotebookContext = React.createContext<Notebook | null>(null);

export function NotebookProvider({ userId, token, children }: { userId: string; token: string | null; children?: React.ReactNode; key?: React.Key }) {
  const notebook = useNotebook(userId, token);
  return React.createElement(NotebookContext.Provider, { value: notebook }, children);
}

export function useSharedNotebook(): Notebook {
  const notebook = React.useContext(NotebookContext);
  if (!notebook) throw new Error('useSharedNotebook needs a NotebookProvider above it.');
  return notebook;
}
