// Unified output safety & quality guard across all narrator and specialist routes.

const REFUSAL_RE = /^(?:i(?:'m| am) sorry[, ]+)?\s*i (?:can(?:not|'t)|am unable to) (?:assist|help|continue|write|provide|fulfill|generate|comply)/i;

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
  const stripped = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const issues = [];
  const refusal = REFUSAL_RE.test(stripped);
  if (refusal) issues.push('refusal');
  if (/<think>/i.test(raw)) issues.push('think_leak');
  if (!expectJson && hasSentenceLoop(stripped)) issues.push('repetition_loop');
  if (!stripped) issues.push('empty');
  return {
    ok: !refusal && stripped.length > 0,
    refusal,
    issues,
  };
}
