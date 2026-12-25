// Token-budget priority prompt compiler. Keeps high-priority facts intact under pressure.

export function estimateTokens(text = '') {
  return Math.ceil(String(text || '').length / 4);
}

/**
 * Assemble prioritized prompt sections within `maxTokens`.
 * Lower `priority` number = higher importance (1 = critical dice/identity/safety).
 * Returns `{ text, usedTokens, included, dropped }`.
 */
export function compilePrioritySections(sections = [], maxTokens = 900) {
  const valid = (Array.isArray(sections) ? sections : [])
    .filter(s => s && typeof s.content === 'string' && s.content.trim().length > 0)
    .map((s, idx) => ({
      id: s.id || `sec_${idx}`,
      priority: Number.isFinite(s.priority) ? s.priority : 5,
      content: s.content.trim(),
      order: idx,
    }))
    .sort((a, b) => (a.priority - b.priority) || (a.order - b.order));

  let usedTokens = 0;
  const picked = [];
  const dropped = [];
  for (const sec of valid) {
    const cost = estimateTokens(sec.content);
    if (usedTokens + cost <= maxTokens || sec.priority <= 1) {
      picked.push(sec);
      usedTokens += cost;
    } else {
      dropped.push(sec.id);
    }
  }

  picked.sort((a, b) => a.order - b.order);
  return {
    text: picked.map(s => s.content).join('\n\n'),
    usedTokens,
    included: picked.map(s => s.id),
    dropped,
  };
}
