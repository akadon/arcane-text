// Blades in the Dark-inspired Abstract Gear Load, Mid-Scene Flashbacks & Zone Claims.

export const GEAR_LOAD_TIERS = {
  light: { id: 'light', label: 'Light (3 slots · Quiet)', slots: 3, stealthMod: 1 },
  normal: { id: 'normal', label: 'Normal (5 slots · Balanced)', slots: 5, stealthMod: 0 },
  heavy: { id: 'heavy', label: 'Heavy (7 slots · Conspicuous)', slots: 7, stealthMod: -1 },
};

export function resolveFlashback(state = {}, description = '', { cost = 'strain', tier = 'minor' } = {}) {
  const text = String(description || '').trim();
  if (!text) return { ok: false, reason: 'Describe what you prepared earlier.' };
  const amount = tier === 'major' ? 2 : 1;

  if (cost === 'spark') {
    const spark = Number(state.fate?.spark) || 0;
    if (spark < amount) return { ok: false, reason: `Needs ${amount} Spark (you have ${spark}).` };
    return {
      ok: true,
      costKind: 'spark',
      costAmount: amount,
      patch: { sparkDelta: -amount },
      summary: `Flashback (-${amount} Spark): ${text}`,
    };
  }

  const curStrain = Number(state.strain?.mind) || 0;
  if (curStrain + amount > 6) return { ok: false, reason: 'Mind Strain is already at maximum.' };
  return {
    ok: true,
    costKind: 'strain',
    costAmount: amount,
    patch: { strainTrack: 'mind', strainDelta: amount },
    summary: `Flashback (+${amount} Mind Strain): ${text}`,
  };
}

export function computeZoneClaimBonuses(state = {}) {
  const owned = Boolean(state.safehouse?.owned);
  const upgrades = Array.isArray(state.safehouse?.upgrades) ? state.safehouse.upgrades : [];
  const alliedFactions = (state.factions || []).filter(f => (Number(f.standing) || 0) >= 3).length;
  return {
    travelDiscountPct: Math.min(35, (owned ? 10 : 0) + alliedFactions * 5),
    salvageBonus: upgrades.includes('forge') ? 1 : 0,
    retaliationRisk: alliedFactions >= 2 ? 'elevated' : 'low',
  };
}
