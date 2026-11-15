import React from 'react';
import { apiGet } from '../api/client';
import type { ContentItemsResponse, ContentReviewQueueItem, ExamQuestion, ExamQuestionsResponse } from '../api/client';
import type { SkillId, CefrLevel, PracticeFilterId } from '../types';
import { itemBelongsToSkill, practiceItemsUrl, PRACTICE_PAGE_SIZE, practiceFilterTypes } from '../presenters/learn.presenter';
import { getErrorMessage } from '../presenters/format.presenter';
import { EXAM_SKILLS } from '../../shared/learning-skills';

type InventoryState = {
  key?: string;
  items: ContentReviewQueueItem[];
  questions: ExamQuestion[];
  total: number;
  page: number;
  loading: boolean;
  loadingPage: boolean;
  error: string;
  pageError: string;
};

const empty = (): InventoryState => ({ items: [], questions: [], total: 0, page: 0, loading: false, loadingPage: false, error: '', pageError: '' });

const NO_FILTERS: PracticeFilterId[] = [];

export function usePracticeInventory(skill: SkillId, level: CefrLevel, enabled: boolean, token?: string | null, filters: PracticeFilterId[] = NO_FILTERS) {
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
    const itemsRequest = filterTypes !== null && filterTypes.length === 0
      ? Promise.resolve({ items: [], total: 0 })
      : apiGet<ContentItemsResponse>(practiceItemsUrl(skill, level, 0, PRACTICE_PAGE_SIZE, filterTypes), token);
    Promise.all([
      itemsRequest,
      apiGet<ExamQuestionsResponse>(`/api/exam/questions?section=${level}`, token),
    ]).then(([page, exam]) => {
      const questions = exam.questions.filter((question) => EXAM_SKILLS[question.skill.trim().toLowerCase()] === skill);
      if (!cancelled) setState({ key, items: page.items.filter((item) => itemBelongsToSkill(item.type, skill)),
        questions, total: page.total, page: 0, loading: false, loadingPage: false, error: '', pageError: '' });
    }).catch((error) => {
      if (!cancelled) setState({ ...empty(), key, error: getErrorMessage(error) });
    });
    return () => {
      cancelled = true;
      generation.current += 1;
      // A page request from this run is stale once the inventory reloads:
      // drop its lock so returning to the same filters does not stay
      // blocked on a request whose result will be discarded.
      inFlight.current = null;
    };
  }, [enabled, key, skill, level, token, filters]);

  async function goToPage(target: number) {
    const pageCount = Math.max(1, Math.ceil(state.total / PRACTICE_PAGE_SIZE));
    if (!enabled || state.key !== key || state.loading || state.loadingPage || target < 0 || target >= pageCount || target === state.page || inFlight.current !== null) return;
    const requestId = ++requestSequence.current;
    inFlight.current = requestId;
    const requestGeneration = generation.current;
    setState((current) => current.key === key ? { ...current, loadingPage: true, pageError: '' } : current);
    try {
      const page = await apiGet<ContentItemsResponse>(practiceItemsUrl(skill, level, target * PRACTICE_PAGE_SIZE, PRACTICE_PAGE_SIZE, filterTypes), token);
      if (!page.items.length && target * PRACTICE_PAGE_SIZE < page.total) throw new Error('The exercise inventory changed while loading. Please try again.');
      if (generation.current !== requestGeneration) return;
      setState((current) => current.key === key
        ? { ...current, items: page.items.filter((item) => itemBelongsToSkill(item.type, skill)),
          total: page.total, page: target, loadingPage: false, pageError: '' } : current);
    } catch (error) {
      if (generation.current !== requestGeneration) return;
      setState((current) => current.key === key ? { ...current, loadingPage: false, pageError: getErrorMessage(error) } : current);
    } finally {
      if (inFlight.current === requestId) inFlight.current = null;
    }
  }

  const current = enabled && state.key !== key ? { ...empty(), loading: true } : state;
  return { ...current, pageCount: Math.max(1, Math.ceil(current.total / PRACTICE_PAGE_SIZE)), goToPage };
}
