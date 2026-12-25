import { getSavingThrowMod } from './skills.js';

// --- Armor Class ---
export const ARMOR_TYPES = {
  none:        { base: 10, dexMax: Infinity, stealthPenalty: false, category: 'none' },
  padded:      { base: 11, dexMax: Infinity, stealthPenalty: true, category: 'light' },
  leather:     { base: 11, dexMax: Infinity, stealthPenalty: false, category: 'light' },
  studded:     { base: 12, dexMax: Infinity, stealthPenalty: false, category: 'light' },
  hide:        { base: 12, dexMax: 2, stealthPenalty: false, category: 'medium' },
  chain_shirt: { base: 13, dexMax: 2, stealthPenalty: false, category: 'medium' },
  scale_mail:  { base: 14, dexMax: 2, stealthPenalty: true, category: 'medium' },
  breastplate: { base: 14, dexMax: 2, stealthPenalty: false, category: 'medium' },
  half_plate:  { base: 15, dexMax: 2, stealthPenalty: true, category: 'medium' },
  ring_mail:   { base: 14, dexMax: 0, stealthPenalty: true, category: 'heavy' },
  chain_mail:  { base: 16, dexMax: 0, stealthPenalty: true, category: 'heavy' },
  splint:      { base: 17, dexMax: 0, stealthPenalty: true, category: 'heavy' },
  plate:       { base: 18, dexMax: 0, stealthPenalty: true, category: 'heavy' },
};

export function computeAC(stats, equippedArmor, shield, miscBonus = 0) {
  const dexMod = Math.floor(((stats.dex || 10) - 10) / 2);
  if (!equippedArmor || equippedArmor === 'none') {
    return 10 + dexMod + (shield ? 2 : 0) + miscBonus;
  }
  const armor = ARMOR_TYPES[equippedArmor];
  if (!armor) return 10 + dexMod + miscBonus;
  const dexBonus = Math.min(dexMod, armor.dexMax);
  return armor.base + dexBonus + (shield ? 2 : 0) + miscBonus;
}

// --- Damage Types, Resistances, Vulnerabilities, Immunities ---
export const DAMAGE_TYPES = [
  'acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning',
  'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder',
];

export function applyDamageResistance(damage, type, resistances, vulnerabilities, immunities) {
  if (immunities?.includes(type)) return 0;
  if (vulnerabilities?.includes(type)) return damage * 2;
  if (resistances?.includes(type)) return Math.floor(damage / 2);
  return damage;
}

// --- Hit Dice ---
export function getHitDie(className) {
  const dice = { Warrior: 10, Mage: 6, Rogue: 8, Cleric: 8, Ranger: 10, Warlock: 8 };
  return dice[className] || 8;
}

export function getMaxHitDice(level) {
  return level;
}

// --- Exhaustion ---
export const EXHAUSTION_LEVELS = {
  1: 'Disadvantage on ability checks',
  2: 'Speed halved',
  3: 'Disadvantage on attack rolls and saving throws',
  4: 'Hit point maximum halved',
  5: 'Speed reduced to 0',
  6: 'Death',
};

export function applyExhaustionEffects(exhaustionLevel) {
  return {
    checkDisadvantage: exhaustionLevel >= 1,
    speedHalved: exhaustionLevel >= 2,
    attackSaveDisadvantage: exhaustionLevel >= 3,
    hpMaxHalved: exhaustionLevel >= 4,
    speedZero: exhaustionLevel >= 5,
    dead: exhaustionLevel >= 6,
    description: EXHAUSTION_LEVELS[exhaustionLevel] || null,
  };
}

// --- Concentration ---
export function concentrationCheck(stats, proficiencyBonus, saveProficiencies, damageTaken) {
  const dc = Math.max(10, Math.floor(damageTaken / 2));
  const conMod = getSavingThrowMod('con', stats, proficiencyBonus, saveProficiencies);
  return { dc, modifier: conMod, description: `DC ${dc} Constitution saving throw to maintain concentration` };
}

// --- Cover System ---
export const COVER = {
  none:         { ac: 0, dex: 0, description: 'No cover' },
  half:         { ac: 2, dex: 2, description: 'Half cover (+2 AC, +2 DEX saves)' },
  threeQuarter: { ac: 5, dex: 5, description: 'Three-quarters cover (+5 AC, +5 DEX saves)' },
  full:         { ac: Infinity, dex: Infinity, description: 'Full cover (cannot be targeted)' },
};
