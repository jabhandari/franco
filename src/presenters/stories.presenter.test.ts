import {continueReading, nextStory, storiesAtLevel, storyCardMeta, storyChapter, STORY_LEVEL_FILTERS} from './stories.presenter';
import type {StoryStop} from '../types';

const equal = (a: string | number | null | undefined, b: string | number | null | undefined) => { if (a !== b) throw new Error(`${a} != ${b}`); };
const check = (cond: boolean, msg: string) => { if (!cond) throw new Error(msg); };

const stop: StoryStop = {id: 'story-01', title: 'Le sac bleu', title_en: 'The blue bag', level: 'A1', order_index: 1, state: 'current', answered: 0};
const a1done: StoryStop = {...stop, state: 'completed', answered: 6};
const a2: StoryStop = {...stop, id: 'story-10', level: 'A2', order_index: 10};
const b1started: StoryStop = {...stop, id: 'story-20', level: 'B1', order_index: 20, answered: 4};
const c1: StoryStop = {...stop, id: 'story-40', level: 'C1', order_index: 40};
const c2: StoryStop = {...stop, id: 'story-45', level: 'C2', order_index: 45, state: 'skipped'};

// Card meta follows the questions, never "Skipped".
equal(storyCardMeta(stop), '6 questions');
equal(storyCardMeta({...stop, answered: 3}), '3 of 6 answered');
equal(storyCardMeta(a1done), 'All 6 questions answered');
equal(storyCardMeta(c2), '6 questions');

// Chapters: one per level.
equal(storyChapter('A1'), 1);
equal(storyChapter('B1'), 3);
equal(storyChapter('C2'), 6);

// Level filter: reading order; C1 and C2 share a chip.
equal(STORY_LEVEL_FILTERS.map(f => f.label).join(','), 'All,A1,A2,B1,B2,C1–C2');
equal(storiesAtLevel([c2, a2, a1done], 'all').map(s => s.id).join(','), 'story-01,story-10,story-45');
equal(storiesAtLevel([c2, c1, a2], 'C').map(s => s.id).join(','), 'story-40,story-45');
equal(storiesAtLevel([c2, c1, a2], 'A2').map(s => s.id).join(','), 'story-10');
equal(storiesAtLevel([c2, c1], 'B2').length, 0);

// Next story: the first unfinished one in reading order; null when all are done.
equal(nextStory([a2, a1done])?.id, 'story-10');
check(nextStory([a1done]) === null, 'all done, no next');
check(nextStory([]) === null, 'no stories, no next');

// Continue reading: a started story beats an earlier unread one.
const resume = continueReading([a2, b1started, a1done]);
check(resume !== null, 'a started story resumes');
equal(resume?.stop.id, 'story-20');
equal(resume?.eyebrow, 'Continue reading');
equal(resume?.action, 'Finish the questions');
equal(resume?.meta, 'Chapter 3 · B1 · 6 questions');
equal(resume?.progress?.value, 67);
equal(resume?.progress?.label, 'Questions: 4 of 6 answered');

// Nothing started: the next unread story, with no progress bar.
const upNext = continueReading([a1done, a2]);
equal(upNext?.stop.id, 'story-10');
equal(upNext?.eyebrow, 'Up next');
equal(upNext?.action, 'Start reading');
check(upNext?.progress === undefined, 'no progress before the first answer');

// A skipped story with answers still resumes; everything done shows nothing.
equal(continueReading([{...c2, answered: 2}, a2])?.stop.id, 'story-45');
check(continueReading([a1done]) === null, 'all done, nothing to resume');
check(continueReading([]) === null, 'no stories, nothing to resume');

console.log('Stories presenter: card meta, chapters, level filter, continue reading passed.');
