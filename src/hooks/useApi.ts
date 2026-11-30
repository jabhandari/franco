import React from 'react';
import { apiGet } from '../api/client.js';
import { getErrorMessage } from '../presenters/format.presenter.js';
import type { ApiResourceState } from '../types';
export type { ApiResourceState } from '../types';

type Snapshot<T> = Pick<ApiResourceState<T>, 'data' | 'status' | 'error' | 'slow'> & {
  path: string;
  token?: string | null;
};

// Collection endpoints wrap their arrays. A successful response with an empty
// collection is distinct from both a pending request and a failed request.
function isEmpty<T>(data: T): boolean {
  if (data === null) return true;
  if (Array.isArray(data)) return data.length === 0;
  if (typeof data !== 'object') return false;
  if ('items' in data && Array.isArray(data.items)) return data.items.length === 0;
  if ('concepts' in data && Array.isArray(data.concepts)) return data.concepts.length === 0;
  if ('words' in data && Array.isArray(data.words)) return data.words.length === 0;
  if ('subtopics' in data && Array.isArray(data.subtopics)) return data.subtopics.length === 0;
  if ('lesson' in data) return data.lesson === null;
  return false;
}

export function useApiResource<T>(path: string, token?: string | null, initialData: T | null = null): ApiResourceState<T> {
  const [revision, setRevision] = React.useState(0);
  const refetch = React.useCallback(() => setRevision(value => value + 1), []);
  const [state, setState] = React.useState<Snapshot<T>>({
    path, token, data: initialData,
    status: initialData === null ? 'loading' : 'refreshing', error: '', slow: false,
  });

  React.useEffect(() => {
    if (!token && path.startsWith('/api/me')) {
      setState({ path, token, data: null, status: 'idle', error: '', slow: false });
      return;
    }
    let active = true;
    setState(previous => {
      const data = previous.token === token ? previous.data : null;
      return { path, token, data, status: data === null ? 'loading' : 'refreshing', error: '', slow: false };
    });
    const slow = setTimeout(() => {
      if (active) setState(previous => ({ ...previous, slow: true }));
    }, 10_000);
    const timeout = setTimeout(() => {
      active = false;
      setState(previous => ({ ...previous, status: 'error', error: 'This is taking too long. Please retry.', slow: false }));
      clearTimeout(slow);
    }, 30_000);

    apiGet<T>(path, token).then(data => {
      if (active) setState({ path, token, data, status: isEmpty(data) ? 'success-empty' : 'success-data', error: '', slow: false });
    }).catch(error => {
      if (active) setState(previous => ({ ...previous, status: 'error', error: error instanceof Error ? getErrorMessage(error) : 'Could not load content. Please retry.', slow: false }));
    }).finally(() => { clearTimeout(slow); clearTimeout(timeout); });

    // Every effect owns its response and timers. Cleanup invalidates even a
    // request that resolves after a path change, retry, timeout or unmount.
    return () => { active = false; clearTimeout(slow); clearTimeout(timeout); };
  }, [path, token, revision]);

  // Do not expose another identity's data, even in the render before cleanup.
  const sameToken = state.token === token;
  const changing = state.path !== path || !sameToken;
  const data = sameToken ? state.data : null;
  const status = changing ? (data === null ? 'loading' : 'refreshing') : state.status;
  return { data, status, loading: status === 'loading', refreshing: status === 'refreshing',
    error: changing ? '' : state.error, slow: changing ? false : state.slow, retry: refetch, refetch };
}
