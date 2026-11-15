// Control tests for the FRA-198 ReadAloud playback state machine.
// The repo has no component-test runner (no jsdom/vitest/testing-library
// in the test chain), so this file brings the smallest standard piece:
// jsdom as a devDependency, driven by React's act, run under tsx like
// the other colocated tests and wired into `npm test`. Speech is fully
// doubled: no real audio, no browser, every transition fired by hand.
import { JSDOM } from 'jsdom';
import React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { ReadAloud } from './ReadAloud';

const TEXT = 'Première phrase. Deuxième phrase. Troisième phrase.';

// Minimal speech-synthesis doubles: only the surface ReadAloud touches.
// The error event carries just the `error` field the component reads;
// jsdom has no SpeechSynthesisEvent constructor, so the double passes a
// plain object shaped like the part of the event the component uses.
type SpeechError = { error: string };

class MockUtterance {
  text: string;
  lang = '';
  rate = 1;
  voice: SpeechSynthesisVoice | undefined = undefined;
  onend: (() => void) | null = null;
  onerror: ((event: SpeechError) => void) | null = null;

  constructor(text: string) {
    this.text = text;
  }

  emitEnd(): void {
    this.onend?.();
  }

  emitError(error: string): void {
    this.onerror?.({ error });
  }
}

class MockSpeechSynthesis {
  spoken: MockUtterance[] = [];
  cancelCalls = 0;
  current: MockUtterance | null = null;

  getVoices(): SpeechSynthesisVoice[] {
    return [];
  }

  speak(utterance: MockUtterance): void {
    this.spoken.push(utterance);
    this.current = utterance;
  }

  cancel(): void {
    this.cancelCalls += 1;
    const current = this.current;
    this.current = null;
    // A real engine errors the interrupted utterance as canceled; the
    // component's generation guard treats it as stale everywhere cancel
    // is called (pause/unmount/speakFrom all bump first).
    current?.emitError('canceled');
  }
}

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/' });
// defineProperty, not assignment: Node's own globals (notably navigator)
// are getter-only, so assignment throws. All four are test-only globals.
Object.defineProperty(globalThis, 'window', { value: dom.window, configurable: true, writable: true });
Object.defineProperty(globalThis, 'document', { value: dom.window.document, configurable: true, writable: true });
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true, writable: true });
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true, writable: true });

const speech = new MockSpeechSynthesis();
Object.defineProperty(dom.window, 'speechSynthesis', { value: speech, configurable: true });
Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { value: MockUtterance, configurable: true });

function assert(cond: boolean, message: string): void {
  if (!cond) throw new Error(`FAIL: ${message}`);
  console.log(`ok - ${message}`);
}

function clickButton(container: Element, label: string): void {
  const buttons = container.querySelectorAll('button');
  for (const button of buttons) {
    if (button.getAttribute('aria-label') === label) {
      button.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
      return;
    }
  }
  throw new Error(`button not found: ${label}`);
}

async function renderReadAloud(): Promise<{ container: Element; root: Root; heard: (number | null)[] }> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const heard: (number | null)[] = [];
  await act(async () => {
    root.render(React.createElement(ReadAloud, { text: TEXT, onSentence: (index) => { heard.push(index); } }));
  });
  return { container, root, heard };
}

async function unmount(root: Root): Promise<void> {
  await act(async () => {
    root.unmount();
  });
}

// Play advances one sentence per utterance end, then finishes idle.
{
  const { container, root, heard } = await renderReadAloud();
  await act(async () => { clickButton(container, 'Read story aloud'); });
  assert(speech.spoken[0]?.text === 'Première phrase.', 'control: play speaks sentence 1');
  assert(speech.spoken[0]?.rate === 0.8, 'control: play uses the slower learner rate');
  assert(container.textContent?.includes('Sentence 1 of 3') ?? false, 'control: playing shows sentence 1 of 3');
  assert(heard[heard.length - 1] === 0, 'control: play reports sentence 0');
  await act(async () => { speech.spoken[0]?.emitEnd(); });
  assert(speech.spoken[1]?.text === 'Deuxième phrase.', 'control: utterance end advances to sentence 2');
  assert(heard[heard.length - 1] === 1, 'control: advance reports sentence 1');
  await act(async () => { speech.spoken[1]?.emitEnd(); });
  assert(speech.spoken[2]?.text === 'Troisième phrase.', 'control: utterance end advances to sentence 3');
  await act(async () => { speech.spoken[2]?.emitEnd(); });
  assert(!(container.textContent?.includes('Sentence') ?? false), 'control: finishing clears the sentence counter');
  assert(heard[heard.length - 1] === null, 'control: finishing reports no sentence');
  await unmount(root);
}

// Pause keeps the current sentence; resume restarts that same sentence.
{
  const { container, root } = await renderReadAloud();
  const spokenBefore = speech.spoken.length;
  await act(async () => { clickButton(container, 'Read story aloud'); });
  const cancelsBefore = speech.cancelCalls;
  await act(async () => { clickButton(container, 'Pause read aloud'); });
  assert(speech.cancelCalls === cancelsBefore + 1, 'control: pause cancels the utterance');
  assert(container.textContent?.includes('Sentence 1 of 3') ?? false, 'control: pause keeps sentence 1 current');
  await act(async () => { clickButton(container, 'Resume read aloud'); });
  assert(speech.spoken[spokenBefore + 1]?.text === 'Première phrase.', 'control: resume restarts the current sentence');
  assert(container.textContent?.includes('Sentence 1 of 3') ?? false, 'control: resume shows sentence 1 of 3');
  await unmount(root);
}

// A real speech error shows the failure message and resets to idle.
{
  const { container, root, heard } = await renderReadAloud();
  const spokenBefore = speech.spoken.length;
  await act(async () => { clickButton(container, 'Read story aloud'); });
  await act(async () => { speech.spoken[spokenBefore]?.emitError('network'); });
  assert(container.textContent?.includes('Read aloud is unavailable on this browser or device.') ?? false, 'control: speech error shows the failure message');
  assert(!(container.textContent?.includes('Sentence') ?? false), 'control: speech error clears the sentence counter');
  assert(heard[heard.length - 1] === null, 'control: speech error reports no sentence');
  await unmount(root);
}

// Unmount cancels playback and reports no sentence.
{
  const { container, root, heard } = await renderReadAloud();
  await act(async () => { clickButton(container, 'Read story aloud'); });
  // Play itself cancels once (it clears any previous utterance), so the
  // baseline is taken after play: unmount must add exactly one more.
  const cancelsBefore = speech.cancelCalls;
  await unmount(root);
  assert(speech.cancelCalls === cancelsBefore + 1, 'control: unmount cancels the utterance');
  assert(heard[heard.length - 1] === null, 'control: unmount reports no sentence');
}

// No speech engine at all: play shows the failure message, speaks nothing.
{
  Object.defineProperty(dom.window, 'speechSynthesis', { value: undefined, configurable: true });
  const { container, root } = await renderReadAloud();
  const spokenBefore = speech.spoken.length;
  await act(async () => { clickButton(container, 'Read story aloud'); });
  assert(speech.spoken.length === spokenBefore, 'control: no engine speaks nothing');
  assert(container.textContent?.includes('Read aloud is unavailable on this browser or device.') ?? false, 'control: no engine shows the failure message');
  await unmount(root);
}

console.log('read-aloud control checks passed');
