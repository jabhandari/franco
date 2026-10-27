export type RaceSaveState = { saving: boolean; pending: boolean; error: string | null };

// Keep the most recent complete ruleset while one request is in flight. The
// server accepts a whole config, so parallel PATCHes could apply out of order.
export function createRaceConfigSaver<T>(persist: (draft: T) => Promise<void>, onState: (state: RaceSaveState) => void) {
  let queued: T | null = null;
  let active: Promise<void> | null = null;
  let saving = false;
  let error: string | null = null;
  const state = (): RaceSaveState => ({ saving, pending: queued !== null, error });
  const emit = () => onState(state());

  function flush(): Promise<void> {
    if (active) return active;
    const task = (async () => {
      while (queued !== null) {
        const draft = queued;
        queued = null;
        saving = true;
        emit();
        try {
          await persist(draft);
          error = null;
        } catch (caught) {
          queued ??= draft;
          error = caught instanceof Error ? caught.message : 'Could not save race rules.';
          break;
        }
      }
      saving = false;
      emit();
    })();
    active = task;
    void task.finally(() => { if (active === task) active = null; });
    return task;
  }

  return {
    enqueue(draft: T): Promise<void> {
      queued = draft;
      error = null;
      emit();
      return flush();
    },
    retry(): Promise<void> { return flush(); },
    state,
  };
}

export function canStartWithSavedRules(playerCount: number, rulesMatch: boolean, state: RaceSaveState): boolean {
  return playerCount >= 2 && playerCount <= 5 && rulesMatch && !state.saving && !state.pending && !state.error;
}
