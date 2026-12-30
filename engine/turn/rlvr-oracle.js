/**
 * GRPO / RLVR Verifiable Reward Oracle (Volume 2, Frontier 2.3).
 * Uses Arcane Text's deterministic validators to compute a zero-hallucination
 * composite reward R(x) for training local 8B-14B Council/Extractor LoRAs:
 *   R(x) = w1*r_fmt + w2*r_gate + w3*r_epistemic + w4*r_consent - w5*r_slop
 */

const DEFAULT_WEIGHTS = Object.freeze({
  fmt: 0.25,
  gate: 0.25,
  epistemic: 0.2,
  consent: 0.2,
  slop: 0.1,
});

const CLICHE_PATTERNS = [
  /\bshiver down (?:your|his|her|their) spine\b/i,
  /\bsmell of ozone\b/i,
  /\bwhat do you do next\?\s*$/i,
  /\blet's dive into\b/i,
  /\ba testament to\b/i,
];

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Score a single rollout completion deterministically across all 5 verifier dimensions.
 */
export function scoreRlvrRollout(rollout = {}, weights = DEFAULT_WEIGHTS) {
  const w = { ...DEFAULT_WEIGHTS, ...weights };
  const prose = String(rollout.prose || '');
  const jsonRepairCount = Math.max(0, Number(rollout.jsonRepairCount || 0));
  const clampedFields = Math.max(0, Number(rollout.clampedFieldCount || 0));
  const hiddenSecrets = Array.isArray(rollout.hiddenSecrets) ? rollout.hiddenSecrets : [];
  const isCalmOrNegated = Boolean(rollout.isCalmOrNegated);
  const triggeredSpuriousConsent = Boolean(rollout.spuriousOfferAccept || rollout.spuriousAmbush);

  // r_fmt: 1.0 when canonical delta parsed cleanly with zero JSON repair
  const rFmt = rollout.parseOk === false ? 0 : clamp(1 - jsonRepairCount * 0.35, 0, 1);

  // r_gate: penalizes fields clamped or stripped by schema-gate
  const rGate = clamp(1 - clampedFields * 0.25, 0, 1);

  // r_epistemic: penalizes hidden-secret leakage in prose
  const lowerProse = prose.toLowerCase();
  const leakedSecrets = hiddenSecrets.filter((s) => s && lowerProse.includes(String(s).toLowerCase()));
  const rEpistemic = leakedSecrets.length === 0 ? 1 : clamp(1 - leakedSecrets.length * 0.5, 0, 1);

  // r_consent: enforces Invariant #4 (no spurious offer accept or ambush on calm/negated turns)
  const rConsent = isCalmOrNegated && triggeredSpuriousConsent ? 0 : 1;

  // r_slop: normalized cliché density penalty (0 = clean, 1 = heavy slop)
  const clicheHits = CLICHE_PATTERNS.reduce((acc, re) => acc + (re.test(prose) ? 1 : 0), 0);
  const rSlop = clamp(clicheHits * 0.35, 0, 1);

  const reward = Number(
    (w.fmt * rFmt + w.gate * rGate + w.epistemic * rEpistemic + w.consent * rConsent - w.slop * rSlop).toFixed(4)
  );

  return {
    reward,
    components: {
      rFmt: Number(rFmt.toFixed(3)),
      rGate: Number(rGate.toFixed(3)),
      rEpistemic: Number(rEpistemic.toFixed(3)),
      rConsent,
      rSlop: Number(rSlop.toFixed(3)),
    },
    leakedSecrets,
    clicheHits,
  };
}

/**
 * Compute GRPO group-relative normalized advantages across a batch of rollouts.
 */
export function computeGroupAdvantages(rollouts = [], weights = DEFAULT_WEIGHTS) {
  const scored = rollouts.map((r) => scoreRlvrRollout(r, weights));
  if (scored.length === 0) return [];
  const mean = scored.reduce((s, item) => s + item.reward, 0) / scored.length;
  const variance = scored.reduce((s, item) => s + (item.reward - mean) ** 2, 0) / scored.length;
  const std = Math.sqrt(variance) || 1e-6;

  return scored.map((item, idx) => ({
    index: idx,
    ...item,
    advantage: Number(((item.reward - mean) / std).toFixed(4)),
  }));
}
