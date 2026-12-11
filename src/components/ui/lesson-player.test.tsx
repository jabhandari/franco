// Render tests for the lesson player components (FRA-253, FRA-255): the
// stepper's current step, the player's heading, count and actions, the typed
// answer's states, the question prompt, the glossed passage, the word bank,
// Watch out and the results (FRA-256). Static markup only (react-dom/server).
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
// Direct imports: the barrel also exports components that load the API client.
import { GlossedPassage } from './GlossedPassage';
import { LessonPlayer } from './LessonPlayer';
import { LessonResult, type LessonResultLesson } from './LessonResult';
import { LessonStepper, type LessonStepperItem } from './LessonStepper';
import { PhraseCard } from './PhraseCard';
import { QuestionPrompt } from './QuestionPrompt';
import { ReviewTimeline } from './ReviewTimeline';
import { SpeakButton } from './SpeakButton';
import { TypedAnswer } from './TypedAnswer';
import { WatchOut } from './WatchOut';
import { WordBank } from './WordBank';

const html = (node: React.ReactElement): string => renderToStaticMarkup(node);
const noop = () => {};
const steps: LessonStepperItem[] = [
  { id: 'learn', label: 'Learn', state: 'done', detail: 'The idea and examples' },
  { id: 'quick_check', label: 'Quick check', state: 'current', detail: 'You are here' },
  { id: 'your_turn', label: 'Your turn', state: 'todo', detail: 'Write 2 answers' },
];

// Stepper bar: the current step is aria-current and named in the list label.
const bar = html(<LessonStepper steps={steps} />);
assert.match(bar, /^<ol class="v2-lesson-stepper" aria-label="Lesson steps: step 2 of 3, Quick check">/);
assert.match(bar, /<li class="v2-lesson-stepper__step v2-lesson-stepper__step--current" aria-current="step">/);
assert.match(bar, /Learn<span class="v2-visually-hidden">, done<\/span>/);
assert.doesNotMatch(bar, /You are here/);
// Outline: a headed numbered list with details; done steps show a tick.
const outline = html(<LessonStepper variant="outline" steps={steps} />);
assert.match(outline, /<section class="v2-lesson-outline" aria-labelledby="([^"]+)"><h2 id="\1" class="v2-lesson-outline__heading">In this lesson<\/h2>/);
assert.match(outline, /v2-lesson-outline__step--done"><span class="v2-lesson-outline__mark" aria-hidden="true"><svg/);
assert.match(outline, /<span class="v2-lesson-outline__mark" aria-hidden="true">2<\/span>/);
assert.match(outline, /<span class="v2-lesson-outline__detail">You are here<\/span>/);

// Player: close button, title, stepper, eyebrow, dots, focusable heading.
const player = html(<LessonPlayer meta="B1 · Subjunctive · Lesson 2 of 5" title="Wishes" steps={steps} eyebrow="Step 2 of 3 · Quick check" heading="What does this mean?" focusKey="quick_check:0" count={{ index: 0, total: 3 }} onExit={noop} onBack={noop} next={{ label: 'Next question', onClick: noop }} aside={<p>Reminder</p>} asideLabel="Reminder">Body</LessonPlayer>);
assert.match(player, /^<div class="v2-lesson-player"><header class="v2-lesson-player__header">/);
assert.match(player, /aria-label="Close lesson and go back to My path"/);
assert.match(player, /<span class="v2-lesson-player__meta">B1 · Subjunctive · Lesson 2 of 5<\/span><strong class="v2-lesson-player__title">Wishes<\/strong>/);
assert.match(player, /<section class="v2-lesson-player__main" aria-labelledby="([^"]+)">[\s\S]*<h1 id="\1" tabindex="-1" class="v2-lesson-player__heading">What does this mean\?<\/h1>/);
assert.match(player, /<span class="v2-lesson-player__dot v2-lesson-player__dot--current"><\/span><span class="v2-lesson-player__dot"><\/span><span class="v2-lesson-player__dot"><\/span><\/span>Question 1 of 3/);
assert.match(player, />Back<\/button>/);
assert.match(player, /class="v2-button v2-button--solid v2-button--md">Next question<svg/);
assert.match(player, /<aside class="v2-lesson-player__aside" aria-label="Reminder"><p>Reminder<\/p><\/aside>/);
// No next action (an unanswered question), no Back, no count of one: none render.
const bare = html(<LessonPlayer meta="A1" title="Hello" steps={steps} eyebrow="Step 1" heading="Hello" focusKey="learn:0" count={{ index: 0, total: 1 }} onExit={noop}>Body</LessonPlayer>);
assert.doesNotMatch(bare, /v2-lesson-player__actions|v2-lesson-player__count|<aside/);

// Typed answer: label wired to the input, French, hint described; locks once checked.
const idle = html(<TypedAnswer value="" onChange={noop} onCheck={noop} hint="Spelling counts." />);
assert.match(idle, /^<form class="v2-typed-answer v2-typed-answer--idle"><label class="v2-typed-answer__label" for="([^"]+)">Your answer<\/label>[\s\S]*<input id="\1" class="v2-input v2-typed-answer__input" lang="fr" autoComplete="off" autoCapitalize="off" spellCheck="false" placeholder="Type in French…" aria-describedby="([^"]+)" value=""\/>/);
assert.match(idle, /<button type="submit" class="v2-button v2-button--solid v2-button--md">Check<\/button>/);
assert.match(idle, /aria-label="Insert é"/);
assert.doesNotMatch(idle, /aria-label="Insert «"/);
const wrong = html(<TypedAnswer value="venez" onChange={noop} onCheck={noop} state="incorrect" />);
assert.match(wrong, /v2-typed-answer--incorrect/);
assert.match(wrong, /disabled="" aria-invalid="true"/);
assert.match(wrong, /<button type="submit" class="v2-button v2-button--solid v2-button--md" disabled="">Check<\/button>/);

// Question prompt: French gets lang and a listen button; English does not.
const french = html(<QuestionPrompt text="Je veux que vous veniez ___." lang="fr" meaning="I want you to come tomorrow." />);
assert.match(french, /<span class="v2-question-prompt__text" lang="fr">Je veux que vous veniez ___.<\/span><span class="v2-question-prompt__meaning">I want you to come tomorrow.<\/span>/);
assert.match(french, /word-speak-button/);
const english = html(<QuestionPrompt text="I want you to come tomorrow." lang="en" />);
assert.doesNotMatch(english, /word-speak-button|__meaning/);
assert.match(english, /lang="en"/);

// PhraseCard without a label (lesson examples).
assert.doesNotMatch(html(<PhraseCard french="Bonjour." english="Hello." />), /v2-phrase-card__label/);

// A retry action: Try again with the retry icon before the label.
const retrying = html(<LessonPlayer meta="A1" title="Hello" steps={steps} eyebrow="Step 5" heading="Build it" focusKey="master_it:0" onExit={noop} next={{ label: 'Try again', kind: 'retry', onClick: noop }}>Body</LessonPlayer>);
assert.match(retrying, /class="v2-button v2-button--solid v2-button--md"><svg[^>]*lucide-rotate-ccw[\s\S]*?<\/svg>Try again<\/button>/);

// SpeakButton with a label: the visible label names it.
const listen = html(<SpeakButton text="Je veux que vous veniez demain." label="Listen" />);
assert.match(listen, /<button type="button" class="word-speak-button word-speak-button--labelled"><svg[\s\S]*<\/svg>Listen<\/button>/);
assert.doesNotMatch(listen, /aria-label/);

// Glossed passage: every word a button, one tab stop, glossed words marked,
// the translation hidden, Listen and Translate, a polite live note panel.
const passage = html(<GlossedPassage text="Je veux que tu viennes." translation="I want you to come." glosses={[{ text: 'viennes', lemma: 'venir', gloss: '(you) come' }]} />);
assert.equal((passage.match(/class="v2-glossed-passage__word/g) ?? []).length, 5);
assert.equal((passage.match(/tabindex="0"/g) ?? []).length, 1);
assert.match(passage, /<p class="v2-glossed-passage__text" lang="fr"><button type="button" class="v2-glossed-passage__word" aria-pressed="false" aria-describedby="([^"]+)" tabindex="0">Je<\/button> /);
assert.match(passage, /class="v2-glossed-passage__word v2-glossed-passage__word--glossed" aria-pressed="false" aria-describedby="[^"]+" tabindex="-1">viennes<\/button>\.<\/p>/);
assert.match(passage, /<p id="([^"]+)" class="v2-glossed-passage__translation" hidden="">I want you to come.<\/p>/);
assert.match(passage, />Listen<\/button>/);
assert.match(passage, /aria-expanded="false" aria-controls="[^"]+"[^>]*>[\s\S]*?Translate<\/button>/);
assert.match(passage, /<section class="v2-glossed-passage__note" aria-label="Word note" aria-live="polite"><span class="v2-glossed-passage__eyebrow">Word notes<\/span><span class="v2-glossed-passage__note-text">Tap a highlighted word for its note, or any other word for a quick translation.<\/span><\/section>/);
assert.match(html(<GlossedPassage text="Bonjour." translation="Hello." />), /Tap any word to see what it means\./);

// Word bank: the sentence and the bank as named groups, placed words removable.
const bank = html(<WordBank tokens={['vous', 'Je', 'veux']} placed={[1]} onPlace={noop} onRemove={noop} />);
assert.match(bank, /^<div class="v2-word-bank v2-word-bank--idle"><p class="v2-word-bank__hint">/);
assert.match(bank, /<div class="word-order-answer" role="group" aria-label="Your sentence"><button type="button" class="word-token placed swipeable" aria-label="Remove Je" lang="fr">Je<\/button><\/div>/);
assert.match(bank, /<div class="word-order-bank" role="group" aria-label="Word bank"><button[^>]*lang="fr">vous<\/button><button[^>]*lang="fr">veux<\/button><\/div>/);
assert.doesNotMatch(bank, />Check</);
assert.match(html(<WordBank tokens={['Je']} placed={[]} onPlace={noop} onRemove={noop} />), /Tap a word below to begin\./);
const checkable = html(<WordBank tokens={['Je', 'tu']} placed={[]} onPlace={noop} onRemove={noop} onCheck={noop} />);
assert.match(checkable, /<button type="button" class="v2-button v2-button--solid v2-button--md" disabled="">Check<\/button>/);
const wrongBank = html(<WordBank tokens={['vous', 'Je']} placed={[0, 1]} onPlace={noop} onRemove={noop} state="incorrect" />);
assert.match(wrongBank, /v2-word-bank--incorrect/);
assert.equal((wrongBank.match(/disabled=""/g) ?? []).length, 2);

// Watch out: a heading, wrong → right with spoken labels, then why.
const watch = html(<WatchOut wrong="Je veux que je parte." right="Je veux partir." why="Same person: no que." />);
assert.match(watch, /^<section class="v2-watch-out" aria-labelledby="([^"]+)">[\s\S]*<h2 id="\1" class="v2-watch-out__title">Watch out<\/h2>/);
assert.match(watch, /<span class="v2-visually-hidden">Not: <\/span><s lang="fr">Je veux que je parte.<\/s>/);
assert.match(watch, /<span class="v2-visually-hidden">Say: <\/span><span lang="fr">Je veux partir.<\/span>/);
assert.match(watch, /<p class="v2-watch-out__why">Same person: no que.<\/p>/);
assert.doesNotMatch(html(<WatchOut why="Check the word order." />), /v2-watch-out__pair/);

// Review timeline: a titled section, the next review aria-current, done ticked.
const timeline = html(<ReviewTimeline title="Review done" lede="That was review 1 of 5." items={[
  { label: 'Done', detail: '1st review', state: 'done' },
  { label: 'In 3 days', detail: '2nd review · Sat 12 Dec', state: 'next' },
  { label: '+7 days', detail: '3rd review', state: 'later' },
]} />);
assert.match(timeline, /^<section class="v2-review-timeline" aria-labelledby="([^"]+)"><h2 id="\1" class="v2-review-timeline__title">Review done<\/h2><p class="v2-review-timeline__lede">That was review 1 of 5.<\/p><ol class="v2-review-timeline__list">/);
assert.match(timeline, /<li class="v2-review-timeline__item v2-review-timeline__item--done"><span class="v2-review-timeline__dot" aria-hidden="true"><svg/);
assert.match(timeline, /<li class="v2-review-timeline__item v2-review-timeline__item--next" aria-current="step"><span class="v2-review-timeline__dot" aria-hidden="true"><\/span><span class="v2-review-timeline__text"><strong class="v2-review-timeline__label">In 3 days<\/strong><span class="v2-review-timeline__detail">2nd review · Sat 12 Dec<\/span>/);
// While it saves: the status in place of the dots.
const saving = html(<ReviewTimeline title="We’ll bring this back" items={[]}><span>Scheduling</span></ReviewTimeline>);
assert.match(saving, /<span>Scheduling<\/span><\/section>$/);
assert.doesNotMatch(saving, /<ol/);

// Results: hero heading, score tiles, the schedule slot, the topic list, actions.
const topicLessons: LessonResultLesson[] = [
  { id: 'a', title: 'Il faut que', state: 'done', stateLabel: 'Done' },
  { id: 'b', title: 'Wishes', state: 'current', stateLabel: 'Just now' },
  { id: 'c', title: 'Necessity', state: 'next', stateLabel: 'Up next' },
];
const resultProps = {
  eyebrow: 'Lesson 2 of 5 complete', title: 'Wishes: done.', line: 'You can now recognise and use wishes in French.',
  scores: [{ label: 'Quick check', value: '3 / 3', note: 'All right first time' }],
  schedule: <span>schedule</span>,
  topic: { title: 'The subjunctive', count: '2 of 3 done', lessons: topicLessons },
  back: { label: 'Back to My path', onClick: noop },
};
const result = html(<LessonResult {...resultProps} next={{ label: 'Next lesson: Necessity', onClick: noop }} note="About 6 minutes" />);
assert.match(result, /<span class="v2-lesson-result__eyebrow">Lesson 2 of 5 complete<\/span><h1 tabindex="-1" class="v2-lesson-result__title">Wishes: done.<\/h1><p class="v2-lesson-result__line">You can now recognise and use wishes in French.<\/p>/);
assert.match(result, /<section class="v2-lesson-result__scores" aria-label="Your scores"><div class="v2-stat v2-stat--md"><span class="v2-stat__label">Quick check<\/span><strong class="v2-stat__value">3 \/ 3<\/strong><span class="v2-stat__note">All right first time<\/span><\/div><\/section>/);
assert.match(result, /<div class="v2-lesson-result__schedule"><span>schedule<\/span><\/div>/);
assert.match(result, /<h2 id="([^"]+)" class="v2-lesson-result__topic-title">The subjunctive<\/h2><span class="v2-lesson-result__topic-count">2 of 3 done<\/span>/);
assert.match(result, /<li class="v2-lesson-result__lesson v2-lesson-result__lesson--current" aria-current="step"><span class="v2-lesson-result__mark" aria-hidden="true"><svg[^]*?<span class="v2-lesson-result__lesson-title">Wishes<\/span><span class="v2-lesson-result__lesson-state">Just now<\/span>/);
assert.match(result, /<span class="v2-lesson-result__mark" aria-hidden="true">3<\/span><span class="v2-lesson-result__lesson-title">Necessity<\/span>/);
assert.match(result, /class="v2-button v2-button--solid v2-button--md"[^>]*>Next lesson: Necessity<svg[^]*?class="v2-button v2-button--secondary v2-button--md"[^>]*>Back to My path<\/button><span class="v2-lesson-result__note">About 6 minutes<\/span>/);
// After the last lesson of the path, Back is the primary action.
const last = html(<LessonResult {...resultProps} note="About 6 minutes" />);
assert.match(last, /class="v2-button v2-button--solid v2-button--md"[^>]*>Back to My path</);
assert.doesNotMatch(last, /v2-lesson-result__note/);
// The player shows results in place of the step.
const ended = html(<LessonPlayer meta="B1" title="Wishes" steps={steps} eyebrow="" heading="Wishes" focusKey="result" onExit={noop} result={<span>results</span>} />);
assert.match(ended, /<\/header><div class="v2-lesson-player__result"><span>results<\/span><\/div><\/div>$/);
assert.doesNotMatch(ended, /v2-lesson-player__actions|<h1/);

// FRA-257, the level checkpoint: a meter in place of the stepper, and
// topics skipped by the checkpoint ticked in the results list.
const run = html(<LessonPlayer meta="My path · B1" title="B1 checkpoint" progress={{ label: 'Questions answered', done: 12, total: 36 }} eyebrow="Topic 5 of 14 · Wishes" heading="Choose the meaning" focusKey="q13" count={{ index: 0, total: 3 }} onExit={noop}><span>question</span></LessonPlayer>);
assert.match(run, /<div class="v2-lesson-player__progress"><div class="v2-meter v2-meter--primary v2-meter--sm"><div class="v2-meter__row"><span class="v2-meter__label">Questions answered<\/span><strong class="v2-meter__value">12 of 36<\/strong><\/div><div class="v2-meter__track" role="meter" aria-label="Questions answered" aria-valuemin="0" aria-valuemax="100" aria-valuenow="33"/);
assert.doesNotMatch(run, /v2-lesson-stepper/);
assert.match(run, /Question 1 of 3/);
const intro = html(<LessonPlayer meta="My path · B1" title="B1 checkpoint" eyebrow="About 15 minutes" heading="Already know some of B1?" focusKey="intro" onExit={noop} />);
assert.doesNotMatch(intro, /v2-lesson-stepper|v2-lesson-player__progress/);
const skipped = html(<LessonResult {...resultProps} topic={{ title: 'B1 topics', count: '9 of 15 done', lessons: [{ id: 't', title: 'Wishes', state: 'skipped', stateLabel: 'Skipped' }] }} />);
const { schedule: _schedule, ...withoutSchedule } = resultProps;
const wide = html(<LessonResult {...withoutSchedule} />);
assert.doesNotMatch(wide, /v2-lesson-result__schedule/);
assert.match(wide, /<section class="v2-lesson-result__topic v2-lesson-result__topic--wide"/);
assert.match(skipped, /<li class="v2-lesson-result__lesson v2-lesson-result__lesson--skipped"><span class="v2-lesson-result__mark" aria-hidden="true"><svg[^]*?<span class="v2-lesson-result__lesson-state">Skipped<\/span>/);

console.log('lesson player: ok (stepper, outline, player, typed answer, question prompt, glossed passage, word bank, watch out, review timeline, results, checkpoint meter and skipped rows)');
