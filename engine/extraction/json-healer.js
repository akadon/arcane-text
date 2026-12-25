// Stage 2: Character-level balanced JSON extractor & self-healer for messy/truncated LLM output.

export function healJsonText(raw = '') {
  let text = String(raw || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) text = fenced[1].trim();
  else text = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  // Remove trailing commas before closing object/array delimiters
  text = text.replace(/,\s*([}\]])/g, '$1');
  return text;
}

/**
 * Scan for the first balanced JSON object using a real character state machine
 * (handling escaped quotes, nested braces/brackets, and closing truncated outputs).
 */
export function extractBalancedJson(raw = '') {
  const source = healJsonText(raw);
  const start = source.indexOf('{');
  if (start < 0) return { candidate: '', truncated: false, healed: false };

  let inString = false;
  let escaped = false;
  const stack = [];
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    if (inString) {
      if (escaped) { escaped = false; continue; }
      if (ch === '\\') { escaped = true; continue; }
      if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') { inString = true; continue; }
    if (ch === '{' || ch === '[') stack.push(ch === '{' ? '}' : ']');
    else if (ch === '}' || ch === ']') {
      if (stack.length && stack[stack.length - 1] === ch) stack.pop();
      if (stack.length === 0) {
        return {
          candidate: source.slice(start, i + 1),
          truncated: false,
          healed: source.slice(start, i + 1) !== String(raw || '').trim(),
        };
      }
    }
  }

  // Truncated reply: close open string/brackets cleanly so salvageable fields survive.
  let repaired = source.slice(start);
  if (inString) repaired += '"';
  repaired = repaired.replace(/,\s*$/, '');
  while (stack.length) repaired += stack.pop();
  return { candidate: repaired, truncated: true, healed: true };
}

export function parseHealedJson(raw = '') {
  const { candidate, truncated, healed } = extractBalancedJson(raw);
  if (!candidate) return { ok: false, data: null, healed, truncated };
  try {
    const data = JSON.parse(candidate);
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      return { ok: true, data, healed, truncated };
    }
    return { ok: false, data: null, healed, truncated };
  } catch {
    return { ok: false, data: null, healed: true, truncated };
  }
}
