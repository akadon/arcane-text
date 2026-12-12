import { rollExpression } from './dice-engine';

export const RARITY_ORDER = ['common', 'uncommon', 'rare', 'very rare', 'legendary'];

export const RARITIES = {
  common: { label: 'Common', value: 100, weight: 46, affixes: 0, curseChance: 0.04, attuneChance: 0.05 },
  uncommon: { label: 'Uncommon', value: 400, weight: 30, affixes: 1, curseChance: 0.1, attuneChance: 0.35 },
  rare: { label: 'Rare', value: 4000, weight: 16, affixes: 2, curseChance: 0.18, attuneChance: 0.6 },
  'very rare': { label: 'Very Rare', value: 40000, weight: 6, affixes: 2, curseChance: 0.24, attuneChance: 0.8 },
  legendary: { label: 'Legendary', value: 200000, weight: 2, affixes: 3, curseChance: 0.3, attuneChance: 1 },
};

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const chance = (p) => Math.random() < p;

const BASES = {
  weapon: [
    { id: 'dagger', name: 'Dagger', damageDie: '1d4', damageType: 'piercing', value: 2, tags: ['light', 'finesse'] },
    { id: 'shortsword', name: 'Shortsword', damageDie: '1d6', damageType: 'piercing', value: 10, tags: ['light', 'finesse'] },
    { id: 'longsword', name: 'Longsword', damageDie: '1d8', damageType: 'slashing', value: 15, tags: ['versatile'] },
    { id: 'greatsword', name: 'Greatsword', damageDie: '2d6', damageType: 'slashing', value: 50, tags: ['heavy', 'two-handed'] },
    { id: 'battleaxe', name: 'Battleaxe', damageDie: '1d8', damageType: 'slashing', value: 10, tags: ['versatile'] },
    { id: 'warhammer', name: 'Warhammer', damageDie: '1d8', damageType: 'bludgeoning', value: 15, tags: ['versatile'] },
    { id: 'rapier', name: 'Rapier', damageDie: '1d8', damageType: 'piercing', value: 25, tags: ['finesse'] },
    { id: 'mace', name: 'Mace', damageDie: '1d6', damageType: 'bludgeoning', value: 5, tags: [] },
    { id: 'staff', name: 'Quarterstaff', damageDie: '1d6', damageType: 'bludgeoning', value: 1, tags: ['versatile'] },
    { id: 'longbow', name: 'Longbow', damageDie: '1d8', damageType: 'piercing', value: 50, tags: ['ranged', 'two-handed'] },
    { id: 'crossbow', name: 'Heavy Crossbow', damageDie: '1d10', damageType: 'piercing', value: 50, tags: ['ranged', 'heavy', 'two-handed'] },
  ],
  armor: [
    { id: 'leather', name: 'Leather Armor', armor: 1, value: 10, attacker: false },
    { id: 'studded', name: 'Studded Leather', armor: 2, value: 45 },
    { id: 'chain_shirt', name: 'Chain Shirt', armor: 3, value: 50 },
    { id: 'breastplate', name: 'Breastplate', armor: 4, value: 400 },
    { id: 'half_plate', name: 'Half Plate', armor: 5, value: 750 },
    { id: 'plate', name: 'Plate Armor', armor: 8, value: 1500 },
  ],
  shield: [{ id: 'shield', name: 'Shield', armor: 2, value: 10 }],
  ring: [
    { id: 'ring', name: 'Ring', value: 5, attune: true },
    { id: 'signet', name: 'Signet Ring', value: 5, attune: true },
  ],
  amulet: [
    { id: 'amulet', name: 'Amulet', value: 5, attune: true },
    { id: 'pendant', name: 'Pendant', value: 5, attune: true },
  ],
  cloak: [
    { id: 'cloak', name: 'Cloak', value: 5, attune: true },
    { id: 'mantle', name: 'Mantle', value: 5, attune: true },
  ],
  boots: [
    { id: 'boots', name: 'Boots', value: 2, attune: true },
    { id: 'slippers', name: 'Slippers', value: 2, attune: true },
  ],
  gloves: [
    { id: 'gloves', name: 'Gloves', value: 2, attune: true },
    { id: 'gauntlets', name: 'Gauntlets', value: 2, attune: true },
  ],
  belt: [{ id: 'belt', name: 'Belt', value: 2, attune: true }],
  helm: [
    { id: 'helm', name: 'Helm', value: 2, attune: true },
    { id: 'circlet', name: 'Circlet', value: 2, attune: true },
  ],
  wand: [{ id: 'wand', name: 'Wand', value: 10, attune: true, charged: true }],
  staff: [{ id: 'magic_staff', name: 'Staff', value: 5, attune: true, charged: true }],
  potion: [{ id: 'potion', name: 'Potion', value: 25, consumable: true }],
  scroll: [{ id: 'scroll', name: 'Spell Scroll', value: 25, consumable: true }],
  trinket: [
    { id: 'trinket', name: 'Trinket', value: 1 },
    { id: 'charm', name: 'Charm', value: 1 },
    { id: 'token', name: 'Token', value: 1 },
  ],
};

const TYPE_SLOTS = {
  weapon: 'mainhand', shield: 'offhand', armor: 'chest', ring: 'ring', amulet: 'neck',
  cloak: 'cloak', boots: 'feet', gloves: 'hands', belt: 'waist', helm: 'head',
  wand: 'mainhand', staff: 'mainhand', potion: 'none', scroll: 'none', trinket: 'none',
};

const PREFIXES = [
  { word: 'Ember', tags: ['fire'], damageType: 'fire' },
  { word: 'Cinder', tags: ['fire'], damageType: 'fire' },
  { word: 'Frost', tags: ['ice'], damageType: 'cold' },
  { word: 'Rime', tags: ['ice'], damageType: 'cold' },
  { word: 'Storm', tags: ['storm'], damageType: 'lightning' },
  { word: 'Thunder', tags: ['storm'], damageType: 'thunder' },
  { word: 'Venom', tags: ['poison'], damageType: 'poison' },
  { word: 'Grave', tags: ['death'], damageType: 'necrotic' },
  { word: 'Wraith', tags: ['death'], damageType: 'necrotic' },
  { word: 'Dawn', tags: ['radiant'], damageType: 'radiant' },
  { word: 'Sun', tags: ['radiant'], damageType: 'radiant' },
  { word: 'Void', tags: ['void'], damageType: 'psychic' },
  { word: 'Fey', tags: ['fey'], damageType: 'psychic' },
  { word: 'Moon', tags: ['fey'], damageType: 'psychic' },
  { word: 'Serpent', tags: ['poison'], damageType: 'poison' },
  { word: 'Lion', tags: ['valor'], damageType: 'slashing' },
  { word: 'Bear', tags: ['valor'], damageType: 'bludgeoning' },
  { word: 'Moss', tags: ['nature'], damageType: 'poison' },
  { word: 'Tide', tags: ['water'], damageType: 'cold' },
  { word: 'Stone', tags: ['earth'], damageType: 'bludgeoning' },
];

const SUFFIXES = [
  'of the Fallen', 'of Dusk', 'of the Deep', 'of Broken Oaths', 'of the Wild',
  'of the First Flame', 'of Nine Sorrows', 'of the Silent Bell', 'of the Hollow King',
  'of Salt and Iron', 'of the Long Night', 'of the Green Road', 'of the Last Door',
];

const MINOR_EFFECTS = [
  { id: 'guard', name: 'Guarded', description: '+1 AC while worn.', kind: 'ac', value: 1, minRarity: 'uncommon', types: ['armor', 'shield', 'ring', 'amulet', 'cloak', 'belt'] },
  { id: 'steady', name: 'Steady', description: '+2 to saving throws.', kind: 'save', value: 2, minRarity: 'rare', types: ['ring', 'amulet', 'cloak', 'belt'] },
  { id: 'shadow', name: 'Shadow-Woven', description: '+2 to Stealth checks.', kind: 'skill', skill: 'stealth', value: 2, minRarity: 'uncommon', types: ['cloak', 'boots', 'gloves', 'armor'] },
  { id: 'keen_eye', name: 'Keen Eye', description: '+2 to Perception checks.', kind: 'skill', skill: 'perception', value: 2, minRarity: 'uncommon', types: ['helm', 'ring', 'amulet', 'gloves'] },
  { id: 'scholar', name: "Scholar's", description: '+2 to Arcana checks.', kind: 'skill', skill: 'arcana', value: 2, minRarity: 'uncommon', types: ['helm', 'ring', 'amulet', 'cloak'] },
  { id: 'vigor', name: "Giant's Vigor", description: '+2 Strength while worn.', kind: 'stat', stat: 'str', value: 2, minRarity: 'rare', types: ['belt', 'gloves', 'gauntlets'] },
  { id: 'grace', name: "Cat's Grace", description: '+2 Dexterity while worn.', kind: 'stat', stat: 'dex', value: 2, minRarity: 'rare', types: ['boots', 'gloves', 'ring'] },
  { id: 'mind', name: "Owl's Mind", description: '+2 Intelligence while worn.', kind: 'stat', stat: 'int', value: 2, minRarity: 'rare', types: ['helm', 'circlet', 'ring'] },
  { id: 'insight', name: "Owl's Insight", description: '+2 Wisdom while worn.', kind: 'stat', stat: 'wis', value: 2, minRarity: 'rare', types: ['helm', 'amulet', 'ring'] },
  { id: 'presence', name: "King's Presence", description: '+2 Charisma while worn.', kind: 'stat', stat: 'cha', value: 2, minRarity: 'rare', types: ['cloak', 'ring', 'amulet'] },
  { id: 'fire_res', name: 'Fire Ward', description: 'Resistance to fire damage.', kind: 'resistance', damageType: 'fire', minRarity: 'rare', types: ['armor', 'shield', 'ring', 'amulet', 'cloak'] },
  { id: 'cold_res', name: 'Winter Ward', description: 'Resistance to cold damage.', kind: 'resistance', damageType: 'cold', minRarity: 'rare', types: ['armor', 'shield', 'ring', 'amulet', 'cloak'] },
  { id: 'necro_res', name: 'Grave Ward', description: 'Resistance to necrotic damage.', kind: 'resistance', damageType: 'necrotic', minRarity: 'rare', types: ['armor', 'shield', 'ring', 'amulet', 'cloak'] },
  { id: 'poison_res', name: 'Antidote Ward', description: 'Resistance to poison damage.', kind: 'resistance', damageType: 'poison', minRarity: 'uncommon', types: ['armor', 'ring', 'amulet', 'belt'] },
  { id: 'speed', name: 'Swift', description: '+10 feet of movement.', kind: 'speed', value: 10, minRarity: 'rare', types: ['boots'] },
  { id: 'lucky', name: 'Lucky', description: 'Once per long rest, reroll one failed d20.', kind: 'luck', value: 1, minRarity: 'very rare', types: ['ring', 'amulet', 'trinket'] },
  { id: 'glow', name: 'Glowing', description: 'Sheds bright light in a 20-foot radius on command.', kind: 'utility', text: 'Sheds light on command', minRarity: 'common', types: ['ring', 'amulet', 'trinket', 'staff', 'wand'] },
  { id: 'voice', name: 'Whispering', description: 'Whispers useful warnings; +1 to passive Perception.', kind: 'skill', skill: 'perception', value: 1, minRarity: 'uncommon', types: ['ring', 'amulet', 'trinket'] },
];

const CURSES = [
  {
    id: 'bloodthirst', name: 'Bloodthirst',
    description: 'When you drop a foe, the item demands another kill.',
    warning: 'It is warm to the touch and smells faintly of old blood.',
    effect: { kind: 'kill_save', ability: 'wis', dc: 12, dice: '2d6', damageType: 'psychic' },
  },
  {
    id: 'binding', name: 'Binding',
    description: 'Once worn, the item cannot be removed until the curse is broken.',
    warning: 'The clasp tightens like a fist when you touch it.',
    effect: { kind: 'binding' },
  },
  {
    id: 'greed', name: 'Greed',
    description: 'At each dawn, the item takes its tithe in gold.',
    warning: 'A coin-sized stain that never polishes out.',
    effect: { kind: 'dawn_gold', dice: '1d10' },
  },
  {
    id: 'nightmare', name: 'Nightmare',
    description: 'Rest never comes easily; a failed save leaves you exhausted.',
    warning: 'You dream of drowning whenever you sleep near it.',
    effect: { kind: 'rest_save', ability: 'wis', dc: 13, condition: 'exhausted' },
  },
  {
    id: 'frailty', name: 'Frailty',
    description: 'The item drinks a measure of your defenses.',
    warning: 'Your skin feels thinner when it is near.',
    effect: { kind: 'ac', value: -1 },
  },
  {
    id: 'whispers', name: 'Whispers',
    description: 'A voice murmurs doubt; your Wisdom checks are made at disadvantage.',
    warning: 'A voice you cannot quite hear speaks when the room is quiet.',
    effect: { kind: 'disadvantage', ability: 'wis' },
  },
  {
    id: 'drain', name: 'Life Drain',
    description: 'At each dawn, the item drinks a little of your life.',
    warning: 'A vein-like pattern pulses beneath the surface.',
    effect: { kind: 'dawn_damage', dice: '1d6', damageType: 'necrotic' },
  },
];

const THEME_MAP = {
  fire: ['fire'], ice: ['ice', 'water'], storm: ['storm'], shadow: ['death', 'void'],
  death: ['death'], radiant: ['radiant'], fey: ['fey'], nature: ['nature'], valor: ['valor'],
  poison: ['poison'], water: ['water'], earth: ['earth'], arcane: [], divine: ['radiant'],
};

const RARITY_WEIGHTS_BY_LEVEL = [
  { max: 4, weights: { common: 44, uncommon: 34, rare: 16, 'very rare': 5, legendary: 1 } },
  { max: 10, weights: { common: 14, uncommon: 34, rare: 36, 'very rare': 13, legendary: 3 } },
  { max: 16, weights: { common: 0, uncommon: 14, rare: 34, 'very rare': 36, legendary: 16 } },
  { max: 99, weights: { common: 0, uncommon: 0, rare: 18, 'very rare': 46, legendary: 36 } },
];

export function rarityRank(rarity) {
  return RARITY_ORDER.indexOf(String(rarity || 'common').toLowerCase().replace('epic', 'very rare'));
}

export function rollRarity(level = 1) {
  const band = RARITY_WEIGHTS_BY_LEVEL.find(b => level <= b.max) || RARITY_WEIGHTS_BY_LEVEL[3];
  const total = Object.values(band.weights).reduce((a, b) => a + b, 0);
  let roll = Math.random() * total;
  for (const [rarity, weight] of Object.entries(band.weights)) {
    roll -= weight;
    if (roll <= 0) return rarity;
  }
  return 'common';
}

function normalizeType(type) {
  if (!type || type === 'any') return pick(['weapon', 'armor', 'ring', 'amulet', 'cloak', 'boots', 'gloves', 'belt', 'helm', 'wand', 'staff', 'potion', 'scroll', 'trinket']);
  const t = String(type).toLowerCase();
  if (t === 'wondrous') return pick(['ring', 'amulet', 'cloak', 'boots', 'gloves', 'belt', 'helm', 'trinket']);
  if (t === 'magic_item') return pick(['weapon', 'armor', 'ring', 'amulet', 'wand', 'staff', 'trinket']);
  return BASES[t] ? t : 'trinket';
}

function matchesTheme(prefix, theme) {
  if (!theme || theme === 'any') return true;
  const tags = THEME_MAP[theme] || [theme];
  return prefix.tags.some(t => tags.includes(t));
}

function eligibleEffects(baseType, rarity) {
  const rank = rarityRank(rarity);
  return MINOR_EFFECTS.filter(e => e.types.includes(baseType) && rarityRank(e.minRarity) <= rank);
}

function chooseAffixes(baseType, rarity) {
  const count = RARITIES[rarity]?.affixes || 0;
  const pool = eligibleEffects(baseType, rarity);
  const chosen = [];
  const seen = new Set();
  for (let i = 0; i < count && pool.length > 0; i++) {
    const candidates = pool.filter(e => !seen.has(e.id));
    if (candidates.length === 0) break;
    const effect = pick(candidates);
    seen.add(effect.id);
    chosen.push(effect);
  }
  return chosen;
}

function primaryAffix(item, baseType, rarity, prefix) {
  const rank = rarityRank(rarity);
  if (baseType === 'weapon') {
    const bonus = rank >= 3 ? 3 : rank >= 2 ? 2 : rank >= 1 ? 1 : 0;
    item.attackBonus = bonus;
    item.magicBonus = bonus;
    item.effects.push({ id: 'accuracy', name: bonus ? `+${bonus} Weapon` : 'Masterwork', description: bonus ? `+${bonus} to attack and damage rolls.` : 'A well-balanced weapon.', kind: 'weapon_bonus', value: bonus });
    if (rank >= 2) {
      const die = rank >= 4 ? '2d6' : '1d6';
      item.extraDamage.push({ dice: die, type: prefix.damageType });
      item.effects.push({ id: `elemental_${prefix.damageType}`, name: `${prefix.word} Strike`, description: `Deals an extra ${die} ${prefix.damageType} damage on a hit.`, kind: 'extra_damage', dice: die, damageType: prefix.damageType });
    }
  } else if (baseType === 'armor' || baseType === 'shield') {
    const bonus = rank >= 3 ? 3 : rank >= 2 ? 2 : rank >= 1 ? 1 : 0;
    item.acBonus = bonus;
    if (bonus > 0) item.effects.push({ id: 'armor_bonus', name: `+${bonus} Armor`, description: `+${bonus} AC while worn.`, kind: 'ac', value: bonus });
  } else if (baseType === 'potion') {
    const healing = ['2d4+2', '4d4+4', '6d4+6', '8d4+8', '10d4+20'][Math.min(4, Math.max(0, rank))];
    item.effects.push({ id: 'healing', name: 'Healing Draught', description: `Restores ${healing} hit points when consumed.`, kind: 'healing', dice: healing });
    item.stats.healing = parseInt(healing.match(/\d+/g)?.pop() || '10', 10);
  } else if (baseType === 'scroll') {
    const spell = pick(['identify', 'detect magic', 'remove curse', 'shield', 'cure wounds', 'misty step', 'fireball', 'counterspell']);
    item.spells.push({ name: spell.replace(/\b\w/g, c => c.toUpperCase()), charges: 1, level: rank >= 3 ? 3 : rank >= 2 ? 2 : 1 });
    item.effects.push({ id: 'scroll_spell', name: 'Inscribed Spell', description: `Casts ${spell} when read; the scroll is consumed.`, kind: 'scroll', spell });
  } else if (baseType === 'wand' || baseType === 'staff') {
    const spell = pick(['Magic Missile', 'Burning Hands', 'Cure Wounds', 'Shield', 'Misty Step', 'Fireball', 'Lightning Bolt', 'Detect Magic']);
    const max = rank >= 4 ? 7 : rank >= 3 ? 5 : 3;
    item.charges = { max, used: 0, recharge: 'dawn' };
    item.spells.push({ name: spell, charges: max, level: rank >= 3 ? 3 : rank >= 2 ? 2 : 1 });
    item.effects.push({ id: 'charged_spell', name: `Charge: ${spell}`, description: `Spend 1 charge to cast ${spell}. Recharges at dawn.`, kind: 'spell', spell, charges: max });
  }
}

function CURSE_RARITIES(rarity, roll) {
  const chanceValue = RARITIES[rarity]?.curseChance ?? 0.1;
  if (roll >= chanceValue) return null;
  return pick(CURSES);
}

export function generateItem({
  rarity, type = 'any', theme, cursed, level = 1, name, identified = true,
} = {}) {
  const resolvedRarity = RARITY_ORDER.includes(String(rarity || '').toLowerCase())
    ? String(rarity).toLowerCase()
    : rollRarity(level);
  const baseType = normalizeType(type);
  const base = pick(BASES[baseType]);
  const prefix = pick(PREFIXES.filter(p => matchesTheme(p, theme)).length
    ? PREFIXES.filter(p => matchesTheme(p, theme))
    : PREFIXES);
  const suffix = chance(0.45) ? pick(SUFFIXES) : '';
  const itemName = name || `${prefix.word} ${base.name}${suffix ? ` ${suffix}` : ''}`;

  const item = {
    id: `item_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    name: itemName,
    type: baseType === 'weapon' ? 'weapon' : baseType === 'armor' || baseType === 'shield' ? 'armor' : baseType === 'potion' || baseType === 'scroll' ? 'consumable' : 'misc',
    category: baseType,
    slot: TYPE_SLOTS[baseType] || 'none',
    rarity: resolvedRarity,
    magic: true,
    identified,
    requiresAttunement: false,
    attuned: false,
    stats: {},
    effects: [],
    extraDamage: [],
    spells: [],
    resistances: [],
    skillBonuses: [],
    statBonuses: [],
    utility: '',
    charges: null,
    curse: null,
    warning: '',
    history: '',
    creator: '',
    value: 0,
    tags: [baseType, ...(prefix.tags || [])],
    icon: baseType === 'weapon' ? '⚔' : baseType === 'armor' || baseType === 'shield' ? '🛡' : baseType === 'potion' ? '🧪' : baseType === 'scroll' ? '📜' : baseType === 'wand' || baseType === 'staff' ? '🪄' : '✨',
    description: '',
  };

  if (base.damageDie) {
    item.damageDie = base.damageDie;
    item.damageType = base.damageType;
    item.stats.damage = parseInt(base.damageDie.split('d')[1] || '4', 10);
  }
  if (base.armor) item.stats.armor = base.armor;
  if (base.charged) item.requiresAttunement = chance(RARITIES[resolvedRarity]?.attuneChance ?? 0.5);
  if (base.attune) item.requiresAttunement = chance(RARITIES[resolvedRarity]?.attuneChance ?? 0.5) || rarityRank(resolvedRarity) >= 2;

  primaryAffix(item, baseType, resolvedRarity, prefix);
  for (const effect of chooseAffixes(baseType, resolvedRarity)) {
    if (item.effects.some(e => e.id === effect.id)) continue;
    item.effects.push({ ...effect });
    if (effect.kind === 'ac') item.acBonus = (item.acBonus || 0) + (effect.value || 0);
    if (effect.kind === 'skill') item.skillBonuses.push({ skill: effect.skill, value: effect.value });
    if (effect.kind === 'stat') item.statBonuses.push({ stat: effect.stat, value: effect.value });
    if (effect.kind === 'resistance') item.resistances.push(effect.damageType);
    if (effect.kind === 'speed') item.speedBonus = (item.speedBonus || 0) + effect.value;
    if (effect.kind === 'utility') item.utility = effect.description;
  }

  const makeCursed = cursed === true || (cursed !== false && chance(RARITIES[resolvedRarity]?.curseChance ?? 0.1));
  if (makeCursed) {
    const curse = CURSE_RARITIES(resolvedRarity, 0);
    const curseDef = curse || pick(CURSES);
    item.curse = { ...curseDef, revealed: false, removed: false };
    item.warning = curseDef.warning;
    item.tags.push('cursed');
    item.value = Math.floor(item.value * 0.6);
  }

  const baseValue = RARITIES[resolvedRarity]?.value || 100;
  item.value = Math.floor((item.value || 0) + baseValue * (0.75 + Math.random() * 0.5) + (base.value || 0));
  item.creator = pick(['a forgotten smith', 'the Wardens of Thornwall', 'a drowned artificer', 'an exiled court wizard', 'the Moon Court', 'a nameless order', 'a dragon-hoard survivor']);
  item.history = chance(0.5)
    ? `Forged by ${item.creator}; it passed through three owners and one war.`
    : `Recovered from a ruin where ${item.creator} once worked.`;
  item.description = buildDescription(item);
  return item;
}

function buildDescription(item) {
  const parts = [];
  const rank = rarityRank(item.rarity);
  if (item.damageDie) parts.push(`${item.damageDie} ${item.damageType} damage.`);
  if (item.stats?.armor) parts.push(`+${item.stats.armor} AC.`);
  if (item.attackBonus) parts.push(`+${item.attackBonus} attack.`);
  if (item.acBonus) parts.push(`+${item.acBonus} AC.`);
  const effectText = item.effects.filter(e => e.kind !== 'weapon_bonus' && e.kind !== 'ac').map(e => e.description).join(' ');
  if (effectText) parts.push(effectText);
  if (item.requiresAttunement) parts.push('Requires attunement.');
  if (item.charges) parts.push(`${item.charges.max} charges, recharges at dawn.`);
  if (rank >= 3) parts.push('A faint aura of old power clings to it.');
  return parts.join(' ');
}

export function generateCursedItem(options = {}) {
  return generateItem({ ...options, cursed: true });
}

export function generateLoot({ level = 1, cr = 0, rarity, count = 1, theme, type } = {}) {
  const resolved = rarity && RARITY_ORDER.includes(String(rarity).toLowerCase())
    ? String(rarity).toLowerCase()
    : rollRarity(level + Math.floor(cr / 2));
  const items = [];
  const itemCount = count || (chance(0.55) ? 1 : 0);
  for (let i = 0; i < itemCount; i++) {
    items.push(generateItem({ rarity: resolved, level, theme, type }));
  }
  if (!count && chance(0.3)) {
    const lower = RARITY_ORDER[Math.max(0, rarityRank(resolved) - 1)];
    items.push(generateItem({ rarity: lower, level, theme }));
  }
  const goldDice = resolved === 'legendary' ? '6d100' : resolved === 'very rare' ? '4d100' : resolved === 'rare' ? '2d100' : resolved === 'uncommon' ? '4d10' : '2d6';
  return { gold: rollExpression(goldDice).total, items, rarity: resolved };
}

export function generateShopMagic(level = 1, count = 3) {
  return Array.from({ length: count }, () => {
    const item = generateItem({ rarity: rollRarity(Math.max(1, level - 2)), level });
    item.price = itemPrice(item);
    return item;
  });
}

export function itemPrice(item) {
  if (!item) return 0;
  const base = RARITIES[item.rarity]?.value || 100;
  const curseDiscount = item.curse ? 0.6 : 1;
  return Math.max(1, Math.floor(base * (item.type === 'consumable' ? 0.5 : 1) * curseDiscount));
}

export function identifyItem(item) {
  if (!item) return null;
  return { ...item, identified: true, warning: item.curse ? item.warning || item.curse.warning : item.warning };
}

export function itemIsActive(item, state) {
  if (!item) return false;
  if (!item.requiresAttunement) return true;
  return (state.attunedItems || []).includes(item.id);
}

export function itemEffectsForPrompt(state) {
  const equipment = Object.values(state.equipment || {}).filter(Boolean);
  const active = equipment.filter(item => itemIsActive(item, state));
  const lines = active.map(item => {
    const effects = (item.effects || []).map(e => e.description).join(' ');
    return `${item.name}${item.attackBonus ? ` (+${item.attackBonus} attack)` : ''}${item.acBonus ? ` (+${item.acBonus} AC)` : ''}${effects ? `: ${effects}` : ''}`;
  });
  const attuned = (state.attunedItems || []).length;
  return { lines, attuned, maxAttuned: 3 };
}
