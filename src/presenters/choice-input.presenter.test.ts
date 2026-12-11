import assert from 'node:assert/strict';
import { insertAtCaret, nextChoiceIndex, toggleChoice } from './choice-input.presenter';

// nextChoiceIndex: arrows wrap, Home/End jump, other keys pass through.
assert.equal(nextChoiceIndex('ArrowRight', 0, 3), 1);
assert.equal(nextChoiceIndex('ArrowDown', 2, 3), 0);
assert.equal(nextChoiceIndex('ArrowLeft', 0, 3), 2);
assert.equal(nextChoiceIndex('ArrowUp', 1, 3), 0);
assert.equal(nextChoiceIndex('Home', 2, 3), 0);
assert.equal(nextChoiceIndex('End', 0, 3), 2);
assert.equal(nextChoiceIndex('ArrowRight', -1, 3), 0, 'no focus yet: first');
assert.equal(nextChoiceIndex('ArrowLeft', -1, 3), 2, 'no focus yet: last');
assert.equal(nextChoiceIndex('Tab', 0, 3), null);
assert.equal(nextChoiceIndex(' ', 0, 3), null, 'Space stays native (button press)');
assert.equal(nextChoiceIndex('ArrowRight', 0, 0), null);

// insertAtCaret: insert at the caret.
assert.deepEqual(insertAtCaret('cafe', 3, 3, 'é'), { value: 'cafée', caret: 4 });
assert.deepEqual(insertAtCaret('caf', 3, 3, 'é'), { value: 'café', caret: 4 });
// Replace a selection.
assert.deepEqual(insertAtCaret('cafe', 3, 4, 'é'), { value: 'café', caret: 4 });
assert.deepEqual(insertAtCaret('a e', 0, 3, 'à'), { value: 'à', caret: 1 });
// Reversed and out-of-range selections are ordered and clamped.
assert.deepEqual(insertAtCaret('cafe', 4, 3, 'é'), { value: 'café', caret: 4 });
assert.deepEqual(insertAtCaret('ab', 9, 9, 'ç'), { value: 'abç', caret: 3 });
// No selection info (e.g. input types without a caret): append.
assert.deepEqual(insertAtCaret('il', null, null, 'ô'), { value: 'ilô', caret: 3 });
// Empty value.
assert.deepEqual(insertAtCaret('', 0, 0, '«'), { value: '«', caret: 1 });

// toggleChoice: adds and removes, keeps option order.
const order: readonly string[] = ['15', '30', '45', '60'];
assert.deepEqual(toggleChoice(['45'], '15', order), ['15', '45']);
assert.deepEqual(toggleChoice(['15', '45'], '15', order), ['45']);
assert.deepEqual(toggleChoice([], '60', order), ['60']);

console.log('choice-input presenter: ok');
