// 3-Layer NPC Personality (MVU_Game_Maker) + 3-Tier Deterministic Wants (NarrativeEngine-P).
// Static Traits impose an immutable ceiling so smooth prose cannot instantly rewrite a stubborn NPC,
// and conflictActive locks betrayal/hostility until concrete amends or leverage resolve it.

const TRAIT_CEILINGS = {
  stubborn: 1,
  suspicious: 1,
  zealot: 1,
  cautious: 2,
  greedy: 2,
  pragmatic: 2,
  warm: 3,
  trusting: 3,
};

const SHORT_WANTS = [
  'finish the current shift without drawing guild scrutiny',
  'keep the ledger dry and out of sight',
  'collect a fair drink or warm meal before dusk',
  'test whether the newcomer knows the local code',
  'watch the doorway for a familiar rival',
  'trade a minor rumor for useful news',
];

const MEDIUM_WANTS = [
  { id: 'clear_debt', label: 'Clear a quiet debt with the harbor brokers', progress: 0, max: 4 },
  { id: 'secure_route', label: 'Keep Berth 4 shipments moving undisturbed', progress: 0, max: 4 },
  { id: 'find_witness', label: 'Locate a reliable witness to back their account', progress: 0, max: 4 },
  { id: 'protect_ward', label: 'Shield an ally from Vanguard inquiries', progress: 0, max: 4 },
];

const LONG_WANTS = [
  'Earn enough coin to retire beyond the Crossing gates',
  'Expose corruption inside the customs guild without losing their badge',
  'Secure safe passage across the Rift to Helios-9',
  'Keep their neighborhood autonomous from faction levies',
];

export function createNpcPersonality(name, opts = {}, random = Math.random) {
  const staticTraits = Array.isArray(opts.staticTraits) && opts.staticTraits.length
    ? opts.staticTraits.map(t => String(t).toLowerCase())
    : ['cautious'];
  const ceiling = Math.min(...staticTraits.map(t => TRAIT_CEILINGS[t] ?? 2));
  const wants = rollNpcWants(opts.wants || {}, random);
  return {
    name: String(name || 'Stranger').trim(),
    staticTraits,
    maxShiftPerTurn: Math.max(1, ceiling),
    dispositions: {
      trust: Number(opts.trust) || 0,
      respect: Number(opts.respect) || 0,
      fear: Number(opts.fear) || 0,
    },
    pulse: opts.pulse || 'steady',
    conflictActive: Boolean(opts.conflictActive),
    conflictReason: opts.conflictReason || '',
    requiredAmends: opts.requiredAmends || '',
    wants,
  };
}

export function rollNpcWants(existing = {}, random = Math.random) {
  const pick = (arr) => arr[Math.floor(random() * arr.length) % arr.length];
  return {
    shortWant: existing.shortWant || pick(SHORT_WANTS),
    mediumWant: existing.mediumWant || { ...pick(MEDIUM_WANTS) },
    longWant: existing.longWant || pick(LONG_WANTS),
  };
}

export function tickNpcMediumWant(personality, random = Math.random) {
  if (!personality?.wants?.mediumWant) return personality;
  const roll = Math.floor(random() * 6) + 1;
  if (roll < 5) return personality;
  const mw = personality.wants.mediumWant;
  const nextProgress = Math.min(mw.max || 4, (mw.progress || 0) + 1);
  return {
    ...personality,
    wants: {
      ...personality.wants,
      shortWant: SHORT_WANTS[Math.floor(random() * SHORT_WANTS.length) % SHORT_WANTS.length],
      mediumWant: { ...mw, progress: nextProgress, completed: nextProgress >= (mw.max || 4) },
    },
  };
}

export function applyDispositionShift(personality, { trust = 0, respect = 0, fear = 0, pulse = null } = {}) {
  if (!personality) return personality;
  const cap = personality.maxShiftPerTurn || 2;
  const clampDelta = (d) => Math.max(-cap, Math.min(cap, Math.round(Number(d) || 0)));
  let dTrust = clampDelta(trust);
  let dRespect = clampDelta(respect);
  const dFear = clampDelta(fear);
  // Active betrayal/conflict locks positive trust/respect gains until resolved via concrete amends.
  if (personality.conflictActive) {
    if (dTrust > 0) dTrust = 0;
    if (dRespect > 0) dRespect = 0;
  }
  const clampStat = (v) => Math.max(-10, Math.min(10, v));
  return {
    ...personality,
    dispositions: {
      trust: clampStat((personality.dispositions?.trust || 0) + dTrust),
      respect: clampStat((personality.dispositions?.respect || 0) + dRespect),
      fear: clampStat((personality.dispositions?.fear || 0) + dFear),
    },
    pulse: pulse || (personality.conflictActive ? 'hostile' : personality.pulse),
  };
}

export function triggerNpcConflict(personality, reason = 'betrayal', requiredAmends = 'concrete restitution or proof') {
  if (!personality) return personality;
  return {
    ...personality,
    conflictActive: true,
    conflictReason: String(reason || 'betrayal').slice(0, 120),
    requiredAmends: String(requiredAmends || 'concrete restitution').slice(0, 120),
    pulse: 'hostile',
    dispositions: {
      ...personality.dispositions,
      trust: Math.max(-10, (personality.dispositions?.trust || 0) - 3),
    },
  };
}

export function resolveNpcConflict(personality, { amendsMet = false } = {}) {
  if (!personality?.conflictActive || !amendsMet) return personality;
  return {
    ...personality,
    conflictActive: false,
    conflictReason: '',
    requiredAmends: '',
    pulse: 'guarded',
  };
}
