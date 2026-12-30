import { abilityMod, rollD20, rollExpression } from './dice-engine';
import { SPELLS } from '../catalog/spellsCatalog.js';
export { SPELLS };

export const SPELLCASTING_ABILITY = {
  mage: 'int', wizard: 'int', cleric: 'wis', druid: 'wis', warlock: 'cha',
  ranger: 'wis', paladin: 'cha', bard: 'cha', sorcerer: 'cha',
  rogue: 'int', fighter: 'int',
};

export function normalizeSpellName(name) {
  return String(name || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function getSpell(name) {
  const key = normalizeSpellName(name);
  if (!key || key.length < 2) return null;
  if (SPELLS[key]) return SPELLS[key];
  if (key.length < 3) return null;
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const wordRe = new RegExp(`\\b${escaped}\\b`, 'i');
  const found = Object.keys(SPELLS).find(k => wordRe.test(k) || k.startsWith(key));
  return found ? SPELLS[found] : null;
}

export function spellcastingAbility(className) {
  return SPELLCASTING_ABILITY[String(className || '').toLowerCase()] || 'int';
}

export function spellModifier(character, className) {
  const ability = spellcastingAbility(className);
  return { ability, modifier: abilityMod(character?.stats?.[ability] ?? 10) };
}

export function spellAttackBonus(character, className, proficiencyBonus = 2) {
  return spellModifier(character, className).modifier + proficiencyBonus;
}

export function spellSaveDC(character, className, proficiencyBonus = 2) {
  return 8 + proficiencyBonus + spellModifier(character, className).modifier;
}

export function knownSpell(state, spellName) {
  const key = normalizeSpellName(spellName);
  if (!key || key.length < 2) return undefined;
  return (state?.knownSpells || []).find(s => normalizeSpellName(s.name) === key);
}

export function availableSlots(state, level) {
  const slots = state?.spellSlots || {};
  for (let l = Math.max(1, level); l <= 9; l++) {
    const slot = slots[`level${l}`];
    if (slot && slot.used < slot.max) return l;
  }
  return null;
}

export function canCastSpell(state, spellName) {
  const data = getSpell(spellName);
  if (!data) return { ok: false, reason: 'Unknown spell', data: null };
  const known = knownSpell(state, data.name);
  if (!known) return { ok: false, reason: `You do not know ${data.name}.`, data, known: null };
  if (data.level > 0 && !known.prepared) return { ok: false, reason: `${data.name} is not prepared.`, data, known };
  if (data.level > 0) {
    const slot = availableSlots(state, data.level);
    if (!slot) return { ok: false, reason: `No spell slot of level ${data.level} or higher remains.`, data, known };
    return { ok: true, data, known, slotLevel: slot };
  }
  return { ok: true, data, known, slotLevel: 0 };
}

function rollUpcast(upcastDice, levels) {
  const match = String(upcastDice).match(/^(\d*)d(\d+)([+-]\d+)?$/);
  if (!match) return null;
  const diceCount = (parseInt(match[1] || '1', 10)) * levels;
  const modifier = match[3] ? parseInt(match[3], 10) * levels : 0;
  const expression = `${diceCount}d${match[2]}${modifier > 0 ? `+${modifier}` : modifier < 0 ? `${modifier}` : ''}`;
  return rollExpression(expression);
}

function cantripDiceFor(level, data) {
  if (!data.cantripDice) return data.dice || '1d6';
  const index = level >= 17 ? 3 : level >= 11 ? 2 : level >= 5 ? 1 : 0;
  return data.cantripDice[index];
}

export function castSpell({ spellName, state, character, className, level = 1, proficiencyBonus = 2, slotLevel }) {
  const data = getSpell(spellName);
  if (!data) return { ok: false, reason: 'Unknown spell' };
  const cast = canCastSpell(state, data.name);
  if (!cast.ok) return { ok: false, reason: cast.reason, data };

  const useLevel = slotLevel || cast.slotLevel || data.level;
  const ability = spellcastingAbility(className);
  const mod = abilityMod(character?.stats?.[ability] ?? 10);
  const attackBonus = mod + proficiencyBonus;
  const saveDC = 8 + proficiencyBonus + mod;
  const baseDice = data.level === 0 ? cantripDiceFor(level, data) : data.dice;
  const upcastLevels = data.level > 0 && useLevel > data.level ? useLevel - data.level : 0;
  const upcastBonus = upcastLevels > 0 && data.upcastDice ? rollUpcast(data.upcastDice, upcastLevels) : null;

  const result = {
    ok: true,
    data,
    slotLevel: data.level > 0 ? useLevel : 0,
    ability,
    attackBonus,
    saveDC,
    messages: [],
  };

  if (data.attack) {
    const attack = rollD20({ modifier: attackBonus });
    result.attack = attack;
    const damageRoll = rollExpression(baseDice);
    let damage = damageRoll.total;
    if (attack.critical) damage += rollExpression(baseDice).total;
    if (data.addMod) damage += mod;
    if (upcastBonus) damage += upcastBonus.total;
    result.damage = Math.max(0, damage);
    result.damageType = data.damageType || 'force';
    result.critical = attack.critical;
    result.messages.push(`Spell attack: d20(${attack.natural}) ${attackBonus >= 0 ? '+' : ''}${attackBonus} = ${attack.total}.`);
    result.messages.push(attack.critical
      ? `Critical! Potential damage: ${result.damage} ${result.damageType}.`
      : `Damage on a hit: ${result.damage} ${result.damageType}.`);
  } else if (data.save) {
    result.saveDC = saveDC;
    result.save = data.save;
    if (baseDice) {
      const damageRoll = rollExpression(baseDice);
      const extra = upcastBonus ? upcastBonus.total : 0;
      result.damage = damageRoll.total + extra;
      result.damageType = data.damageType || 'force';
      result.messages.push(`${data.save.toUpperCase()} save DC ${saveDC}; ${data.half ? 'half damage on a success' : 'no damage on a success'}.`);
      result.messages.push(`Damage: ${result.damage} ${result.damageType}.`);
    } else {
      result.messages.push(`${data.save.toUpperCase()} save DC ${saveDC} to resist the effect.`);
    }
  } else if (data.heal) {
    const healRoll = rollExpression(baseDice);
    result.healing = healRoll.total + (data.addMod ? mod : 0) + (upcastBonus ? upcastBonus.total : 0);
    result.messages.push(`Healing: ${result.healing} hit points.`);
  } else if (data.auto) {
    const damageRoll = rollExpression(baseDice);
    result.damage = damageRoll.total + (upcastBonus ? upcastBonus.total : 0);
    result.damageType = data.damageType || 'force';
    result.messages.push(`Unavoidable damage: ${result.damage} ${result.damageType}.`);
  }

  if (data.effect) result.effect = data.effect;
  result.messages.push(data.description || '');
  return result;
}

export function spellSlotSummary(state) {
  return Object.entries(state?.spellSlots || {})
    .filter(([, slot]) => slot.max > 0)
    .map(([key, slot]) => `${key.replace('level', 'L')}:${slot.max - slot.used}/${slot.max}`)
    .join(' ');
}

export function spellSchoolIcon(school) {
  return {
    Abjuration: '🛡', Conjuration: '🌀', Divination: '👁', Enchantment: '✨',
    Evocation: '🔥', Illusion: '🎭', Necromancy: '💀', Transmutation: '⚗',
  }[school] || '✦';
}
