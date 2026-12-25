// Pass-4 Tag-Driven Elemental & Nanite Zone Chemistry Engine
// Pure deterministic JavaScript (< 1 ms/turn) bridging DOS2/Noita material tags onto D&D 5e saves.

export const ZONE_LANES = ['near', 'mid', 'far'];

const REACTION_RULES = [
  {
    id: 'ignite_volatile',
    triggers: ['fire'],
    matches: ['oil', 'poison', 'fey_pollen', 'thorn_spores'],
    resultSurface: 'fire',
    resultCloud: 'smoke',
    duration: 3,
    damageDice: '2d6',
    damageType: 'fire',
    saveAbility: 'dex',
    saveDc: 13,
    status: 'burning',
    summary: 'Volatile ignition! Flames erupt into a blinding smoke cloud (2d6 fire, DC 13 DEX half; ranged disadvantage).',
  },
  {
    id: 'electrify_wet',
    triggers: ['electric', 'lightning'],
    matches: ['water', 'blood', 'steam', 'nanite_mist'],
    resultSurface: 'electrified_water',
    resultCloud: 'static_cloud',
    duration: 2,
    damageDice: '1d6',
    damageType: 'lightning',
    saveAbility: 'con',
    saveDc: 13,
    status: 'stunned',
    breakbarMultiplier: 2,
    summary: 'Arc discharge chains across the wet zone (+1d6 lightning, DC 13 CON or stunned 1r; 2x stagger vs synth foes).',
  },
  {
    id: 'steam_quench',
    triggers: ['fire'],
    matches: ['water', 'ice'],
    resultSurface: null,
    resultCloud: 'steam',
    duration: 2,
    damageDice: null,
    damageType: null,
    saveAbility: null,
    saveDc: null,
    status: 'obscured',
    summary: 'Hissing steam cloud billows across the lane, clearing burn/freeze and breaking line of sight (primed for lightning).',
  },
  {
    id: 'flash_freeze',
    triggers: ['cold', 'ice'],
    matches: ['water', 'blood', 'steam'],
    resultSurface: 'ice',
    resultCloud: null,
    duration: 2,
    damageDice: '1d6',
    damageType: 'cold',
    saveAbility: 'dex',
    saveDc: 13,
    status: 'prone',
    summary: 'Flash-freeze turns the floor to slick ice (1d6 cold, DC 13 DEX or knocked prone).',
  },
  {
    id: 'nanite_bloom_surge',
    triggers: ['nanite', 'arcane', 'hex'],
    matches: ['fey_pollen', 'thorn_spores', 'blood'],
    resultSurface: 'rift_bloom',
    resultCloud: 'nanite_mist',
    duration: 3,
    damageDice: '1d8',
    damageType: 'force',
    saveAbility: 'con',
    saveDc: 14,
    status: 'hex_primed',
    summary: 'Rift-nanite resonance! Bio-magic fuses into iridescent mist (1d8 force, DC 14 CON or +1 Hex Strain).',
  },
  {
    id: 'douse_fire',
    triggers: ['water'],
    matches: ['fire'],
    resultSurface: 'water',
    resultCloud: 'steam',
    duration: 2,
    damageDice: null,
    damageType: null,
    saveAbility: null,
    saveDc: null,
    status: null,
    summary: 'Water quenches the flames into a dense steam veil.',
  },
];

export function createZoneChemistryState() {
  return {
    near: { surface: null, cloud: null, surfaceTurns: 0, cloudTurns: 0, stains: [] },
    mid: { surface: null, cloud: null, surfaceTurns: 0, cloudTurns: 0, stains: [] },
    far: { surface: null, cloud: null, surfaceTurns: 0, cloudTurns: 0, stains: [] },
  };
}

export function normalizeLane(lane = 'near') {
  const key = String(lane || 'near').toLowerCase().trim();
  return ZONE_LANES.includes(key) ? key : 'near';
}

export function inferChemistryTagFromCommand(command = '') {
  const lower = String(command || '').toLowerCase();
  if (/\b(fire|flame|burn|ignis|fireball|torch|bomb|ember)\b/.test(lower)) return 'fire';
  if (/\b(lightning|shock|arc|volt|spark|electric|emp|plasma)\b/.test(lower)) return 'electric';
  if (/\b(frost|ice|cold|freeze|blizzard|ray of frost)\b/.test(lower)) return 'ice';
  if (/\b(water|splash|tidal|douse|rain|flood)\b/.test(lower)) return 'water';
  if (/\b(oil|grease|pitch|tar)\b/.test(lower)) return 'oil';
  if (/\b(poison|venom|acid|toxic)\b/.test(lower)) return 'poison';
  if (/\b(pollen|spore|briar|thorn|fey)\b/.test(lower)) return 'fey_pollen';
  if (/\b(nanite|chrome|rift|cyber|synth)\b/.test(lower)) return 'nanite';
  return null;
}

export function applyZoneChemistry(chemistryState, lane = 'near', incomingTag = '') {
  const tag = String(incomingTag || '').toLowerCase().trim();
  const base = chemistryState && typeof chemistryState === 'object'
    ? { ...createZoneChemistryState(), ...chemistryState }
    : createZoneChemistryState();
  const key = normalizeLane(lane);
  const current = { ...(base[key] || { surface: null, cloud: null, surfaceTurns: 0, cloudTurns: 0, stains: [] }) };
  if (!tag) return { state: base, reaction: null };

  const existingTags = [current.surface, current.cloud].filter(Boolean);
  const rule = REACTION_RULES.find(
    r => r.triggers.includes(tag) && r.matches.some(m => existingTags.includes(m)),
  );

  if (rule) {
    const nextZone = {
      ...current,
      surface: rule.resultSurface !== undefined ? rule.resultSurface : current.surface,
      surfaceTurns: rule.resultSurface ? rule.duration : 0,
      cloud: rule.resultCloud !== undefined ? rule.resultCloud : current.cloud,
      cloudTurns: rule.resultCloud ? rule.duration : 0,
      stains: [...new Set([...(current.stains || []), rule.status].filter(Boolean))].slice(-4),
    };
    return {
      state: { ...base, [key]: nextZone },
      reaction: {
        id: rule.id,
        lane: key,
        trigger: tag,
        damageDice: rule.damageDice,
        damageType: rule.damageType,
        saveAbility: rule.saveAbility,
        saveDc: rule.saveDc,
        status: rule.status,
        breakbarMultiplier: rule.breakbarMultiplier || 1,
        summary: rule.summary,
      },
    };
  }

  // No reaction — seed a surface or cloud directly for 2–3 rounds.
  const isCloud = ['steam', 'smoke', 'nanite_mist', 'fey_pollen', 'thorn_spores'].includes(tag);
  const nextZone = isCloud
    ? { ...current, cloud: tag, cloudTurns: 3 }
    : { ...current, surface: tag, surfaceTurns: 3 };
  return {
    state: { ...base, [key]: nextZone },
    reaction: null,
  };
}

export function tickZoneChemistry(chemistryState) {
  const base = chemistryState && typeof chemistryState === 'object'
    ? chemistryState
    : createZoneChemistryState();
  const next = {};
  for (const lane of ZONE_LANES) {
    const z = base[lane] || { surface: null, cloud: null, surfaceTurns: 0, cloudTurns: 0, stains: [] };
    const surfaceTurns = Math.max(0, (z.surfaceTurns || 0) - 1);
    const cloudTurns = Math.max(0, (z.cloudTurns || 0) - 1);
    next[lane] = {
      surface: surfaceTurns > 0 ? z.surface : null,
      cloud: cloudTurns > 0 ? z.cloud : null,
      surfaceTurns,
      cloudTurns,
      stains: (surfaceTurns > 0 || cloudTurns > 0) ? (z.stains || []) : [],
    };
  }
  return next;
}

export function summarizeZoneChemistry(chemistryState) {
  if (!chemistryState || typeof chemistryState !== 'object') return '';
  const parts = [];
  for (const lane of ZONE_LANES) {
    const z = chemistryState[lane];
    if (!z) continue;
    const tokens = [];
    if (z.surface) tokens.push(`${z.surface}(${z.surfaceTurns || 1}r)`);
    if (z.cloud) tokens.push(`${z.cloud} cloud(${z.cloudTurns || 1}r)`);
    if (tokens.length > 0) parts.push(`${lane.toUpperCase()}: ${tokens.join(' + ')}`);
  }
  return parts.join(' | ');
}
