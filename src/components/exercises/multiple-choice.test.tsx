// Render test for the choice card (FRA-301): a listening item's clip plays
// above its question, without the transcript, which holds the answer.
// Static markup only (react-dom/server).
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MultipleChoice } from './MultipleChoice';

const choices = [{ key: 'a', text: 'À la gare' }, { key: 'b', text: 'Au marché' }];
const listening = renderToStaticMarkup(
  <MultipleChoice entry={{ id: 'l1', item_kind: 'content_item', type: 'listening', prompt: 'Où est Paul ?', choices,
    media: [{ kind: 'image', url: '/img/gare.png' }, { kind: 'audio', url: '/audio/paul.mp3' }] }} />,
);
assert.match(listening, /<audio controls="" src="\/audio\/paul\.mp3" preload="metadata"><\/audio>/, 'the clip plays');
assert.ok(listening.indexOf('<audio') < listening.indexOf('Où est Paul'), 'the clip comes before the question');
assert.doesNotMatch(listening, /muted/, 'no transcript under the clip');

const reading = renderToStaticMarkup(
  <MultipleChoice entry={{ id: 'r1', item_kind: 'content_item', type: 'reading', prompt: 'Qui écrit ?', choices }} />,
);
assert.doesNotMatch(reading, /<audio/, 'no player without a clip');
assert.match(reading, /À la gare/);

console.log('multiple-choice render: ok');
