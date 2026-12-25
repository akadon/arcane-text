// Stage 1: Span tokenizer that separates narrator prose from dialogue, thought, OOC, and tags.
// Mechanical entity detectors scan ONLY `narration` spans so quoted gold or animal similes never misfire.

const SPAN_RE = /((?:\[[^\]]+\])|(?:\([^()\n]{2,160}\))|(?:[“"][^”"\n]*[”"])|(?:\*[^*\n]{2,120}\*))/g;

export function segmentProseSpans(text = '') {
  const source = String(text || '');
  const spans = [];
  let cursor = 0;
  for (const match of source.matchAll(SPAN_RE)) {
    const start = match.index ?? 0;
    if (start > cursor) {
      spans.push({ kind: 'narration', text: source.slice(cursor, start), start, end: start });
    }
    const token = match[0];
    const kind = token.startsWith('[') ? 'tag'
      : token.startsWith('(') ? 'ooc'
        : token.startsWith('*') ? 'thought'
          : 'dialogue';
    spans.push({ kind, text: token, start, end: start + token.length });
    cursor = start + token.length;
  }
  if (cursor < source.length) {
    spans.push({ kind: 'narration', text: source.slice(cursor), start: cursor, end: source.length });
  }
  return spans;
}

/**
 * Replace non-narration spans (dialogue, thought, OOC) with equal-length spaces so
 * character offsets stay aligned and regex detectors only see narrator prose.
 */
export function maskNonNarration(text = '') {
  return segmentProseSpans(text)
    .map(span => (span.kind === 'narration' ? span.text : ' '.repeat(span.text.length)))
    .join('');
}

export function extractDialogueSpans(text = '') {
  return segmentProseSpans(text)
    .filter(span => span.kind === 'dialogue')
    .map(span => span.text);
}
