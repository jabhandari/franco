import assert from 'node:assert/strict';
import { NAV_ENTRIES, activeNavId, visibleNavEntries } from './navigation.presenter';

// The redesign's order and labels.
assert.deepEqual(NAV_ENTRIES.map(entry => entry.label), ['Today', 'My path', 'Practice', 'Library', 'Play', 'Exam prep', 'Progress']);

// Exam prep only for the exam goal; hidden while the goal is unknown.
assert.deepEqual(visibleNavEntries(NAV_ENTRIES, null).map(entry => entry.id), ['home', 'path', 'practice', 'library', 'play', 'progress']);
assert.deepEqual(visibleNavEntries(NAV_ENTRIES, 'travel').map(entry => entry.id), ['home', 'path', 'practice', 'library', 'play', 'progress']);
assert.ok(visibleNavEntries(NAV_ENTRIES, 'exam').some(entry => entry.id === 'exam'));

// The phone tab bar gets six entries, never the goal-gated one.
assert.deepEqual(visibleNavEntries(NAV_ENTRIES, 'exam').filter(entry => entry.phone).map(entry => entry.label), ['Today', 'My path', 'Practice', 'Library', 'Play', 'Progress']);

// Views map to the entry they sit under.
assert.equal(activeNavId('path'), 'path');
assert.equal(activeNavId('conversation'), 'practice');
assert.equal(activeNavId('session'), 'practice');
assert.equal(activeNavId('race'), 'play');
assert.equal(activeNavId('profile'), null);
assert.equal(activeNavId('question-types'), null);

console.log('navigation presenter: ok');
