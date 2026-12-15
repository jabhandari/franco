// Inline markup for authored lesson text (Content Redesign, FRA-295).
// Only two markers are interpreted: **bold** and *italic*. They may nest
// (***both***). Text with unbalanced markers renders as plain text with the
// markers kept, so a typo never hides or restyles part of a lesson.

export type RichTextSegment = { text: string; bold: boolean; italic: boolean };

export function parseRichText(source: string): RichTextSegment[] {
  const segments: RichTextSegment[] = [];
  let bold = false;
  let italic = false;
  let buffer = '';
  const flush = () => {
    if (!buffer) return;
    const last = segments.at(-1);
    if (last && last.bold === bold && last.italic === italic) last.text += buffer;
    else segments.push({ text: buffer, bold, italic });
    buffer = '';
  };
  for (let index = 0; index < source.length; index += 1) {
    if (source.startsWith('**', index)) {
      flush();
      bold = !bold;
      index += 1;
    } else if (source[index] === '*') {
      flush();
      italic = !italic;
    } else buffer += source[index];
  }
  flush();
  if (bold || italic) return source ? [{ text: source, bold: false, italic: false }] : [];
  return segments;
}

/** The text a reader hears or a search indexes: markers removed. */
export function plainRichText(source: string): string {
  return parseRichText(source).map(segment => segment.text).join('');
}
