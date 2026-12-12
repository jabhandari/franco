// FRA-303: the page and the server share one speech limit. Every recorder in
// the app must stop at or before the length the server accepts, so a turn is
// never recorded, uploaded and then rejected for being too long.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

process.env.DATABASE_URL ||= 'postgres://unused:unused@127.0.0.1/unused';
delete process.env.SPEECH_MAX_SECONDS;
delete process.env.SPEECH_MAX_BYTES;
const { SPEECH_MAX_BYTES, SPEECH_MAX_SECONDS, speechLimitLabel } = await import('../shared/speech-limits.js');
const { speechConfig } = await import('../server/speech.js');

// The server reads the shared cap, and the environment can't move it either way.
assert.equal(speechConfig().maxSeconds, SPEECH_MAX_SECONDS, 'server cap is the shared cap');
assert.equal(speechConfig().maxBytes, SPEECH_MAX_BYTES, 'server byte cap is the shared cap');
process.env.SPEECH_MAX_SECONDS = String(SPEECH_MAX_SECONDS * 2);
assert.equal(speechConfig().maxSeconds, SPEECH_MAX_SECONDS, 'the environment cannot raise the cap');
process.env.SPEECH_MAX_SECONDS = '30';
process.env.SPEECH_MAX_BYTES = '1024';
assert.equal(speechConfig().maxSeconds, SPEECH_MAX_SECONDS, 'the environment cannot lower the cap below what recorders allow');
assert.equal(speechConfig().maxBytes, SPEECH_MAX_BYTES, 'the environment cannot lower the byte cap');
delete process.env.SPEECH_MAX_SECONDS;
delete process.env.SPEECH_MAX_BYTES;

// Every recorder stops at or before the server cap.
const root = new URL('..', import.meta.url).pathname;
const hook = readFileSync(join(root, 'src/hooks/useAudioRecorder.ts'), 'utf8');
assert.match(hook, /export function useAudioRecorder\(maxSeconds: number = SPEECH_MAX_SECONDS\)/, 'the recorder defaults to the shared cap');
assert.match(hook, /recorded\.size>SPEECH_MAX_BYTES/, 'the recorder checks the shared byte cap');

function sources(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(jsx?|tsx?)$/.test(name) ? [path] : [];
  });
}
const calls = [];
for (const file of sources(join(root, 'src'))) {
  const text = readFileSync(file, 'utf8');
  for (const match of text.matchAll(/(?<!function )useAudioRecorder\(([^)]*)\)/g)) {
    calls.push({ file: relative(root, file), arg: match[1].trim() });
  }
}
assert.ok(calls.length >= 5, `found the recorder callers (${calls.length})`);
for (const { file, arg } of calls) {
  if (arg === '' || arg === 'SPEECH_MAX_SECONDS') continue;
  assert.match(arg, /^\d+$/, `${file}: pass SPEECH_MAX_SECONDS or a number, not ${arg}`);
  assert.ok(Number(arg) <= SPEECH_MAX_SECONDS, `${file}: records ${arg}s but the server accepts ${SPEECH_MAX_SECONDS}s`);
}

// The conversation page records each turn up to the cap and says so.
const conversation = readFileSync(join(root, 'src/views/Conversation.tsx'), 'utf8');
assert.match(conversation, /useAudioRecorder\(SPEECH_MAX_SECONDS\)/, 'conversation turns stop at the shared cap');
assert.match(conversation, /up to \$\{speechLimitLabel\(\)\} a turn/, 'the composer note names the shared cap');

// The limit in words.
assert.equal(speechLimitLabel(), '1 minute');
assert.equal(speechLimitLabel(120), '2 minutes');
assert.equal(speechLimitLabel(45), '45 seconds');
assert.equal(speechLimitLabel(1), '1 second');

console.log(`speech limits: ${calls.length} recorders within ${SPEECH_MAX_SECONDS}s`);
