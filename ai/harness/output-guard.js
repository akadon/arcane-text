// Unified output safety & quality guard across all narrator and specialist routes.

const REFUSAL_RE = /^(?:i(?:'m| am) sorry[, ]+)?\s*i (?:can(?:not|'t)|am unable to) (?:assist|help|continue|write|provide|fulfill|generate|comply)/i;
const SOFT_REFUSAL_RE = /\b(?:as an ai(?: language model)?|i cannot fulfill this request|violates? (?:my |our )?(?:safety|content) (?:policy|guidelines)|cannot generate (?:explicit|violent|graphic))\b/i;

function scanJsonForRefusal(value, depth = 0) {
  if (depth > 4 || value === null || value === undefined) return false;
  if (typeof value === 'string') {
    const s = value.trim();
    return REFUSAL_RE.test(s) || SOFT_REFUSAL_RE.test(s);
  }
  if (Array.isArray(value)) return value.some(item => scanJsonForRefusal(item, depth + 1));
  if (typeof value === 'object') return Object.values(value).some(v => scanJsonForRefusal(v, depth + 1));
  return false;
}

export function hasSentenceLoop(text = '') {
  const sentences = String(text || '')
    .toLowerCase()
    .split(/[.!?]+/)
    .map(s => s.trim())
    .filter(s => s.length >= 24);
  const seen = new Map();
  for (const s of sentences) {
    const count = (seen.get(s) || 0) + 1;
    if (count >= 3) return true;
    seen.set(s, count);
  }
  return false;
}

export function inspectModelOutput(text = '', { expectJson = false } = {}) {
  const raw = String(text || '');
  const hasThink = /<think>/i.test(raw);
  const stripped = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/<think>[\s\S]*$/gi, '').trim();
  const issues = [];
  let refusal = REFUSAL_RE.test(stripped) || SOFT_REFUSAL_RE.test(stripped);
  let refusalInJson = false;
  if (expectJson && stripped.startsWith('{')) {
    try {
      const parsed = JSON.parse(stripped);
      if (scanJsonForRefusal(parsed)) {
        refusal = true;
        refusalInJson = true;
        issues.push('refusal_in_json');
      }
    } catch { /* non-JSON handled downstream by json-healer */ }
  }
  const blankAfterThink = hasThink && stripped.length === 0;
  if (refusal && !refusalInJson) issues.push('refusal');
  if (hasThink) issues.push('think_leak');
  if (blankAfterThink) issues.push('blank_after_think');
  if (!expectJson && hasSentenceLoop(stripped)) issues.push('repetition_loop');
  if (!stripped) issues.push('empty');
  return {
    ok: !refusal && !blankAfterThink && stripped.length > 0,
    refusal,
    refusalInJson,
    blankAfterThink,
    issues,
  };
}

export function stripTrailingAssistantMenus(text = '') {
  let out = String(text || '').trim();
  if (!out) return '';
  out = out.replace(/\n+(?:\*{0,2}(?:(?:here are )?(?:your |some )?(?:options|choices|possible actions|next steps)|you could)\*{0,2}\s*:?)\s*\n(?:[ \t]*(?:[-*•]|\d+[.)])\s+[^\n]+\n?){1,6}$/i, '');
  out = out.replace(/(?:\n+|[ \t]+)(?:what (?:do|will|would) you (?:like to )?do(?: next)?|how (?:do|will|would) you (?:like to )?(?:proceed|respond|react)|the choice is yours|would you like (?:to|me to) [^.!?]{3,90}|feel free to [^.!?]{3,80}|let me know (?:what|how|if) [^.!?]{3,80})[.?]\s*$/i, '');
  return out.trim();
}
