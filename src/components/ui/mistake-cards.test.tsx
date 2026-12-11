// Render tests for the FRA-51 mistake review components: the MistakeCard,
// the CountList and the WatchOut's wrong-answer-alone form. Static markup
// only (react-dom/server).
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
// Direct imports: the barrel also exports components that load the API client.
import { CountList } from './CountList';
import { MistakeCard } from './MistakeCard';
import { WatchOut } from './WatchOut';

const html = (node: React.ReactElement): string => renderToStaticMarkup(node);
const noop = () => {};

// WatchOut with the learner's answer alone: struck, read as "You answered", no right answer.
const alone = html(<WatchOut title="Last time" wrong="finissons" why="Try again before you see the answer." />);
assert.match(alone, /<span class="v2-visually-hidden">You answered: <\/span><s lang="fr">finissons<\/s>/);
assert.doesNotMatch(alone, /v2-watch-out__right|v2-watch-out__arrow|Say: /);
// The pair (FRA-255) still reads "Not … Say".
const pair = html(<WatchOut wrong="je suis 20 ans" right="j’ai 20 ans" why="Age takes avoir." />);
assert.match(pair, /Not: <\/span><s lang="fr">je suis 20 ans<\/s>.*v2-watch-out__arrow.*Say: <\/span><span lang="fr">j’ai 20 ans<\/span>/);
// No answer recorded: the advice alone.
assert.doesNotMatch(html(<WatchOut title="Last time" wrong={null} why="Try again." />), /v2-watch-out__pair/);

// MistakeCard before an answer: a section named by its position, a quiet Skip, the lesson link.
const note = { title: 'Last time', wrong: 'finissons', why: 'Try again before you see the answer.' };
const before = html(
  <MistakeCard position="1 of 13 · Reading · The subjunctive" missedOn="Missed on 2 December" note={note} answered={false} nextLabel="Skip for now" onNext={noop}
    lesson={{ label: 'Open the lesson on this', href: '/app/path?level=B1&topic=b1-subjunctive' }}>
    <p>exercise</p>
  </MistakeCard>,
);
const label = before.match(/^<section class="v2-mistake-card" aria-labelledby="([^"]+)">/)?.[1];
assert.ok(label, 'a labelled section');
assert.match(before, new RegExp(`<p class="v2-mistake-card__position" id="${label}" tabindex="-1">1 of 13 · Reading · The subjunctive</p>`));
assert.match(before, /<p class="v2-mistake-card__missed">Missed on 2 December<\/p>/);
assert.match(before, /<h2[^>]*class="v2-watch-out__title">Last time<\/h2>/);
assert.match(before, /<div class="v2-mistake-card__exercise"><p>exercise<\/p><\/div>/);
assert.match(before, /<div class="v2-mistake-card__footer"><button[^>]*class="[^"]*v2-button--ghost[^"]*"[^>]*>Skip for now<svg/);
assert.match(before, /<a[^>]*href="\/app\/path\?level=B1&amp;topic=b1-subjunctive"[^>]*>Open the lesson on this<\/a><\/div><\/section>$/);

// After an answer: Next is the main action; no topic, no lesson link.
const after = html(<MistakeCard position="13 of 13" missedOn="Missed earlier" note={{ ...note, wrong: null }} answered nextLabel="Finish this round" onNext={noop}><p>exercise</p></MistakeCard>);
assert.match(after, /<button[^>]*class="[^"]*v2-button--solid[^"]*"[^>]*>Finish this round<svg/);
assert.doesNotMatch(after, /<a /);
assert.doesNotMatch(after, /v2-watch-out__pair/);

// CountList: a named list, one row per label with its count.
const list = html(<CountList label="Due today by topic" items={[{ label: 'The subjunctive', count: 4 }, { label: 'Other questions', count: 1 }]} />);
assert.equal(list, '<ul class="v2-count-list" aria-label="Due today by topic">'
  + '<li class="v2-count-list__row"><span class="v2-count-list__label">The subjunctive</span><span class="v2-count-list__count">4</span></li>'
  + '<li class="v2-count-list__row"><span class="v2-count-list__label">Other questions</span><span class="v2-count-list__count">1</span></li></ul>');

console.log('mistake cards: ok');
