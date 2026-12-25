import { ABILITY_NAMES, SKILL_ABILITY, rollExpression, rollSavingThrow } from './dice-engine';

export function activeCurses(state) {
  return (state?.curses || []).filter(c => !c.removed);
}

export function curseForItem(state, itemId) {
  return activeCurses(state).find(c => c.itemId === itemId) || null;
}

export function curseById(state, curseId) {
  return activeCurses(state).find(c => c.id === curseId) || null;
}

export function canUnequipItem(state, item) {
  if (!item?.id) return true;
  return !activeCurses(state).some(c => c.itemId === item.id && c.effect?.kind === 'binding');
}

export function curseForCheck(state, skill) {
  const ability = SKILL_ABILITY[skill];
  return activeCurses(state).find(c =>
    c.effect?.kind === 'disadvantage'
    && (!c.effect.ability || c.effect.ability === ability)
    && (!c.effect.check || c.effect.check === skill)
  ) || null;
}

export function curseCheckMode(state, skill) {
  return curseForCheck(state, skill) ? 'disadvantage' : 'normal';
}

export function curseAcPenalty(state) {
  return activeCurses(state).reduce((sum, c) => sum + (c.revealed && c.effect?.kind === 'ac' ? (c.effect.value || 0) : 0), 0);
}

export function curseSummary(curse) {
  if (!curse) return '';
  if (!curse.revealed) return curse.warning || 'A lingering dread clings to it.';
  return curse.description || curse.effect?.kind || 'Cursed';
}

// Long-rest nightmare check.
export function resolveRestCurses(state, { character, proficiencyBonus, saveProficiencies, bonus = 0 } = {}) {
  const results = [];
  for (const curse of activeCurses(state)) {
    if (curse.effect?.kind !== 'rest_save') continue;
    const save = rollSavingThrow({
      character,
      ability: curse.effect.ability || 'wis',
      dc: curse.effect.dc || 13,
      proficiencyBonus,
      saveProficiencies,
      bonus,
    });
    results.push({ curse, save, reveal: !curse.revealed });
  }
  return results;
}

// Dawn effects: gold tithe and life drain.
export function resolveDawnCurses(state) {
  let hpLoss = 0;
  let goldLoss = 0;
  const messages = [];
  const revealIds = [];
  for (const curse of activeCurses(state)) {
    const effect = curse.effect || {};
    if (effect.kind !== 'dawn_gold' && effect.kind !== 'dawn_damage') continue;
    if (!curse.revealed) revealIds.push(curse.id);
    if (effect.kind === 'dawn_gold') {
      const roll = rollExpression(effect.dice || '1d10');
      goldLoss += roll.total;
      messages.push(`${curse.name}: ${roll.total} gold vanishes from your purse.`);
    }
    if (effect.kind === 'dawn_damage') {
      const roll = rollExpression(effect.dice || '1d6');
      hpLoss += roll.total;
      messages.push(`${curse.name}: you lose ${roll.total} hit points to ${effect.damageType || 'necrotic'} harm.`);
    }
  }
  return { hpLoss, goldLoss, messages, revealIds };
}

// A kill triggers a bloodthirst save.
export function resolveKillCurses(state, { character, proficiencyBonus, saveProficiencies, bonus = 0 } = {}) {
  const results = [];
  for (const curse of activeCurses(state)) {
    if (curse.effect?.kind !== 'kill_save') continue;
    if (!curse.revealed) results.push({ curse, reveal: true });
    const save = rollSavingThrow({
      character,
      ability: curse.effect.ability || 'wis',
      dc: curse.effect.dc || 12,
      proficiencyBonus,
      saveProficiencies,
      bonus,
    });
    const damage = save.success ? 0 : rollExpression(curse.effect.dice || '2d6').total;
    results.push({ curse, save, damage, damageType: curse.effect.damageType || 'psychic' });
  }
  return results;
}

export function curseLinesForPrompt(state) {
  const curses = activeCurses(state);
  if (curses.length === 0) return [];
  return curses.map(c => {
    if (!c.revealed) return `${c.name}: hidden curse (${c.warning || 'an uneasy feeling'}). Foreshadow it; do not state its mechanics.`;
    const seed = c.aiPrompt ? ` Lore seed (fill placeholders): ${c.aiPrompt}` : '';
    return `${c.name} (${ABILITY_NAMES[c.effect?.ability] || 'curse'}): ${c.description || c.effect?.kind}${seed}`;
  });
}

export function describeCurseForUi(curse) {
  if (!curse) return null;
  return {
    id: curse.id,
    name: curse.name,
    source: curse.source || 'a cursed item',
    revealed: !!curse.revealed,
    summary: curseSummary(curse),
    effect: curse.revealed ? curse.description : 'Unknown',
    save: curse.effect?.ability ? `${ABILITY_NAMES[curse.effect.ability]} DC ${curse.effect.dc || 13}` : null,
  };
}
