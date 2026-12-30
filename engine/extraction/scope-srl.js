/**
 * ConText / NegEx Scoped Polarity, TimeML SLINK Modality, and Fillmore FrameNet RPG SRL
 * (Volume 2, Frontier 4.1).
 * Distinguishes negated actions, hypotheticals, conditionals, and pseudo-triggers
 * ("not only did I take the key") before state mutations commit.
 */

const PSEUDO_NEGATIONS = [
  /\bnot only\b/i,
  /\bno wonder\b/i,
  /\bno longer afraid to\b/i,
  /\bwithout hesitation\b/i,
  /\bwithout fail\b/i,
];

const NEGATION_TRIGGERS = [
  /\b(?:do not|don't|did not|didn't|never|refuse to|refuses to|decline to|won't|will not|cannot|can't|not)\b/i,
];

const HYPOTHETICAL_SLINKS = [
  /\b(?:if|might|could|would|should|maybe|perhaps|threaten to|threatens to|plan to|plans to|wonder if|pretend to)\b/i,
];

const TERMINATORS = /\b(?:but|however|though|although|instead|yet|except)\b|[.;!?]/i;

const RPG_FRAMES = [
  { frame: 'Transfer', regex: /\b(give|gives|gave|hand|hands|handed|take|takes|took|steal|stole|pay|paid)\b/i },
  { frame: 'Attack', regex: /\b(attack|attacks|attacked|strike|strikes|struck|stab|stabs|stabbed|shoot|shot|slash|slashed)\b/i },
  { frame: 'Contract', regex: /\b(accept|accepts|accepted|agree|agreed|sign|signed|swear|swore|deal)\b/i },
  { frame: 'Inspect', regex: /\b(inspect|examine|look at|read|check|study|search)\b/i },
  { frame: 'Move', regex: /\b(walk|go|head|enter|leave|flee|climb|cross)\b/i },
];

/**
 * Split text into clause spans terminated by ConText terminators ("but", "however", punctuation).
 */
export function splitScopedClauses(text = '') {
  const raw = String(text || '').trim();
  if (!raw) return [];
  const parts = [];
  let cursor = 0;
  const regex = new RegExp(TERMINATORS.source, 'gi');
  let match;
  while ((match = regex.exec(raw)) !== null) {
    const end = match.index;
    const slice = raw.slice(cursor, end).trim();
    if (slice) parts.push({ text: slice, terminator: match[0] });
    cursor = match.index + match[0].length;
  }
  const tail = raw.slice(cursor).trim();
  if (tail) parts.push({ text: tail, terminator: null });
  return parts;
}

/**
 * Analyze a player utterance or narrative sentence for ConText polarity,
 * TimeML SLINK modality (asserted / negated / hypothetical), and Fillmore FrameNet RPG roles.
 */
export function analyzeScopedSrl(text = '') {
  const clauses = splitScopedClauses(text);
  const analyzed = clauses.map((clause) => {
    let scrubbed = clause.text;
    let pseudoNegation = false;
    for (const pseudo of PSEUDO_NEGATIONS) {
      if (pseudo.test(scrubbed)) {
        pseudoNegation = true;
        scrubbed = scrubbed.replace(pseudo, ' ');
      }
    }

    const isNegated = NEGATION_TRIGGERS.some((re) => re.test(scrubbed));
    const isHypothetical = HYPOTHETICAL_SLINKS.some((re) => re.test(scrubbed));
    const modality = isNegated ? 'negated' : isHypothetical ? 'hypothetical' : 'asserted';

    let frame = 'Other';
    let predicate = null;
    for (const spec of RPG_FRAMES) {
      const m = clause.text.match(spec.regex);
      if (m) {
        frame = spec.frame;
        predicate = m[1].toLowerCase();
        break;
      }
    }

    return {
      text: clause.text,
      frame,
      predicate,
      modality,
      pseudoNegation,
      mutatesWorld: modality === 'asserted' && frame !== 'Inspect' && frame !== 'Other',
    };
  });

  return {
    clauses: analyzed,
    hasAssertedMutation: analyzed.some((c) => c.mutatesWorld),
    hasNegation: analyzed.some((c) => c.modality === 'negated'),
    hasHypothetical: analyzed.some((c) => c.modality === 'hypothetical'),
  };
}
