import { identifyItem } from '../world/item-generator';
import { effectiveCharacter } from '../rules/equipment';
import { settleCombatVictoryDraft } from './rewards.js';

export function buildSpellPreEvents(currentState, spellName, castLevel = null, { castSpell, canCastSpell } = {}) {
  const cast = canCastSpell(currentState, spellName);
  if (!cast.ok) return { ok: false, reason: cast.reason };
  const data = cast.data;
  let slotLevel = cast.slotLevel;
  if (castLevel && castLevel > (data.level || 0)) {
    const req = currentState.spellSlots?.[`level${castLevel}`];
    if (!req || req.used >= req.max) return { ok: false, reason: `No level ${castLevel} spell slots left.` };
    slotLevel = castLevel;
  }

  const preEvents = [];
  if (data.effect?.kind === 'identify') {
    const target = [...(currentState.inventory || []), ...Object.values(currentState.equipment || {})]
      .find(it => it && (it.identified === false || (it.curse && !it.curse.removed)));
    if (!target) return { ok: false, reason: 'Nothing here needs identifying.' };
    preEvents.push({ type: 'UPDATE_ITEM', payload: identifyItem(target) });
    if (slotLevel > 0) preEvents.push({ type: 'USE_SPELL_SLOT', payload: slotLevel });
    preEvents.push({ type: 'ADD_SYSTEM', payload: { text: `Identify: ${target.name}.${target.curse ? ` Warning: ${target.warning || target.curse.warning}` : ''}` } });
    return {
      ok: true,
      preEvents,
      actionCommand: `cast Identify on ${target.name}`,
      actionDisplay: `Cast Identify on ${target.name}`,
      spellCast: { summary: `Identify revealed ${target.name}.` },
      skipStateUpdates: true,
    };
  }

  if (data.effect?.kind === 'remove_curse') {
    const curse = (currentState.curses || []).find(c => !c.removed);
    if (!curse) return { ok: false, reason: 'There is no curse to remove.' };
    preEvents.push({ type: 'REMOVE_CURSE', payload: curse.id });
    if (slotLevel > 0) preEvents.push({ type: 'USE_SPELL_SLOT', payload: slotLevel });
    preEvents.push({ type: 'ADD_SYSTEM', payload: { text: `Remove Curse: ${curse.name} is broken.` } });
    return {
      ok: true,
      preEvents,
      actionCommand: 'cast Remove Curse',
      actionDisplay: 'Cast Remove Curse',
      spellCast: { summary: `Broke curse ${curse.name}.` },
      skipStateUpdates: true,
    };
  }

  const result = castSpell({
    spellName: data.name,
    state: currentState,
    character: effectiveCharacter(currentState),
    className: currentState.character.class,
    level: currentState.level,
    proficiencyBonus: currentState.proficiencyBonus,
    slotLevel,
  });
  if (!result.ok) return { ok: false, reason: result.reason };
  if (result.slotLevel > 0) preEvents.push({ type: 'USE_SPELL_SLOT', payload: result.slotLevel });
  if (result.healing) {
    const hp = Math.min(currentState.character.maxHp, currentState.character.hp + result.healing);
    preEvents.push({ type: 'UPDATE_CHARACTER', payload: { hp } });
  }
  if (result.damage && currentState.combat?.active) {
    const target = (currentState.combat.enemies || []).find(e => !e.defeated && e.hp > 0);
    if (target) {
      const newHp = Math.max(0, target.hp - result.damage);
      const enemies = currentState.combat.enemies.map(e => (e.id === target.id ? { ...e, hp: newHp, defeated: newHp <= 0 } : e));
      preEvents.push({ type: 'UPDATE_COMBAT', payload: { enemies } });
      if (enemies.every(e => e.defeated || e.hp <= 0)) {
        const victoryEvents = [];
        settleCombatVictoryDraft({ ...currentState, combat: { ...currentState.combat, enemies } }, victoryEvents);
        preEvents.push(...victoryEvents);
      }
    }
  }
  const summary = [`Cast ${data.name}${result.slotLevel ? ` (Lv${result.slotLevel})` : ''}.`, ...result.messages.filter(Boolean)].join(' ');
  preEvents.push({ type: 'ADD_SYSTEM', payload: { text: `🎲 ${summary}` } });
  return {
    ok: true,
    preEvents,
    actionCommand: `cast ${data.name}`,
    actionDisplay: `Cast ${data.name}`,
    spellCast: { summary },
    skipStateUpdates: true,
  };
}
