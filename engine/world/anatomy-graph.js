// Pass-4 Dynamic Laterality-Aware Anatomy Graph & Multi-Limb AC / Booru Tag Compiler
// Grounds species traits, progressive transformations, scars, and extra limbs in structured state
// so both combat AC math (Caves of Qud averaged multi-limb armor) and Nova Furry XL portrait prompts
// stay 100% consistent across 100+ turns.

const SPECIES_PRESETS = {
  kitsune: {
    species: 'fox',
    coat: 'russet fur',
    ears: 'large pointed fox ears',
    muzzle: 'slender fox muzzle',
    tail: 'fluffy fox tail',
    feet: 'digitigrade paws',
    booru: ['anthro', 'fox', 'fox ears', 'fluffy tail'],
  },
  wolfkin: {
    species: 'wolf',
    coat: 'silver-grey wolf fur',
    ears: 'tufted wolf ears',
    muzzle: 'lupine snout',
    tail: 'bushy wolf tail',
    feet: 'digitigrade paws',
    booru: ['anthro', 'wolf', 'wolf ears', 'wolf tail'],
  },
  felid: {
    species: 'cat',
    coat: 'sleek tabby fur',
    ears: 'triangular cat ears',
    muzzle: 'feline nose and whiskers',
    tail: 'long agile cat tail',
    feet: 'soft feline paws',
    booru: ['anthro', 'feline', 'cat ears', 'cat tail'],
  },
  dragonkin: {
    species: 'dragon',
    coat: 'iridescent dragon scales',
    ears: 'swept draconic horns and ear-fins',
    muzzle: 'draconic snout',
    tail: 'heavy scaled tail',
    feet: 'clawed talons',
    horns: 'curved obsidian horns',
    wings: 'leathery draconic wings',
    booru: ['anthro', 'dragon', 'scalie', 'horns', 'dragon tail', 'wings'],
  },
  leporin: {
    species: 'rabbit',
    coat: 'soft cream rabbit fur',
    ears: 'long expressive rabbit ears',
    muzzle: 'twitching rabbit nose',
    tail: 'fluffy cotton tail',
    feet: 'strong lagomorph hindpaws',
    booru: ['anthro', 'rabbit', 'rabbit ears', 'rabbit tail'],
  },
  avian: {
    species: 'bird',
    coat: 'layered sleek plumage',
    ears: 'feathered ear tufts',
    muzzle: 'sharp hooked beak',
    tail: 'fanned tail feathers',
    feet: 'raptor talons',
    wings: 'feathered wings',
    booru: ['anthro', 'avian', 'feathers', 'beak', 'wings'],
  },
  otterkin: {
    species: 'otter',
    coat: 'glossy chestnut waterproof fur',
    ears: 'rounded otter ears',
    muzzle: 'whiskered otter muzzle',
    tail: 'sleek rudder tail',
    feet: 'webbed paws',
    booru: ['anthro', 'otter', 'whiskers', 'otter tail'],
  },
  hyenakin: {
    species: 'hyena',
    coat: 'spotted tan and sable fur',
    ears: 'rounded spotted ears',
    muzzle: 'strong dark hyena snout',
    tail: 'tufted hyena tail',
    feet: 'digitigrade paws',
    booru: ['anthro', 'hyena', 'spotted fur', 'mane'],
  },
  deerkin: {
    species: 'deer',
    coat: 'warm tawny coat with pale belly',
    ears: 'velvet deer ears',
    muzzle: 'dark deer nose',
    tail: 'short white-tipped tail',
    feet: 'cloven hooves',
    horns: 'branched velvet antlers',
    booru: ['anthro', 'deer', 'antlers', 'deer ears', 'hooves'],
  },
  sharkkin: {
    species: 'shark',
    coat: 'smooth slate-blue shark skin',
    ears: 'sleek gill slits',
    muzzle: 'sharp toothy grin',
    tail: 'powerful caudal shark tail',
    feet: 'planted clawed feet',
    booru: ['anthro', 'shark', 'shark tail', 'sharp teeth', 'dorsal fin'],
  },
};

export function createAnatomyGraph(character = {}) {
  const raceKey = String(character.race || 'human').toLowerCase().replace(/[^a-z]+/g, '');
  const preset = SPECIES_PRESETS[raceKey] || null;
  const parts = [
    { id: 'head', slot: 'head', laterality: 'center', label: preset ? preset.ears : 'human head', intact: true, armorWeight: 0.2 },
    { id: 'torso', slot: 'chest', laterality: 'center', label: preset ? preset.coat : 'human torso', intact: true, armorWeight: 0.45 },
    { id: 'left_arm', slot: 'hands', laterality: 'left', label: preset ? 'left forelimb' : 'left arm', intact: true, armorWeight: 0.1 },
    { id: 'right_arm', slot: 'hands', laterality: 'right', label: preset ? 'right forelimb' : 'right arm', intact: true, armorWeight: 0.1 },
    { id: 'legs', slot: 'feet', laterality: 'bilateral', label: preset ? preset.feet : 'legs', intact: true, armorWeight: 0.15 },
  ];
  if (preset?.tail) {
    parts.push({ id: 'tail', slot: 'tail', laterality: 'center', label: preset.tail, intact: true, armorWeight: 0 });
  }
  if (preset?.horns) {
    parts.push({ id: 'horns', slot: 'head', laterality: 'bilateral', label: preset.horns, intact: true, armorWeight: 0 });
  }
  if (preset?.wings) {
    parts.push({ id: 'wings', slot: 'back', laterality: 'bilateral', label: preset.wings, intact: true, armorWeight: 0 });
  }
  return {
    baseSpecies: preset?.species || 'human',
    coat: character.coatDescription || preset?.coat || '',
    muzzle: preset?.muzzle || '',
    parts,
    mutations: [],
    scars: [],
    booruBase: preset?.booru ? [...preset.booru] : [],
  };
}

export function applyAnatomyMutation(graph, mutation = {}) {
  const base = graph && Array.isArray(graph.parts) ? graph : createAnatomyGraph();
  const id = String(mutation.id || `mut_${base.mutations.length + 1}`);
  const parts = base.parts.map(p => ({ ...p }));
  if (mutation.addPart && !parts.some(p => p.id === mutation.addPart.id)) {
    parts.push({
      laterality: 'center',
      intact: true,
      armorWeight: 0,
      ...mutation.addPart,
    });
  }
  if (mutation.replacePartId && mutation.label) {
    const idx = parts.findIndex(p => p.id === mutation.replacePartId);
    if (idx >= 0) parts[idx] = { ...parts[idx], label: mutation.label };
  }
  const scars = mutation.scar
    ? [...new Set([...(base.scars || []), String(mutation.scar)])].slice(-6)
    : [...(base.scars || [])];
  const mutations = [
    ...(base.mutations || []).filter(m => m.id !== id),
    {
      id,
      label: mutation.label || id,
      tags: Array.isArray(mutation.tags) ? mutation.tags : [],
      acBonus: Number(mutation.acBonus) || 0,
    },
  ].slice(-8);

  return {
    ...base,
    coat: mutation.coat || base.coat,
    muzzle: mutation.muzzle || base.muzzle,
    parts,
    scars,
    mutations,
  };
}

/**
 * Caves of Qud-inspired weighted multi-limb armor averaging.
 * Prevents extra mutated limbs from stacking unbounded flat AC while rewarding full-body coverage.
 */
export function computeAveragedLimbAc(graph, equipment = {}, dexMod = 0) {
  const parts = graph?.parts || createAnatomyGraph().parts;
  const armorParts = parts.filter(p => p.intact !== false && (p.armorWeight || 0) > 0);
  if (armorParts.length === 0) return 10 + dexMod;

  const slotAc = (slot) => {
    const item = equipment?.[slot];
    if (!item || item.identified === false) return 0;
    const raw = Number(item.armorBase || item.stats?.armor || 0) + Number(item.acBonus || 0);
    return raw >= 10 ? raw - 10 : raw;
  };

  let weightedSum = 0;
  let totalWeight = 0;
  for (const part of armorParts) {
    const w = Number(part.armorWeight) || 0.1;
    weightedSum += slotAc(part.slot) * w;
    totalWeight += w;
  }
  const mutationAc = (graph?.mutations || []).reduce((sum, m) => sum + (Number(m.acBonus) || 0), 0);
  const shieldBonus = equipment?.offhand && (/shield/i.test(equipment.offhand.name || '') || equipment.offhand.category === 'shield') ? 2 : 0;
  const avgArmor = totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0;
  return Math.max(10, 10 + avgArmor + dexMod + shieldBonus + Math.min(3, mutationAc));
}

export function compileAnatomyBooruTags(graph, character = {}) {
  const g = graph && Array.isArray(graph.parts) ? graph : createAnatomyGraph(character);
  const tags = new Set();
  for (const t of (g.booruBase || [])) tags.add(t);
  for (const t of (character.formTags || [])) tags.add(t);
  if (g.coat) tags.add(g.coat);
  for (const p of (g.parts || [])) {
    if (['tail', 'wings', 'horns'].includes(p.id) && p.label) tags.add(p.label);
  }
  for (const m of (g.mutations || [])) {
    for (const t of (m.tags || [])) tags.add(t);
  }
  for (const s of (g.scars || []).slice(-2)) tags.add(s);
  return [...tags].filter(Boolean).slice(0, 18);
}
