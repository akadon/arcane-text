// Client-side Anti-Slop Prose Hygiene Scanner and Literary Craft Rules.

export const TIER1_SLOP_PHRASES = [
  'delve', 'delves', 'delved', 'delving', 'tapestry', 'unseen realm', 'palpable tension',
  'breath hitched', 'eyes widened', 'shiver ran down', 'chill ran down', 'electricity coursed',
  'hung heavy in the air', 'quietly settled', 'unspoken understanding', 'kaleidoscope of emotions',
  'beacon of hope', 'dance of shadows', 'obsidian depths', 'orchestra of',
];

const NEGATIVE_PARALLELISM_RE = /\b(?:it|this|that)\s+(?:(?:was|is)\s+not|(?:was|is)n['’]t)\s+[^.!?\n]{2,35}\s*[—–-]\s*(?:it|this|that)\s+(?:was|is)\b/gi;

export const ANTI_SLOP_DIRECTIVES = `[ANTI-SLOP CRAFT & PROSE DISCIPLINE]
- Lead with concrete physical sensation, distinctive character gestures, and specific dialogue rather than abstract summary.
- Vary sentence length and rhythm; never resolve ominous tension into cozy reassurance ("the stability trap").
- Forbidden clichés: never use "delve", "tapestry", "palpable", "breath hitched", "eyes widened", "shiver ran down your spine", or negative parallelisms ("It wasn't X — it was Y"). Limit em-dashes to at most 1 per reply.
- Show-Don't-Tell contrast:
  Bad: "Fear hung heavy in the air, making her breath hitch in the ominous tapestry of shadows."
  Good: "The lantern sputtered against damp brick. Mara kept two fingers over her knife-pommel as boots scraped the stair."`;

export function scanProseSlop(prose = '') {
  const text = String(prose || '');
  const lower = text.toLowerCase();
  const issues = [];

  for (const phrase of TIER1_SLOP_PHRASES) {
    if (lower.includes(phrase)) issues.push(`cliche:${phrase}`);
  }
  if (NEGATIVE_PARALLELISM_RE.test(text)) {
    issues.push('negative_parallelism');
  }
  NEGATIVE_PARALLELISM_RE.lastIndex = 0;

  const emDashCount = (text.match(/—/g) || []).length;
  if (emDashCount > 2) issues.push(`excess_em_dash:${emDashCount}`);

  return {
    clean: issues.length === 0,
    hitCount: issues.length,
    issues,
  };
}

export function buildSlopFeedback(slopStats = {}) {
  const last = slopStats?.lastIssues || [];
  if (last.length === 0) return '';
  return `Prose refinement reminder: avoid reusing ${last.slice(0, 3).map(s => s.replace(/^cliche:/, '')).join(', ')} — stay crisp, grounded, and tactile.`;
}
