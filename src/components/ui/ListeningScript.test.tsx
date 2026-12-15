// Listening script interaction tests (Content Redesign, FRA-297), with the
// same speech doubles as ReadAloud.test.tsx: no real audio or browser.
import { JSDOM } from 'jsdom';
import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ListeningScript } from './ListeningScript';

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

const LINES = [{ speaker: 'A', text: 'Je monte dans le *bus*.' }, { speaker: 'B', text: 'Je descends à Berri.' }];
const container = document.createElement('div');
document.body.appendChild(container);
const root = createRoot(container);
await act(async () => { root.render(React.createElement(ListeningScript, { lines: LINES })); });

const transcript = container.querySelector('ol.v2-listening-script__transcript');
assert(transcript?.hasAttribute('hidden') ?? false, 'transcript starts hidden');
const toggle = () => [...container.querySelectorAll('button')].find(button => /transcript/i.test(button.textContent ?? ''));
assert(toggle()?.getAttribute('aria-expanded') === 'false', 'toggle reports collapsed');

await act(async () => { clickButton(container, 'Play the listening script'); });
assert(speech.spoken[0]?.text === 'Je monte dans le bus.', 'script plays without markup or speaker labels');
const cancelsWhilePlaying = speech.cancelCalls;

await act(async () => { toggle()?.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
assert(!transcript?.hasAttribute('hidden'), 'show transcript reveals the lines');
assert(container.querySelectorAll('.v2-listening-script__speaker').length === 2, 'speaker labels shown');
await act(async () => { toggle()?.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
assert(transcript?.hasAttribute('hidden') ?? false, 'hide transcript hides the lines again');
assert(speech.cancelCalls === cancelsWhilePlaying, 'toggling the transcript never cancels playback');
assert(speech.current?.text === 'Je monte dans le bus.', 'script is still speaking after toggling');
assert([...container.querySelectorAll('button')].some(button => button.textContent === 'Pause'), 'control still shows Pause while playing');

// Replaying one line cancels the script; the script control must show it paused.
await act(async () => { clickButton(container, 'Hear pronunciation of Je descends à Berri.'); });
assert(speech.current?.text === 'Je descends à Berri.', 'line replay speaks just that line');
assert([...container.querySelectorAll('button')].some(button => button.textContent === 'Resume'), 'script control shows Resume after another control cancels it');

await act(async () => { root.unmount(); });
console.log('listening script checks passed');
