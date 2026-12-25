import { itemIsActive } from '../world/item-generator';
import { getTransformationSkillBonus } from '../world/transformations';

export function activeEquipment(state) {
  return Object.values(state?.equipment || {}).filter(item => item && itemIsActive(item, state));
}

export function effectiveStats(state) {
  const stats = { ...(state?.character?.stats || {}) };
  for (const item of activeEquipment(state)) {
    for (const bonus of item.statBonuses || []) {
      if (!bonus?.stat) continue;
      stats[bonus.stat] = (stats[bonus.stat] ?? 10) + (bonus.value || 0);
    }
  }
  return stats;
}

export function effectiveCharacter(state) {
  return { ...(state?.character || {}), stats: effectiveStats(state) };
}

export function skillBonus(state, skill) {
  const itemBonus = activeEquipment(state)
    .flatMap(item => item.skillBonuses || [])
    .filter(bonus => bonus.skill === skill)
    .reduce((sum, bonus) => sum + (bonus.value || 0), 0);
  const morphBonus = getTransformationSkillBonus(state?.character, skill);
  return itemBonus + morphBonus;
}

export function saveBonus(state) {
  return activeEquipment(state).reduce((sum, item) =>
    sum + (item.effects || [])
      .filter(effect => effect.kind === 'save')
      .reduce((inner, effect) => inner + (effect.value || 0), 0), 0);
}

export function damageResistances(state) {
  const set = new Set([
    ...(state?.damageResistances || []),
    ...(state?.character?.damageResistances || []),
  ]);
  for (const item of activeEquipment(state)) {
    for (const type of item.resistances || []) set.add(type);
  }
  return [...set];
}

export function itemEffectsSummary(state) {
  return activeEquipment(state).map(item => ({
    name: item.name,
    effects: (item.effects || []).map(effect => effect.description).filter(Boolean),
  }));
}
