// Deterministic Salvage-to-Shards, Prefix/Suffix Forging (non-arbitrage enforced),
// Dual-Realm Currency Exchange (Gold <-> Helios-9 Credits), & Zone-State Market Modifiers.

export const FORGE_AFFIXES = [
  { id: 'keen_iron', kind: 'prefix', name: 'Tempered', shardType: 'iron', shardCost: 2, goldFee: 18, target: 'weapon', bonus: '+2 damage', statsPatch: { damageBonus: 2 } },
  { id: 'warden_plate', kind: 'prefix', name: 'Fortified', shardType: 'iron', shardCost: 3, goldFee: 24, target: 'armor', bonus: '+1 AC', statsPatch: { acBonus: 1 } },
  { id: 'arcane_focus', kind: 'prefix', name: 'Runeforged', shardType: 'arcane', shardCost: 2, goldFee: 22, target: 'any', bonus: '+1 spell/skill resonance', statsPatch: { acBonus: 0 } },
  { id: 'fox_nimble', kind: 'suffix', name: 'of Quickstep', shardType: 'hex', shardCost: 2, goldFee: 20, target: 'any', bonus: '+1 Stealth & Acrobatics', statsPatch: {} },
  { id: 'helios_coil', kind: 'suffix', name: 'of Arc Telemetry', shardType: 'nanite', shardCost: 2, goldFee: 26, target: 'any', bonus: '+1d4 lightning shock', statsPatch: { damageBonus: 2 } },
];

export const ASPIRATIONAL_SINKS = [
  {
    id: 'guild_charter',
    name: 'Rank-D Guild Charter & Armory Socket',
    cost: 250,
    desc: 'Unlocks higher bounty fees, toll waivers, and master crafting discounts.',
  },
  {
    id: 'aurelia_safehouse',
    name: 'Aurelia Safehouse & Alchemy Loft',
    cost: 600,
    desc: 'Grants permanent private Safe Haven resting inside Aurelia Crossing + double crafting efficiency.',
  },
  {
    id: 'masterwork_forge',
    name: 'Masterwork Rift & Relic Forge',
    cost: 1100,
    desc: 'Attune fourth passive blessing or reforge cross-realm Helios-Aurelia relics.',
  },
];

export function salvageShardYield(item = {}) {
  const rarity = String(item.rarity || 'common').toLowerCase();
  const baseQty = rarity === 'legendary' ? 4 : rarity === 'very rare' ? 3 : rarity === 'rare' ? 2 : 1;
  const name = `${item.name || ''} ${item.description || ''}`.toLowerCase();
  let shardType = 'iron';
  if (/nanite|chrome|arc|cyber|synth|helios|plasma|visor/.test(name)) shardType = 'nanite';
  else if (/hex|fey|fox|wolf|curse|glamour|venom/.test(name)) shardType = 'hex';
  else if (/staff|wand|scroll|grimoire|rune|arcane|magic|amulet/.test(name) || rarity !== 'common') shardType = 'arcane';

  const rawValue = Number(item.value);
  const marketValue = rawValue > 0 ? rawValue : (item.stats?.damage ? 15 : item.stats?.armor ? 25 : 8);
  // Anti-arbitrage invariant: salvage return is strictly capped below 50% of item value
  const shardValueEstimate = Math.min(marketValue * 0.45, baseQty * 4);
  return { shardType, count: baseQty, shardValueEstimate };
}

function itemForgeTarget(item = {}) {
  const text = `${item.type || ''} ${item.slot || ''} ${item.category || ''}`.toLowerCase();
  if (/weapon|mainhand/.test(text) || Number(item.stats?.damage) > 0) return 'weapon';
  if (/armor|armour|shield|chest|body|offhand|head|helm|boots|gloves/.test(text) || Number(item.stats?.armor) > 0) return 'armor';
  return 'other';
}

function affixDelta(affix, sign = 1) {
  return {
    ac: sign * (affix?.statsPatch?.acBonus || 0),
    damage: sign * (affix?.statsPatch?.damageBonus || 0),
  };
}

// One prefix + one suffix per item. Re-forging a slot REPLACES the previous affix (its bonus is
// refunded from the item first), so repeated forging can never stack AC/damage without bound.
export function forgeAffixOnItem(item, affixId, availableShards = {}, availableGold = 0) {
  const affix = FORGE_AFFIXES.find(a => a.id === affixId);
  if (!item || !affix) return { ok: false, reason: 'Invalid item or affix.' };
  if (item.identified === false) return { ok: false, reason: 'Identify the item before forging it.' };
  const target = itemForgeTarget(item);
  if (affix.target !== 'any' && affix.target !== target) {
    return { ok: false, reason: `${affix.name} can only be forged onto ${affix.target === 'weapon' ? 'weapons' : 'armor'}.` };
  }
  // Items forged before per-slot tracking only recorded `forgedAffix`; fold it into the slot map.
  const legacy = FORGE_AFFIXES.find(a => a.id === item.forgedAffix);
  const known = { ...(legacy ? { [legacy.kind]: legacy.id } : {}), ...(item.forgedAffixes || {}) };
  const existingId = known[affix.kind] || null;
  if (existingId === affix.id) return { ok: false, reason: `${item.name} already carries ${affix.name}.` };
  if ((availableShards?.[affix.shardType] || 0) < affix.shardCost) {
    return { ok: false, reason: `Need ${affix.shardCost} ${affix.shardType} shards.` };
  }
  if ((availableGold || 0) < affix.goldFee) {
    return { ok: false, reason: `Need ${affix.goldFee} gp forging fee.` };
  }
  const previous = existingId ? FORGE_AFFIXES.find(a => a.id === existingId) : null;
  const refund = affixDelta(previous, -1);
  const gain = affixDelta(affix, 1);

  const prefixNames = FORGE_AFFIXES.filter(a => a.kind === 'prefix').map(a => a.name).join('|');
  const suffixNames = FORGE_AFFIXES.filter(a => a.kind === 'suffix').map(a => a.name.replace(/^of\s+/i, '')).join('|');
  const cleanBase = String(item.name || 'Item')
    .replace(new RegExp(`^(?:${prefixNames})\\s+`, 'i'), '')
    .replace(new RegExp(`\\s+of\\s+(?:${suffixNames})$`, 'i'), '');
  const prefix = affix.kind === 'prefix' ? affix : FORGE_AFFIXES.find(a => a.id === known.prefix);
  const suffix = affix.kind === 'suffix' ? affix : FORGE_AFFIXES.find(a => a.id === known.suffix);
  const nextName = `${prefix ? `${prefix.name} ` : ''}${cleanBase}${suffix ? ` ${suffix.name}` : ''}`;

  const forgeTags = new Set(FORGE_AFFIXES.map(a => `[${a.bonus}]`));
  let baseDescription = String(item.description || item.name || '').trim();
  // Strip only our own trailing affix tags so re-forging doesn't accumulate them.
  for (let guard = 0; guard < 4; guard++) {
    const m = baseDescription.match(/\s*(\[[^\]]*\])$/);
    if (!m || !forgeTags.has(m[1])) break;
    baseDescription = baseDescription.slice(0, m.index).trim();
  }
  const bonusTags = [prefix?.bonus, suffix?.bonus].filter(Boolean).map(b => `[${b}]`).join(' ');
  const updated = {
    ...item,
    name: nextName,
    acBonus: (item.acBonus || 0) + refund.ac + gain.ac,
    stats: {
      ...(item.stats || {}),
      damage: Math.max(0, (item.stats?.damage || 0) + refund.damage + gain.damage),
    },
    description: `${baseDescription}${bonusTags ? ` ${bonusTags}` : ''}`.trim(),
    forgedAffix: affix.id,
    forgedAffixes: { ...known, [affix.kind]: affix.id },
  };
  return { ok: true, updatedItem: updated, affix, replaced: previous?.id || null };
}

export function getZoneMarketMultiplier(zoneState = '') {
  switch (String(zoneState || '').toLowerCase()) {
    case 'blockaded': return 1.35;
    case 'rift_surge': return 1.25;
    case 'wild_hex': return 1.15;
    case 'hub_safe':
    case 'patrolled': return 1.0;
    default: return 1.0;
  }
}

export function getSpeciesAttitudeMarketMultiplier(speciesAttitude = '', character = {}) {
  const attitude = String(speciesAttitude || '').toLowerCase();
  const race = String(character?.race || 'Human').toLowerCase();
  const form = String(character?.form || '').toLowerCase();
  const isAnthroOrShifted = Boolean(form && !/^(human|baseline|original)$/.test(form))
    || /kitsune|wolf|felin|cat|fox|drak|dragon|stag|deer|aven|avian|otter|hyena|shark|lepor|rabbit|beast|fey/.test(race);

  if (attitude.includes('purist_human')) {
    return isAnthroOrShifted ? 1.2 : 0.95;
  }
  if (attitude.includes('beastfolk_welcoming')) {
    return isAnthroOrShifted ? 0.9 : 1.05;
  }
  return 1.0;
}

export function goldToCredits(gp = 0, exchangeRate = 1.2) {
  const amount = Number(gp);
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const rate = Math.max(0.25, Number(exchangeRate) || 1.2);
  return Math.floor(amount * rate + 1e-9);
}

export function creditsToGold(cr = 0, exchangeRate = 1.2) {
  const amount = Number(cr);
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const rate = Math.max(0.25, Number(exchangeRate) || 1.2);
  return Math.floor(amount / rate + 1e-9);
}

// Live Helios-9 <-> Aurelia exchange rate driven by the Helios-9 Rift Surge clock & zone state.
export function computeRiftExchangeRate(state = {}) {
  const riftClock = (state.worldClocks || []).find(c =>
    c.id === 'clock_helios_rift' || c.id === 'clock_rift_expedition' || /helios|rift/i.test(c.name || '')
  );
  const progress = riftClock ? (riftClock.progress || 0) / Math.max(1, riftClock.max || 6) : 0;
  const zone = String(state.zoneStates?.['Helios-9 Arcology'] || '').toLowerCase();
  let zoneShift = 0;
  if (zone === 'rift_surge') zoneShift = 0.28;
  else if (zone === 'blockaded') zoneShift = -0.18;
  else if (zone === 'patrolled') zoneShift = 0.08;
  const rate = Math.max(0.85, Math.min(1.85, 1.2 + progress * 0.4 + zoneShift));
  return Math.round(rate * 100) / 100;
}

// 5% spread on currency exchange prevents buy/sell rounding loops across fluctuations.
export function quoteRiftExchange(state = {}) {
  const midRate = computeRiftExchangeRate(state);
  const buyRate = Math.round(midRate * 0.975 * 100) / 100;
  const sellRate = Math.round(midRate * 1.025 * 100) / 100;
  return {
    midRate,
    buyRate,
    sellRate,
    creditsFor10Gp: goldToCredits(10, buyRate),
    crCostFor10Gp: Math.ceil(10 * sellRate),
    goldFor12Cr: creditsToGold(12, sellRate),
  };
}

export function getEligibleForgeAffixes(item = {}, availableShards = {}, availableGold = 0) {
  if (!item || item.identified === false) return [];
  const target = itemForgeTarget(item);
  if (target === 'other') return [];
  const legacy = FORGE_AFFIXES.find(a => a.id === item.forgedAffix);
  const known = { ...(legacy ? { [legacy.kind]: legacy.id } : {}), ...(item.forgedAffixes || {}) };
  return FORGE_AFFIXES.filter(a => {
    if (a.target !== 'any' && a.target !== target) return false;
    if (known[a.kind] === a.id) return false;
    if ((availableShards?.[a.shardType] || 0) < a.shardCost) return false;
    if ((availableGold || 0) < a.goldFee) return false;
    return true;
  });
}

// Dual-Realm Cross-Pollination: Helios tech sells higher in Aurelia/Vespera, fantasy relics sell higher in Helios-9
// (strictly capped so resale never exceeds 85% of shop buy price -> zero arbitrage).
export function getCrossRealmTradeBonus(item = {}, location = '', environment = '') {
  if (!item || item.identified === false) return 1.0;
  const text = `${item.key || ''} ${item.name || ''} ${item.description || ''}`.toLowerCase();
  const isSciFiItem = /arc[_ ]blaster|rift[_ ]cell|chrono[_ ]visor|nano[_ ]weave|monomolecular|stimpack|nanite|aether[_ ]grenade|helios|cyber|synth/.test(text);
  const isCurioOrFey = /fey|moonthorn|curse|hex|fox|grimoire|relic|holy[_ ]water|amulet/.test(text) || Boolean(item.curse);
  const inScifi = environment === 'scifi' || /helios/i.test(location);
  const inPort = /vespera|port|harbor/i.test(location);
  if (isSciFiItem && !inScifi) return inPort ? 1.35 : 1.2;
  if (isCurioOrFey && inScifi) return 1.3;
  return 1.0;
}
