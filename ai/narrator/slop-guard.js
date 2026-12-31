// Client-side Anti-Slop Prose Hygiene Scanner and Literary Craft Rules.

export const TIER1_SLOP_PHRASES = [
  'delve', 'delves', 'delved', 'delving', 'tapestry', 'unseen realm', 'palpable tension',
  'breath hitched', 'eyes widened', 'shiver ran down', 'chill ran down', 'electricity coursed',
  'hung heavy in the air', 'quietly settled', 'unspoken understanding', 'kaleidoscope of emotions',
  'beacon of hope', 'dance of shadows', 'obsidian depths', 'orchestra of',
  'a silent promise', 'without missing a beat', 'the air grew thick', 'sent a jolt',
  'a testament to', 'a symphony of', 'lingered in the air', 'couldn\'t help but',
  'let out a breath', 'a flicker of', 'sent a shiver', 'the air was thick',
  'couldn\'t shake the feeling', 'a wave of', 'a mix of',
];

const NEGATIVE_PARALLELISM_RE = /\b(?:it|this|that)\s+(?:(?:was|is)\s+not|(?:was|is)n['’]t)\s+[^.!?\n]{2,35}\s*[—–-]\s*(?:it|this|that)\s+(?:was|is)\b/gi;

export const ANTI_SLOP_DIRECTIVES = `[ANTI-SLOP CRAFT & PROSE DISCIPLINE]
- Write with specific, grounded language instead of melodrama, cliché phrases, or overused metaphors. Lead with concrete physical sensation, distinctive gestures, and natural dialogue rather than abstract summary.
- Prioritize clear sequential logic using strong verbs and conjunctions instead of stacked participle clauses (avoid chaining ", turning and watching while gripping...").
- Vary sentence length and openings (avoid starting 3+ consecutive sentences with "You..." or "The..."). Never resolve ominous tension into cozy reassurance ("the stability trap").
- Avoid em-dashes completely. Use periods, commas, or colons instead.
- Forbidden clichés: never use "delve", "tapestry", "palpable", "breath hitched", "eyes widened", "shiver ran down", "without missing a beat", "the air grew thick", "a testament to", or negative parallelisms ("It wasn't X, it was Y").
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
  if (emDashCount >= 2) issues.push(`excess_em_dash:${emDashCount}`);

  // Detect monotone consecutive sentence openings (e.g. "You step... You see... You hear...")
  const sentences = text.split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(s => s.length > 8);
  if (sentences.length >= 3) {
    const openers = sentences.map(s => (s.match(/^["“]?([A-Za-z]+)/)?.[1] || '').toLowerCase());
    for (let i = 0; i <= openers.length - 3; i += 1) {
      if (openers[i] && openers[i] === openers[i + 1] && openers[i] === openers[i + 2]) {
        issues.push(`repetitive_opener:${openers[i]}`);
        break;
      }
    }
  }

  return {
    clean: issues.length === 0,
    hitCount: issues.length,
    issues,
  };
}

export function buildSlopFeedback(slopStats = {}) {
  const last = slopStats?.lastIssues || [];
  if (last.length === 0) return '';
  const hints = last.slice(0, 3).map((s) => {
    if (s.startsWith('repetitive_opener:')) return `starting consecutive sentences with "${s.split(':')[1]}"`;
    return s.replace(/^cliche:/, '');
  });
  return `Prose refinement reminder: avoid reusing ${hints.join(', ')} — stay crisp, varied, grounded, and tactile.`;
}
