import type {CefrLevel, StoryStop} from '../types';

// FRA-264: the Library's stories. Every story has six questions.
export const STORY_QUESTIONS = 6;
const QUESTIONS = STORY_QUESTIONS;
const LEVEL_ORDER: CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export type StoryLevelFilter = 'all' | 'A1' | 'A2' | 'B1' | 'B2' | 'C';

/** The Library's level filter; C1 and C2 share a chip. */
export const STORY_LEVEL_FILTERS: readonly {value: StoryLevelFilter; label: string}[] = [
  {value: 'all', label: 'All'},
  {value: 'A1', label: 'A1'},
  {value: 'A2', label: 'A2'},
  {value: 'B1', label: 'B1'},
  {value: 'B2', label: 'B2'},
  {value: 'C', label: 'C1–C2'},
];

/** Stories at the filter's level, in reading order. */
export function storiesAtLevel(stories: readonly StoryStop[], filter: StoryLevelFilter): StoryStop[] {
  const sorted = [...stories].sort((a, b) => a.order_index - b.order_index);
  if (filter === 'all') return sorted;
  if (filter === 'C') return sorted.filter(s => s.level === 'C1' || s.level === 'C2');
  return sorted.filter(s => s.level === filter);
}

/** One chapter per level: A1 is chapter 1, C2 chapter 6. */
export function storyChapter(level: CefrLevel): number {
  return LEVEL_ORDER.indexOf(level) + 1;
}

/** The line under a story card: how far its questions got. */
export function storyCardMeta(stop: StoryStop): string {
  if (stop.state === 'completed') return `All ${QUESTIONS} questions answered`;
  if (stop.answered) return `${stop.answered} of ${QUESTIONS} answered`;
  return `${QUESTIONS} questions`;
}

/** The first unfinished story in reading order, or null when all are done. */
export function nextStory(stories: readonly StoryStop[]): StoryStop | null {
  return [...stories].sort((a, b) => a.order_index - b.order_index).find(s => s.state !== 'completed') ?? null;
}

export type ContinueReading = {
  stop: StoryStop;
  eyebrow: string;
  meta: string;
  action: string;
  progress?: {value: number; label: string};
};

/**
 * The story to resume at the top of the Library: one with questions
 * started, else the next unread one. Null once every story is done.
 */
export function continueReading(stories: readonly StoryStop[]): ContinueReading | null {
  const sorted = [...stories].sort((a, b) => a.order_index - b.order_index);
  const started = sorted.find(s => s.state !== 'completed' && s.answered > 0);
  const stop = started ?? nextStory(sorted);
  if (!stop) return null;
  const meta = `Chapter ${storyChapter(stop.level)} · ${stop.level} · ${QUESTIONS} questions`;
  if (!started) return {stop, eyebrow: 'Up next', meta, action: 'Start reading'};
  return {
    stop,
    eyebrow: 'Continue reading',
    meta,
    action: 'Finish the questions',
    progress: {value: Math.round((stop.answered / QUESTIONS) * 100), label: `Questions: ${stop.answered} of ${QUESTIONS} answered`},
  };
}
