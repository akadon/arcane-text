// Combat, hazard, form-shift & zone-chemistry helpers extracted from resolve-delta.js.

import { applyEvent } from './events.js';
import { advanceThreatStage } from '../core/director';
import { createSeededRng } from '../rules/prng';
import { evaluateTransformationDefense, applyFormAndAnatomyEvents } from './transformation.js';
import { describeCheck } from '../rules/dice-engine';
import { findTransformationStage } from '../world/transformations';
import { evaluateEnemyMorale, getEnemyNextIntent } from '../rules/tactical-open';
import { settleCombatVictoryDraft } from './rewards.js';
import { tickZoneChemistry, inferChemistryTagFromCommand, applyZoneChemistry } from '../rules/zone-chemistry';

export function applyThreatShiftDelta(ctx, allowSave = true) {
  let { nextState } = ctx;
  const { events, draft, changeAllowed, isPopulatedTown } = ctx;
  const combat = nextState.combat;
  if (ctx.formChanged || !combat?.active || !combat.threatTrait || !changeAllowed || nextState.character.hp <= 0 || ctx.threatShift?.form) {
    return null;
  }
  const nextStageInfo = advanceThreatStage(combat);
  if (!nextStageInfo) return null;
  const saveRand = createSeededRng((nextState.rngSeed || 1337) + (nextState.turn || 0) * 149 + (combat.threatStage || 0) * 13);
  const def = evaluateTransformationDefense(nextState, {
    nextForm: nextStageInfo.form || '',
    description: nextStageInfo.appearance || '',
    traitName: combat.threatTrait.name,
    traitId: combat.threatTrait.id,
    stage: combat.threatStage || 0,
    command: draft.command,
    requireSave: allowSave,
    random: saveRand,
  });
  if (def.save) {
    nextState = applyEvent(nextState, events, 'ADD_DICE_ROLL', {
      ...def.save,
      label: `${combat.threatTrait.name} save`,
      at: new Date().toISOString(),
      detail: describeCheck(def.save),
    });
  }
  if (def.resisted) {
    nextState = applyEvent(nextState, events, 'ADD_SYSTEM', {
      text: `🛡 Resisted ${combat.threatTrait.name}! (${describeCheck(def.save)})`,
    });
    ctx.nextState = nextState;
    return null;
  }
  if (def.save) {
    nextState = applyEvent(nextState, events, 'ADD_SYSTEM', {
      text: `⚠ Failed ${def.ability.toUpperCase()} save vs ${combat.threatTrait.name} (${describeCheck(def.save)})!`,
    });
  }
  nextState = applyEvent(nextState, events, 'UPDATE_COMBAT', { threatStage: nextStageInfo.nextStage });
  nextState = applyEvent(nextState, events, 'ADD_SYSTEM', {
    text: `${combat.threatTrait.name} (${nextStageInfo.nextStage}/${nextStageInfo.maxStage}): ${nextStageInfo.cue}`,
  });
  let tags = null;
  if (nextStageInfo.form) {
    const stageMatch = findTransformationStage(nextStageInfo.form);
    tags = stageMatch?.tree?.tags || null;
    nextState = applyFormAndAnatomyEvents(nextState, events, {
      nextForm: nextStageInfo.form,
      description: nextStageInfo.appearance || '',
      tags,
      traitName: combat.threatTrait.name,
      witnessed: isPopulatedTown(),
    });
    ctx.formChanged = true;
  }
  ctx.nextState = nextState;
  return { nextStage: nextStageInfo.nextStage, form: nextStageInfo.form || '', tags };
}

export function resolveEnemyDamageDelta(ctx, u) {
  if (ctx.draft.preResolvedPlayerHit) return;
  let { nextState } = ctx;
  const { events, unlockedAchievements } = ctx;
  const combat = nextState.combat;
  if (!combat?.active) return;
  const target = (combat.enemies || []).find(e => !e.defeated && e.hp > 0);
  if (!target) return;
  const newHp = Math.max(0, target.hp - u.amount);
  const defeatedNow = newHp <= 0 ? 1 : 0;
  let enemies = combat.enemies.map(e => (e.id === target.id ? { ...e, hp: newHp, defeated: newHp <= 0 } : e));
  if (!enemies.every(e => e.defeated || e.hp <= 0)) {
    const moraleRand = createSeededRng((nextState.rngSeed || 1337) + (nextState.turn || 0) * 157 + u.amount);
    const moraleRes = evaluateEnemyMorale(enemies, defeatedNow, moraleRand);
    enemies = moraleRes.enemies;
    moraleRes.messages.forEach(msg => {
      nextState = applyEvent(nextState, events, 'ADD_SYSTEM', { text: `⚑ Morale: ${msg}` });
    });
  }
  if (enemies.every(e => e.defeated || e.hp <= 0)) {
    nextState = applyEvent(nextState, events, 'UPDATE_COMBAT', { enemies });
    nextState = settleCombatVictoryDraft(nextState, events);
    unlockedAchievements.push('first_blood');
  } else {
    const nextRound = (combat.round || 1) + 1;
    const nextTarget = enemies.find(e => !e.defeated && e.hp > 0) || target;
    nextState = applyEvent(nextState, events, 'UPDATE_COMBAT', {
      enemies,
      round: nextRound,
      escalation: Math.min(6, (combat.escalation ?? 0) + 1),
      nextIntent: getEnemyNextIntent(nextTarget, nextRound, combat.threatTrait),
    });
  }
  ctx.nextState = nextState;
}

export function resolvePlayerDamageDelta(ctx, u) {
  const { nextState, events, draft } = ctx;
  if (nextState.combatStyle === 'story' && !draft.hazardTriggered && !nextState.activeTraps?.length) return;
  const failedRisky = draft.check?.success === false && ['risky', 'desperate'].includes(draft.actionSpec?.position || 'risky');
  const hasTrap = (nextState.activeTraps || []).length > 0;
  const authorized = !draft.tookEnemyDamage && !ctx.hazardDamageApplied && (draft.hazardTriggered || failedRisky || hasTrap);
  if (!authorized) return;
  ctx.hazardDamageApplied = true;
  const dmg = Math.max(1, Math.min(30, Math.round(Number(u.amount) || 0)));
  let updated = applyEvent(nextState, events, 'DAMAGE_CHARACTER', { amount: dmg, source: 'hazard' });
  updated = applyEvent(updated, events, 'ADD_SYSTEM', {
    text: `💥 Took ${dmg} hazard damage (${updated.character?.hp || 0}/${updated.character?.maxHp || 10} HP).`,
  });
  ctx.nextState = updated;
}

export function resolveCharacterFormDelta(ctx, u) {
  if (!ctx.changeAllowed || ctx.threatShift?.form) return;
  let { nextState } = ctx;
  const { events, draft, options, isPopulatedTown } = ctx;
  const previousForm = nextState.character?.form || '';
  const previousDesc = nextState.character?.formDescription || '';
  const nextForm = u.form !== undefined ? u.form : previousForm;
  const nextDesc = u.description || '';
  const changed = nextForm !== previousForm;
  if (!changed && (!nextDesc || nextDesc === previousDesc)) return;
  const requireSave = Boolean(options.requireDirectFormSave || nextState.combat?.active);
  const saveRand = createSeededRng((nextState.rngSeed || 1337) + (nextState.turn || 0) * 167);
  const def = evaluateTransformationDefense(nextState, {
    nextForm,
    description: changed ? nextDesc : (nextDesc || previousDesc),
    traitName: 'Transformation',
    stage: 1,
    command: draft.command,
    requireSave,
    random: saveRand,
  });
  if (def.resisted) {
    nextState = applyEvent(nextState, events, 'ADD_SYSTEM', {
      text: `🛡 Resisted form shift! (${describeCheck(def.save)})`,
    });
  } else {
    nextState = applyFormAndAnatomyEvents(nextState, events, {
      nextForm: def.nextForm,
      description: def.description,
      witnessed: isPopulatedTown(),
    });
    if (changed) ctx.formChanged = true;
  }
  ctx.nextState = nextState;
}

export function resolveZoneChemistryTurn(ctx) {
  let { nextState } = ctx;
  if (!nextState.combat?.active) return;
  let nextChem = tickZoneChemistry(nextState.zoneChemistry);
  const chemTag = inferChemistryTagFromCommand(ctx.draft.command);
  if (chemTag) {
    const chemRes = applyZoneChemistry(nextChem, 'near', chemTag);
    nextChem = chemRes.state;
    if (chemRes.reaction) {
      nextState = applyEvent(nextState, ctx.events, 'ADD_SYSTEM', {
        text: `⚗ Zone Chemistry (${chemRes.reaction.lane.toUpperCase()}): ${chemRes.reaction.summary}`,
      });
    }
  }
  ctx.nextState = applyEvent(nextState, ctx.events, 'SET_ZONE_CHEMISTRY', nextChem);
}
