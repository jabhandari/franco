// FRA-257: the level checkpoint's copy and states, for My path's offer, the
// runner and the results. Pure: the server picks, grades and scores.
import type { CheckpointAnswer, CheckpointItem, CheckpointResult, CheckpointResultTopic, CheckpointStart, LearnTopicCard } from '../types';
import { lessonTitle, type ProgressState } from './path.presenter';

export type CheckpointRowState = 'skipped' | 'done' | 'next' | 'todo';
export type CheckpointRow = { id: string; title: string; state: CheckpointRowState; stateLabel: string };
export type CheckpointScore = { label: string; value: string; note: string };
export type CheckpointResultView = {
  eyebrow: string;
  title: string;
  line: string;
  scores: CheckpointScore[];
  topics: { title: string; count: string; lessons: CheckpointRow[] };
  // "Start Imparfait and passé composé"; null when no lesson is left.
  nextLabel: string | null;
};
export type CheckpointPosition = {
  // "Topic 3 of 14 · Expressing wishes"
  eyebrow: string;
  // This question within its topic, for the player's dots.
  count: { index: number; total: number };
  last: boolean;
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

// My path offers the checkpoint while the level has a lesson to take: a
// playable lesson not done yet. Not before the progress read settles.
export function checkpointOffer(cards: readonly LearnTopicCard[], progress: ProgressState): boolean {
  return progress === 'ready' && cards.some(card => card.subtopics.some(subtopic => subtopic.playable && subtopic.state !== 'completed'));
}

// Where a question sits: its topic among the topics asked, and its place
// within that topic.
export function checkpointPosition(start: CheckpointStart, index: number): CheckpointPosition {
  const item = start.items[index];
  const asked = start.topics.filter(topic => topic.state === 'checking');
  const topicIndex = asked.findIndex(topic => topic.topic_id === item.topic_id);
  const siblings = start.items.filter(entry => entry.topic_id === item.topic_id);
  const title = asked[topicIndex]?.title ?? '';
  return {
    eyebrow: `Topic ${topicIndex + 1} of ${asked.length}${title ? ` · ${title}` : ''}`,
    count: { index: siblings.indexOf(item), total: siblings.length },
    last: index === start.items.length - 1,
  };
}

// The choice the server named right, by its text (choice ids are opaque).
export function correctChoiceId(item: CheckpointItem, answer: CheckpointAnswer | undefined): string | undefined {
  if (!answer) return undefined;
  return item.choices?.find(choice => choice.text === answer.answer)?.id;
}

// "B1 checkpoint · about 15 minutes · 14 topics"
export function checkpointIntroMeta(level: string, minutes: number, start: CheckpointStart | null): string {
  const asked = start ? start.topics.filter(topic => topic.state === 'checking').length : 0;
  return [`About ${minutes} minutes`, asked ? plural(asked, `${level} topic`) : ''].filter(Boolean).join(' · ');
}

function rowState(topic: CheckpointResultTopic, nextTopicId: string | null): Pick<CheckpointRow, 'state' | 'stateLabel'> {
  if (topic.state === 'skipped') return { state: 'skipped', stateLabel: 'Skipped' };
  if (topic.state === 'already_done') return { state: 'done', stateLabel: 'Already done' };
  const state = topic.topic_id === nextTopicId ? 'next' : 'todo';
  if (topic.state === 'not_yet') return { state, stateLabel: `${topic.right} of ${topic.asked} right` };
  return { state, stateLabel: 'Not checked' };
}

// The results screen: "You skipped 6 B1 topics", the scores and every topic
// of the level with what the checkpoint did to it.
export function checkpointResultView(result: CheckpointResult): CheckpointResultView {
  const { level, next, skipped } = result;
  const allDone = result.topics_total > 0 && result.topics_done === result.topics_total;
  const line = next
    ? `${skipped ? 'Your path now picks up' : 'Your path stays as it was. Pick up'} at ${lessonTitle(next.title)}.`
    : allDone ? `Every ${level} topic is done. On to the next level.` : `No ${level} lessons are left to take for now.`;
  return {
    eyebrow: `${level} checkpoint complete`,
    title: skipped ? `You skipped ${plural(skipped, `${level} topic`)}` : `No ${level} topics skipped this time`,
    line,
    scores: [
      { label: 'Answers right', value: `${result.right} of ${result.asked}`, note: 'A topic needs every answer right' },
      { label: 'Topics done', value: `${result.topics_done} of ${result.topics_total}`, note: skipped ? `${skipped} skipped just now` : 'None skipped this time' },
      { label: 'Time', value: `${result.minutes} min`, note: 'About 15 planned' },
    ],
    topics: {
      title: `${level} topics`,
      count: `${result.topics_done} of ${result.topics_total} done`,
      lessons: result.topics.map(topic => ({ id: topic.topic_id, title: topic.title, ...rowState(topic, next?.topic_id ?? null) })),
    },
    nextLabel: next ? `Start ${lessonTitle(next.title)}` : null,
  };
}
