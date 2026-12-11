// Behaviour and accessibility tests for the FRA-244 controls, in jsdom.
// Native radio arrow keys are browser behaviour that jsdom doesn't implement;
// SegmentedControl's arrows are checked in a real browser on the gallery.
// Everything custom is checked here: Enter on radios, the button groups'
// roving focus, AccentKeys' caret handling, and axe (minus colour contrast,
// which jsdom can't compute).
import assert from 'node:assert/strict';
import { JSDOM, VirtualConsole } from 'jsdom';
import React, { act } from 'react';
// Direct imports: the barrel also exports components that load the API client.
import { AccentKeys } from './AccentKeys';
import { AnswerModePicker } from './AnswerModePicker';
import type { AnswerMode } from './AnswerModePicker';
import { ChipGroup } from './ChipGroup';
import { ChoiceCardGroup } from './ChoiceCard';
import { DialectPicker } from './DialectPicker';
import { SegmentedControl } from './SegmentedControl';
import { TextInput } from './TextInput';

// Any jsdom error (an exception in an event handler included) fails the test.
// axe probes canvas support, which jsdom lacks; that one notice is expected.
const jsdomErrors: string[] = [];
const virtualConsole = new VirtualConsole();
virtualConsole.on('jsdomError', error => {
  if (!/Not implemented: HTMLCanvasElement/.test(error.message)) jsdomErrors.push(error.message);
});
const dom = new JSDOM('<!doctype html><html lang="en"><head><title>controls</title></head><body><main></main></body></html>', { url: 'http://localhost/', virtualConsole });
const globals: Record<string, object> = {
  window: dom.window, document: dom.window.document, navigator: dom.window.navigator,
  HTMLElement: dom.window.HTMLElement, HTMLInputElement: dom.window.HTMLInputElement,
  HTMLTextAreaElement: dom.window.HTMLTextAreaElement, HTMLButtonElement: dom.window.HTMLButtonElement,
  Event: dom.window.Event, KeyboardEvent: dom.window.KeyboardEvent, MouseEvent: dom.window.MouseEvent, Node: dom.window.Node,
};
for (const [name, value] of Object.entries(globals)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true, writable: true });
// react-dom detects DOM features when it loads, so it loads after the globals.
const { createRoot } = await import('react-dom/client');

type Goal = 'exam' | 'move' | 'work';
type Range = '7d' | '30d' | 'all';

function Harness() {
  const [range, setRange] = React.useState<Range>('30d');
  const [goal, setGoal] = React.useState<Goal | null>('move');
  const [minutes, setMinutes] = React.useState<string | null>(null);
  const [skills, setSkills] = React.useState<string[]>(['parler']);
  const [mode, setMode] = React.useState<AnswerMode>('typed');
  const [answer, setAnswer] = React.useState('cafe');
  const ref = React.useRef<HTMLInputElement>(null);
  return (
    <>
      <SegmentedControl<Range> label="Range" hint="Applies to every chart." options={[{ value: '7d', label: '7 days' }, { value: '30d', label: '30 days' }, { value: 'all', label: 'All time' }]} value={range} onChange={setRange} />
      <ChoiceCardGroup<Goal> label="Your goal" value={goal} onChange={setGoal} options={[
        { value: 'exam', title: 'Pass the TCF', blurb: 'Timed practice', tag: { label: 'Popular', tone: 'primary' } },
        { value: 'move', title: 'Move to Québec' },
        { value: 'work', title: 'French for work' },
      ]} />
      <ChipGroup label="Daily minutes" options={[{ value: '5', label: '5 min' }, { value: '10', label: '10 min' }, { value: '15', label: '15 min' }]} value={minutes} onChange={setMinutes} />
      <ChipGroup label="Skills" multiple options={[{ value: 'lire', label: 'Reading' }, { value: 'ecouter', label: 'Listening' }, { value: 'parler', label: 'Speaking' }]} value={skills} onChange={setSkills} />
      <AnswerModePicker value={mode} onChange={setMode} />
      <DialectPicker />
      <label>Answer <TextInput ref={ref} value={answer} onChange={event => setAnswer(event.target.value)} /></label>
      <AccentKeys target={ref} keys={['é', 'ç']} />
      <output data-state="answer">{answer}</output>
    </>
  );
}

const main = document.querySelector('main');
assert.ok(main);
const root = createRoot(main);
await act(async () => { root.render(<Harness />); });

const $ = (selector: string) => {
  const found = main.querySelector(selector);
  assert.ok(found, `missing ${selector}`);
  return found;
};
const group = (name: string) => $(`[aria-label="${name}"]`);
const buttonsIn = (container: Element) => Array.from(container.querySelectorAll('button'));
const key = async (target: Element, keyName: string) => {
  const event = new KeyboardEvent('keydown', { key: keyName, bubbles: true, cancelable: true });
  await act(async () => { target.dispatchEvent(event); });
  return event;
};
const click = async (target: Element) => { await act(async () => { target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); }); };

// SegmentedControl: a named fieldset of radios sharing one name; hint is linked.
const field = $('fieldset');
assert.equal(field.querySelector('legend')?.textContent, 'Range');
const radios = Array.from(field.querySelectorAll('input[type="radio"]'));
assert.equal(radios.length, 3);
assert.equal(new Set(radios.map(radio => radio.getAttribute('name'))).size, 1);
assert.equal(radios.filter(radio => radio instanceof HTMLInputElement && radio.checked).map(radio => radio.getAttribute('value')).join(), '30d');
const hintId = field.getAttribute('aria-describedby');
assert.ok(hintId && document.getElementById(hintId)?.textContent === 'Applies to every chart.');
// Enter selects (and doesn't submit a surrounding form).
const enter = await key(radios[2], 'Enter');
assert.equal(enter.defaultPrevented, true);
assert.equal(radios[2] instanceof HTMLInputElement && radios[2].checked, true);
// Two controls never share a radio set.
const names = Array.from(main.querySelectorAll('fieldset')).map(set => set.querySelector('input')?.getAttribute('name'));
assert.equal(new Set(names).size, names.length);

// ChoiceCardGroup: one Tab stop on the selected card; arrows move selection and focus.
const goals = group('Your goal');
let cards = buttonsIn(goals);
assert.deepEqual(cards.map(card => card.tabIndex), [-1, 0, -1]);
assert.deepEqual(cards.map(card => card.getAttribute('aria-pressed')), ['false', 'true', 'false']);
await act(async () => { cards[1].focus(); });
await key(cards[1], 'ArrowRight');
cards = buttonsIn(goals);
assert.deepEqual(cards.map(card => card.getAttribute('aria-pressed')), ['false', 'false', 'true']);
assert.equal(document.activeElement, cards[2]);
await key(cards[2], 'ArrowRight');
assert.equal(buttonsIn(goals)[0].getAttribute('aria-pressed'), 'true', 'wraps to the first card');
await key(document.activeElement ?? goals, 'End');
assert.equal(buttonsIn(goals)[2].getAttribute('aria-pressed'), 'true');
const tab = await key(buttonsIn(goals)[2], 'Tab');
assert.equal(tab.defaultPrevented, false, 'Tab leaves the group');
await click(buttonsIn(goals)[0]);
assert.equal(buttonsIn(goals)[0].getAttribute('aria-pressed'), 'true', 'click (Space/Enter) selects');
// FRA-250: the tag sits under the blurb, as on the onboarding board.
assert.match(buttonsIn(goals)[0].textContent ?? '', /Pass the TCF.*Timed practice.*Popular/);

// ChipGroup single: nothing selected yet → first chip is the Tab stop; arrows select.
const minutes = group('Daily minutes');
assert.deepEqual(buttonsIn(minutes).map(chip => chip.tabIndex), [0, -1, -1]);
await act(async () => { buttonsIn(minutes)[0].focus(); });
await key(buttonsIn(minutes)[0], 'ArrowRight');
assert.deepEqual(buttonsIn(minutes).map(chip => chip.getAttribute('aria-pressed')), ['false', 'true', 'false']);

// ChipGroup multi: arrows move focus only; pressing toggles, in option order.
const skills = group('Skills');
await act(async () => { buttonsIn(skills)[2].focus(); });
await key(buttonsIn(skills)[2], 'ArrowLeft');
assert.equal(document.activeElement, buttonsIn(skills)[1]);
assert.deepEqual(buttonsIn(skills).map(chip => chip.getAttribute('aria-pressed')), ['false', 'false', 'true']);
// The tab stop follows focus, not selection: after arrowing away from the
// selected chip, Tab must leave the group from the focused chip instead of
// landing back on the selected one.
assert.deepEqual(buttonsIn(skills).map(chip => chip.tabIndex), [-1, 0, -1]);
await click(buttonsIn(skills)[0]);
await click(buttonsIn(skills)[2]);
await click(buttonsIn(skills)[1]);
assert.deepEqual(buttonsIn(skills).map(chip => chip.getAttribute('aria-pressed')), ['true', 'true', 'false']);

// AnswerModePicker keeps its name and labels.
const how = Array.from(main.querySelectorAll('legend')).find(legend => legend.textContent === 'How to answer');
assert.ok(how, 'AnswerModePicker legend');
assert.match(how.parentElement?.textContent ?? '', /Record yourself.*Type answer/);

// DialectPicker without onChange keeps its own state and submits dialect_variant.
const dialect = Array.from(main.querySelectorAll('input[name="dialect_variant"]'));
assert.equal(dialect.length, 3);
await click(dialect[1]);
assert.equal(dialect[1] instanceof HTMLInputElement && dialect[1].checked, true);

// AccentKeys: replaces the selection, updates the controlled value, keeps focus and caret.
const input = $('input:not([type="radio"])');
assert.ok(input instanceof HTMLInputElement);
await act(async () => { input.focus(); });
input.setSelectionRange(3, 4);
const keyE = $('button[aria-label="Insert é"]');
const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
keyE.dispatchEvent(press);
assert.equal(press.defaultPrevented, true, 'pointer press never takes focus');
await click(keyE);
assert.equal(input.value, 'café');
assert.equal($('[data-state="answer"]').textContent, 'café', 'the controlled value updated through onChange');
assert.equal(document.activeElement, input);
assert.equal(input.selectionStart, 4);
input.setSelectionRange(0, 0);
await click($('button[aria-label="Insert ç"]'));
assert.equal(input.value, 'çcafé');
assert.equal($('[data-state="answer"]').textContent, 'çcafé');
assert.equal(input.selectionStart, 1);

// axe: names, roles and states. Loaded after the jsdom globals exist.
const { default: axe } = await import('axe-core');
const results = await axe.run(main, { rules: { 'color-contrast': { enabled: false } } });
assert.deepEqual(results.violations.map(violation => `${violation.id}: ${violation.nodes.map(node => node.target.join(' ')).join(', ')}`), []);

await act(async () => { root.unmount(); });
assert.deepEqual(jsdomErrors, []);
console.log(`library controls tests: ok (axe: ${results.passes.length} rules passed)`);
