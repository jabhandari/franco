import React from 'react';
import { apiGet } from '../api/client';
import type { ContentItemsResponse, ContentReviewQueueItem } from '../api/client';
import type { SkillId, CefrLevel, PracticeFilterId } from '../types';
import { itemBelongsToSkill, practiceItemsUrl, PRACTICE_PAGE_SIZE, practiceFilterTypes } from '../presenters/learn.presenter';
import { getErrorMessage } from '../presenters/format.presenter';

type InventoryState = {
  key?: string;
  items: ContentReviewQueueItem[];
  total: number;
  page: number;
  loading: boolean;
  loadingPage: boolean;
  error: string;
  pageError: string;
  slow:boolean;
};

const empty = (): InventoryState => ({ items: [], total: 0, page: 0, loading: false, loadingPage: false, error: '', pageError: '', slow:false });

const NO_FILTERS: PracticeFilterId[] = [];

export function usePracticeInventory(skill: SkillId, level: CefrLevel, enabled: boolean, token?: string | null, filters: PracticeFilterId[] = NO_FILTERS) {
  const [revision,setRevision]=React.useState(0);
  const retry=React.useCallback(()=>setRevision(value=>value+1),[]);
  const failedPage=React.useRef<number|null>(null);
  const [state, setState] = React.useState<InventoryState>(empty);
  const inFlight = React.useRef<number | null>(null);
  const generation = React.useRef(0);
  const requestSequence = React.useRef(0);
  const key = `${skill}:${level}:${filters.join(',')}`;
  // FRA-224: null = no filter (skill's full types); [] = no type in the
  // selected subtypes belongs to this skill, so the items request is
  // skipped entirely — an empty types param would mean "no filter" on
  // the server and return everything.
  const filterTypes = practiceFilterTypes(filters, skill);

  React.useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setState({ ...empty(), key, loading: true });
    const slow=setTimeout(()=>{if(!cancelled)setState(current=>({...current,slow:true}));},10000);
    const timeout=setTimeout(()=>{cancelled=true;setState(current=>({...current,loading:false,error:'This is taking too long. Please retry.',slow:false}));clearTimeout(slow);},30000);
    const itemsRequest = filterTypes !== null && filterTypes.length === 0
      ? Promise.resolve({ items: [], total: 0 })
      : apiGet<ContentItemsResponse>(practiceItemsUrl(skill, level, 0, PRACTICE_PAGE_SIZE, filterTypes), token);
    itemsRequest.then((page) => {
      if (!cancelled) setState({ key, items: page.items.filter((item) => itemBelongsToSkill(item.type, skill)),
        total: page.total, page: 0, loading: false, loadingPage: false, error: '', pageError: '', slow:false });
    }).catch((error) => {
      if (!cancelled) setState({ ...empty(), key, error: error instanceof Error ? getErrorMessage(error) : 'Could not load content. Please retry.' });
    }).finally(()=>{clearTimeout(slow);clearTimeout(timeout);});
    return () => {
      clearTimeout(slow);clearTimeout(timeout);
      cancelled = true;
      generation.current += 1;
      // A page request from this run is stale once the inventory reloads:
      // drop its lock so returning to the same filters does not stay
      // blocked on a request whose result will be discarded.
      inFlight.current = null;
    };
  }, [enabled, key, skill, level, token, filters, revision]);

  async function goToPage(target: number) {
    const pageCount = Math.max(1, Math.ceil(state.total / PRACTICE_PAGE_SIZE));
    if (!enabled || state.key !== key || state.loading || state.loadingPage || target < 0 || target >= pageCount || target === state.page || inFlight.current !== null) return;
    failedPage.current=target;
    const requestId = ++requestSequence.current;
    inFlight.current = requestId;
    const requestGeneration = generation.current;
    setState((current) => current.key === key ? { ...current, loadingPage: true, pageError: '' } : current);
    let timer:ReturnType<typeof setTimeout>|undefined;
    const slow=setTimeout(()=>{if(generation.current===requestGeneration)setState(current=>({...current,slow:true}));},10000);
    try {
      const page = await Promise.race([new Promise<ContentItemsResponse>((resolve,reject)=>{timer=setTimeout(()=>reject(new Error('This is taking too long. Please retry.')),30000);}), apiGet<ContentItemsResponse>(practiceItemsUrl(skill, level, target * PRACTICE_PAGE_SIZE, PRACTICE_PAGE_SIZE, filterTypes), token)]);
      if (!page.items.length && target * PRACTICE_PAGE_SIZE < page.total) throw new Error('The exercise inventory changed while loading. Please try again.');
      if (generation.current !== requestGeneration) return;
      setState((current) => current.key === key
        ? { ...current, items: page.items.filter((item) => itemBelongsToSkill(item.type, skill)),
          total: page.total, page: target, loadingPage: false, pageError: '', slow:false } : current);
    } catch (error) {
      if (generation.current !== requestGeneration) return;
      setState((current) => current.key === key ? { ...current, loadingPage: false, slow:false, pageError: error instanceof Error ? getErrorMessage(error) : 'Could not load this page. Please retry.' } : current);
    } finally {
      clearTimeout(timer);clearTimeout(slow);
      if (inFlight.current === requestId) inFlight.current = null;
    }
  }

  const current = enabled && state.key !== key ? { ...empty(), loading: true } : state;
  return { ...current, pageCount: Math.max(1, Math.ceil(current.total / PRACTICE_PAGE_SIZE)), goToPage, retry, retryPage:()=>{if(failedPage.current!==null)void goToPage(failedPage.current);} };
}
