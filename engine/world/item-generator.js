import {
  RARITY_ORDER, RARITIES, BASES, TYPE_SLOTS, CONTAINERS,
  APPEARANCE_COLORS, APPEARANCE_SMELLS, APPEARANCE_MARKS,
  PREFIXES, SUFFIXES, MINOR_EFFECTS, THEME_MAP, RARITY_WEIGHTS_BY_LEVEL,
} from '../catalog/itemCatalog.js';
export { RARITY_ORDER, RARITIES };
const pick = (arr, random = Math.random) => arr[Math.floor(random() * arr.length)];
const chance = (p, random = Math.random) => random() < p;
import { rollExpression } from '../rules/dice-engine';
import { CURSE_CATALOG } from '../catalog/content/curses';
import { ITEM_CATALOG } from '../catalog/content/items';
import { applyActiveModPacks } from '../rules/mod-loader';

function buildAppearance(baseType, random = Math.random) {
  const containers = CONTAINERS[baseType] || CONTAINERS.trinket;
  const container = pick(containers, random);
  const color = pick(APPEARANCE_COLORS, random);
  const smell = pick(APPEARANCE_SMELLS, random);
  const marks = pick(APPEARANCE_MARKS, random);
  const isLiquid = baseType === 'potion';
  const summary = `${container}${isLiquid ? ` holding a ${color} liquid` : ` with a ${color} finish`}, ${smell}; ${marks}`;
  return { container, color, smell, marks, summary };
}

export function itemDisplayName(item) {
  return item?.identified === false ? 'Unidentified item' : (item?.name || 'item');
}

export function itemAppearanceSummary(item) {
  return item?.appearance?.summary || item?.appearanceSummary || '';
}

export function itemVisibilityLabel(item) {
  if (!item) return 'an item';
  if (item.identified === false) {
    const appearance = itemAppearanceSummary(item);
    return `unidentified item${appearance ? ` (observable only: ${appearance})` : ''}`;
  }
  return item.name;
}

export function lootLabel(item) {
  return item?.identified === false ? 'an unidentified item' : (item?.name || 'an item');
}

export function itemPromptLabel(item) {
  if (item?.identified === false) {
    return `${itemVisibilityLabel(item)} — do NOT name it, rate it, hint at magic, or explain its effects; describe only container/color/smell/marks if the player explicitly examines it`;
  }
  return item?.name || 'item';
}

export function rarityRank(rarity) {
  return RARITY_ORDER.indexOf(String(rarity || 'common').toLowerCase().replace('epic', 'very rare'));
}

export function rollRarity(level = 1, random = Math.random) {
  const band = RARITY_WEIGHTS_BY_LEVEL.find(b => level <= b.max) || RARITY_WEIGHTS_BY_LEVEL[3];
  const total = Object.values(band.weights).reduce((a, b) => a + b, 0);
  let roll = random() * total;
  for (const [rarity, weight] of Object.entries(band.weights)) {
    roll -= weight;
    if (roll <= 0) return rarity;
  }
  return 'common';
}

function normalizeType(type, random = Math.random) {
  if (!type || type === 'any') return pick(['weapon', 'armor', 'ring', 'amulet', 'cloak', 'boots', 'gloves', 'belt', 'helm', 'wand', 'staff', 'potion', 'scroll', 'trinket'], random);
  const t = String(type).toLowerCase();
  if (t === 'wondrous') return pick(['ring', 'amulet', 'cloak', 'boots', 'gloves', 'belt', 'helm', 'trinket'], random);
  if (t === 'magic_item') return pick(['weapon', 'armor', 'ring', 'amulet', 'wand', 'staff', 'trinket'], random);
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

function chooseAffixes(baseType, rarity, random = Math.random) {
  const count = RARITIES[rarity]?.affixes || 0;
  const pool = eligibleEffects(baseType, rarity);
  const chosen = [];
  const seen = new Set();
  for (let i = 0; i < count && pool.length > 0; i++) {
    const candidates = pool.filter(e => !seen.has(e.id));
    if (candidates.length === 0) break;
    const effect = pick(candidates, random);
    seen.add(effect.id);
    chosen.push(effect);
  }
  return chosen;
}

function primaryAffix(item, baseType, rarity, prefix, random = Math.random) {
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
    const spell = pick(['identify', 'detect magic', 'remove curse', 'shield', 'cure wounds', 'misty step', 'fireball', 'counterspell'], random);
    item.spells.push({ name: spell.replace(/\b\w/g, c => c.toUpperCase()), charges: 1, level: rank >= 3 ? 3 : rank >= 2 ? 2 : 1 });
    item.effects.push({ id: 'scroll_spell', name: 'Inscribed Spell', description: `Casts ${spell} when read; the scroll is consumed.`, kind: 'scroll', spell });
  } else if (baseType === 'wand' || baseType === 'staff') {
    const spell = pick(['Magic Missile', 'Burning Hands', 'Cure Wounds', 'Shield', 'Misty Step', 'Fireball', 'Lightning Bolt', 'Detect Magic'], random);
    const max = rank >= 4 ? 7 : rank >= 3 ? 5 : 3;
    item.charges = { max, used: 0, recharge: 'dawn' };
    item.spells.push({ name: spell, charges: max, level: rank >= 3 ? 3 : rank >= 2 ? 2 : 1 });
    item.effects.push({ id: 'charged_spell', name: `Charge: ${spell}`, description: `Spend 1 charge to cast ${spell}. Recharges at dawn.`, kind: 'spell', spell, charges: max });
  }
}

function CURSE_RARITIES(rarity, roll, random = Math.random) {
  const chanceValue = RARITIES[rarity]?.curseChance ?? 0.1;
  if (roll >= chanceValue) return null;
  const catalog = applyActiveModPacks({ curses: CURSE_CATALOG }).curses;
  return pick(catalog.length > 0 ? catalog : CURSE_CATALOG, random);
}

export function generateItem({
  rarity, type = 'any', theme, cursed, level = 1, name, identified = false, random = Math.random,
} = {}) {
  const resolvedRarity = RARITY_ORDER.includes(String(rarity || '').toLowerCase())
    ? String(rarity).toLowerCase()
    : rollRarity(level, random);
  const baseType = normalizeType(type, random);
  const base = pick(BASES[baseType], random);
  const themedPrefixes = PREFIXES.filter(p => matchesTheme(p, theme));
  const prefix = pick(themedPrefixes.length ? themedPrefixes : PREFIXES, random);
  const suffix = chance(0.45, random) ? pick(SUFFIXES, random) : '';
  const catalogOptions = ITEM_CATALOG.filter(entry => entry.baseType === baseType);
  const catalogPick = !name && catalogOptions.length > 0 && chance(0.4, random) ? pick(catalogOptions, random) : null;
  const itemName = name || catalogPick?.name || `${prefix.word} ${base.name}${suffix ? ` ${suffix}` : ''}`;
  const itemId = random !== Math.random
    ? `item_${Math.floor(random() * 0x7fffffff).toString(36)}_${Math.floor(random() * 0x7fffffff).toString(36)}`
    : `item_${Date.now().toString(36)}_${random().toString(36).slice(2, 7)}`;

  const item = {
    id: itemId,
    name: itemName,
    catalogId: catalogPick?.id || null,
    aiPrompt: catalogPick?.aiPrompt || '',
    contentTags: catalogPick?.tags || [],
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
    appearance: buildAppearance(baseType, random),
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
  }
  if (base.armorBase) {
    item.armorBase = base.armorBase;
    item.armorType = base.armorType || 'light';
    item.stats.armor = base.armorBase;
  } else if (base.armor) {
    item.stats.armor = base.armor;
    if (baseType === 'shield') item.shield = true;
  }
  if (base.charged) item.requiresAttunement = chance(RARITIES[resolvedRarity]?.attuneChance ?? 0.5, random);
  if (base.attune) item.requiresAttunement = chance(RARITIES[resolvedRarity]?.attuneChance ?? 0.5, random) || rarityRank(resolvedRarity) >= 2;

  primaryAffix(item, baseType, resolvedRarity, prefix, random);
  if (baseType === 'weapon' && item.magicBonus) {
    item.stats.damage = item.magicBonus;
  }
  for (const effect of chooseAffixes(baseType, resolvedRarity, random)) {
    if (item.effects.some(e => e.id === effect.id)) continue;
    item.effects.push({ ...effect });
    if (effect.kind === 'ac') item.acBonus = (item.acBonus || 0) + (effect.value || 0);
    if (effect.kind === 'skill') item.skillBonuses.push({ skill: effect.skill, value: effect.value });
    if (effect.kind === 'stat') item.statBonuses.push({ stat: effect.stat, value: effect.value });
    if (effect.kind === 'resistance') item.resistances.push(effect.damageType);
    if (effect.kind === 'speed') item.speedBonus = (item.speedBonus || 0) + effect.value;
    if (effect.kind === 'utility') item.utility = effect.description;
  }

  const makeCursed = cursed === true || (cursed !== false && chance(RARITIES[resolvedRarity]?.curseChance ?? 0.1, random));
  if (makeCursed) {
    const curse = CURSE_RARITIES(resolvedRarity, 0, random);
    const catalog = applyActiveModPacks({ curses: CURSE_CATALOG }).curses;
    const curseDef = curse || pick(catalog.length > 0 ? catalog : CURSE_CATALOG, random);
    item.curse = { ...curseDef, revealed: false, removed: false };
    item.warning = curseDef.warning;
    item.tags.push('cursed');
    item.value = Math.floor(item.value * 0.6);
  }

  const baseValue = RARITIES[resolvedRarity]?.value || 100;
  item.value = Math.floor((item.value || 0) + baseValue * (0.75 + random() * 0.5) + (base.value || 0));
  item.creator = pick(['a forgotten smith', 'the Wardens of Thornwall', 'a drowned artificer', 'an exiled court wizard', 'the Moon Court', 'a nameless order', 'a dragon-hoard survivor'], random);
  item.history = chance(0.5, random)
    ? `Forged by ${item.creator}; it passed through three owners and one war.`
    : `Recovered from a ruin where ${item.creator} once worked.`;
  item.description = buildDescription(item);
  return item;
}

function buildDescription(item) {
  const parts = [];
  const rank = rarityRank(item.rarity);
  if (item.damageDie) parts.push(`${item.damageDie} ${item.damageType} damage.`);
  if (item.armorBase) parts.push(`Base AC ${item.armorBase}.`);
  else if (item.stats?.armor) parts.push(`+${item.stats.armor} AC.`);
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

export function generateLoot({ level = 1, cr = 0, rarity, count = 1, theme, type, random = Math.random } = {}) {
  const resolved = rarity && RARITY_ORDER.includes(String(rarity).toLowerCase())
    ? String(rarity).toLowerCase()
    : rollRarity(level + Math.floor(cr / 2), random);
  const items = [];
  const itemCount = count || (chance(0.55, random) ? 1 : 0);
  for (let i = 0; i < itemCount; i++) {
    items.push(generateItem({ rarity: resolved, level, theme, type, random }));
  }
  if (!count && chance(0.3, random)) {
    const lower = RARITY_ORDER[Math.max(0, rarityRank(resolved) - 1)];
    items.push(generateItem({ rarity: lower, level, theme, random }));
  }
  const goldDice = resolved === 'legendary' ? '6d100' : resolved === 'very rare' ? '4d100' : resolved === 'rare' ? '2d100' : resolved === 'uncommon' ? '4d10' : '2d6';
  return { gold: rollExpression(goldDice, random).total, items, rarity: resolved };
}

export function generateShopMagic(level = 1, count = 3, random = Math.random) {
  return Array.from({ length: count }, () => {
    const item = generateItem({ rarity: rollRarity(Math.max(1, level - 2), random), level, cursed: false, identified: true, random });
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
  if (item.identified === false) return false;
  if (!item.requiresAttunement) return true;
  return (state.attunedItems || []).includes(item.id);
}

export function itemEffectsForPrompt(state) {
  const equipment = Object.values(state.equipment || {}).filter(Boolean);
  const active = equipment.filter(item => itemIsActive(item, state));
  const lines = active.map(item => {
    if (item.identified === false) return `${itemPromptLabel(item)} (equipped; properties unknown)`;
    const effects = (item.effects || []).map(e => e.description).join(' ');
    const lore = item.aiPrompt ? ` Lore seed (fill placeholders): ${item.aiPrompt}` : '';
    return `${item.name}${item.attackBonus ? ` (+${item.attackBonus} attack)` : ''}${item.acBonus ? ` (+${item.acBonus} AC)` : ''}${effects ? `: ${effects}` : ''}${lore}`;
  });
  const attuned = (state.attunedItems || []).length;
  return { lines, attuned, maxAttuned: 3 };
}
