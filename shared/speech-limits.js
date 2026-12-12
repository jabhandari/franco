// The speech limits the page and the server share (FRA-303). The server
// rejects audio longer or larger than these, so every recorder in the app
// stops at them. Keep the server's cap: it protects the shared free Whisper
// quota. There is no environment override; change it here, and the page and
// the server move together.
export const SPEECH_MAX_SECONDS = 60;
export const SPEECH_MAX_BYTES = 8388608;

/** "1 minute", "2 minutes" or "45 seconds": a recording limit in words. */
export function speechLimitLabel(seconds = SPEECH_MAX_SECONDS) {
  if (seconds % 60 === 0) {
    const minutes = seconds / 60;
    return minutes === 1 ? '1 minute' : `${minutes} minutes`;
  }
  return seconds === 1 ? '1 second' : `${seconds} seconds`;
}
