// Read-aloud sentence splitter (FRA-198): one pure function used by both
// the ReadAloud control (one utterance per sentence) and the story reader
// (one highlight span per sentence), so playback and highlighting can
// never drift apart. Sentences end on . ! ? or …, including French spaced
// punctuation ("Tu viens ?") and a closing quote after the mark. A
// fragment ending in a common abbreviation (M., Mme, Dr…) is rejoined
// with the next fragment instead of splitting mid-name — even when the
// abbreviation is not the fragment's first word ("Voici M. Dupont.").
// Blank lines separate paragraphs: splitParagraphs keeps those boundaries
// (the reader restores them under the container's pre-wrap), and
// splitSentences is paragraph-major order, so a flat sentence index
// always matches the same sentence in the paragraph-grouped view.
const ABBREVIATIONS = new Set(['M', 'Mme', 'Mlle', 'Dr', 'St', 'Ste']);

function splitFragment(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const raw = trimmed.match(/[^.!?…]+(?:[.!?…]+\s*["'»)\]]*\s*|$)/g) || [trimmed];
  const sentences: string[] = [];
  for (const piece of raw) {
    const sentence = piece.trim();
    if (!sentence) continue;
    const previous = sentences[sentences.length - 1];
    const lastToken = previous?.split(/\s+/).pop() ?? '';
    if (previous && /^[^.!?…\s]+\.$/.test(lastToken) && ABBREVIATIONS.has(lastToken.slice(0, -1))) {
      sentences[sentences.length - 1] = `${previous} ${sentence}`;
      continue;
    }
    sentences.push(sentence);
  }
  return sentences;
}

export function splitParagraphs(text: string): string[][] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  return trimmed
    .split(/\n\s*\n/)
    .map((paragraph) => splitFragment(paragraph))
    .filter((sentences) => sentences.length > 0);
}

export function splitSentences(text: string): string[] {
  return splitParagraphs(text).flat();
}
