// Pre-narration combat strike & enemy counter-turn resolution extracted from prepare.js.

import { applyEvent } from './events.js';
import { createSeededRng } from '../rules/prng';
import { rollExpression } from '../rules/dice-engine';
import { effectiveStats } from '../rules/equipment';
import { evaluateEnemyMorale, resolveEnemyTurn } from '../rules/tactical-open';
import { applyWeaponMasteryInCombat } from '../rules/combat/masteries.js';
import { applyMookOverflowDamage, rollStuntDeed } from '../rules/combat/intents.js';
import { createBattlefieldZones } from '../rules/combat/zones.js';
import { settleCombatVictoryDraft } from './rewards.js';
import { applyRuleElementsToDraft, applyVolume2CombatSystems } from './prepare-systems.js';

function pickEnemyTarget(enemies = [], cmd = '') {
  const live = enemies.filter(e => !e.defeated && e.hp > 0);
  if (!live.length) return null;
  const lower = String(cmd || '').toLowerCase();
  if (lower) {
    const named = live.find(e => e.name && lower.includes(String(e.name).toLowerCase()));
    if (named) return named;
  }
  return live[0];
}

export function resolvePreNarrationPlayerAttack({ draftState, events, check, turnRand, cmd = '' }) {
  let preResolvedPlayerHit = null;
  if (check?.skill === 'attack' && check.success && draftState.combat?.active) {
    const target = pickEnemyTarget(draftState.combat.enemies, cmd);
    if (target) {
      const weapon = draftState.equipment?.mainhand;
      const offhandWeapon = draftState.equipment?.offhand;
      const dmgDie = weapon?.damageDie || '1d8';
      const strMod = Math.floor(((effectiveStats(draftState).str || 10) - 10) / 2);
      const bonusDmg = Number(weapon?.stats?.damage || 0) + Math.max(0, strMod);
      const rolled = rollExpression(dmgDie, turnRand);
      const critExtra = check.criticalSuccess ? rollExpression(dmgDie, turnRand).total : 0;
      const ruleEval = applyRuleElementsToDraft(draftState, events, check);
      draftState = ruleEval.draftState;
      const dmg = Math.max(1, rolled.total + critExtra + bonusDmg + (ruleEval.bonus || 0));
      draftState = applyVolume2CombatSystems({ draftState, events, check, target, cmd, dmg });
      const overflow = applyMookOverflowDamage(draftState.combat.enemies, target.id, dmg);
      let enemies = overflow.enemies;
      const zones = draftState.combat.zones || createBattlefieldZones(draftState.currentLocation, draftState.zoneChemistry);
      const masteryRes = applyWeaponMasteryInCombat({
        weapon,
        hit: true,
        abilityMod: strMod,
        profBonus: draftState.proficiencyBonus || 2,
        target,
        enemies,
        combat: draftState.combat,
        zones,
        offhandWeapon,
        random: turnRand,
      });
      enemies = masteryRes.enemies;
      const stunt = rollStuntDeed(cmd, draftState.level || 1, turnRand);
      const updatedTarget = enemies.find(e => e.id === target.id) || target;
      const newHp = updatedTarget.hp;
      const defeatedNow = overflow.defeatedIds.length || (newHp <= 0 ? 1 : 0);
      if (!enemies.every(e => e.defeated || e.hp <= 0)) {
        const moraleRes = evaluateEnemyMorale(enemies, defeatedNow, turnRand);
        enemies = moraleRes.enemies;
        moraleRes.messages.forEach(msg => {
          draftState = applyEvent(draftState, events, 'ADD_SYSTEM', { text: `⚑ Morale: ${msg}` });
        });
      }
      const masteryNote = [masteryRes?.note, stunt?.note].filter(Boolean).join(' ');
      preResolvedPlayerHit = { target: target.name, damage: dmg + (masteryRes.extraDamage || 0), remainingHp: newHp, defeated: newHp <= 0, ...(masteryNote ? { masteryNote } : {}) };
      draftState = applyEvent(draftState, events, 'ADD_SYSTEM', {
        text: `⚔ Your strike hits ${target.name} for ${dmg} damage (${newHp}/${target.maxHp} HP).${masteryNote ? ` ${masteryNote}` : ''}`,
      });
      const combatUpdate = { enemies, zones, ...(masteryRes.combatPatch || {}) };
      if (draftState.combat.vexedTargetId === target.id && !masteryRes.combatPatch?.vexedTargetId) {
        combatUpdate.vexedTargetId = null;
      }
      if (enemies.every(e => e.defeated || e.hp <= 0)) {
        draftState = applyEvent(draftState, events, 'UPDATE_COMBAT', combatUpdate);
        draftState = settleCombatVictoryDraft(draftState, events, { random: turnRand });
      } else {
        draftState = applyEvent(draftState, events, 'UPDATE_COMBAT', combatUpdate);
      }
    }
  } else if (check?.skill === 'attack' && !check.success && draftState.combat?.active) {
    const target = pickEnemyTarget(draftState.combat.enemies, cmd);
    const weapon = draftState.equipment?.mainhand;
    const strMod = Math.floor(((effectiveStats(draftState).str || 10) - 10) / 2);
    const zones = draftState.combat.zones || createBattlefieldZones(draftState.currentLocation, draftState.zoneChemistry);
    const graze = target ? applyWeaponMasteryInCombat({
      weapon, hit: false, abilityMod: strMod, target, enemies: draftState.combat.enemies, combat: draftState.combat, zones, random: turnRand,
    }) : null;
    if (graze?.extraDamage > 0) {
      const enemies = graze.enemies;
      const updatedTarget = enemies.find(e => e.id === target.id) || target;
      draftState = applyEvent(draftState, events, 'ADD_SYSTEM', {
        text: `⚔ ${graze.note} (${updatedTarget.hp}/${target.maxHp} HP).`,
      });
      draftState = applyEvent(draftState, events, 'UPDATE_COMBAT', { enemies, zones });
      if (enemies.every(e => e.defeated || e.hp <= 0)) {
        draftState = settleCombatVictoryDraft(draftState, events, { random: turnRand });
      }
    }
  }
  return { draftState, preResolvedPlayerHit };
}

export function resolvePreNarrationEnemyTurn({ committedState, draftState, events, cmd, check }) {
  const escapeAttempt = /\b(disengage|retreat|flee|escape|run away)\b/i.test(cmd);
  const escapedCleanly = escapeAttempt && check?.success === true;
  let resolvedEnemyTurn = null;
  let tookEnemyDamage = false;

  if (committedState.combat?.active && draftState.combat?.active && !escapedCleanly) {
    const liveFoes = (draftState.combat.enemies || []).filter(e => !e.defeated && e.hp > 0);
    if (liveFoes.length > 0) {
      const enemyRand = createSeededRng((committedState.rngSeed || 1337) + (committedState.turn || 0) * 137 + 41);
      const enemyTurn = resolveEnemyTurn(draftState, committedState.combat?.nextIntent, enemyRand);
      if (enemyTurn) {
        resolvedEnemyTurn = enemyTurn;
        if (enemyTurn.totalDamage > 0) {
          tookEnemyDamage = true;
          draftState = applyEvent(draftState, events, 'DAMAGE_CHARACTER', { amount: enemyTurn.totalDamage, source: 'enemy' });
        }
        if (enemyTurn.anyCrit) {
          draftState = applyEvent(draftState, events, 'ADJUST_STRAIN', { track: 'body', delta: 1 });
        }
        draftState = applyEvent(draftState, events, 'UPDATE_COMBAT', { lastEnemyAction: enemyTurn.summary });
        draftState = applyEvent(draftState, events, 'ADD_SYSTEM', { text: `⚔ Enemy turn: ${enemyTurn.summary}.` });
        if (enemyTurn.totalDamage > 0 && (draftState.character?.hp || 0) <= 0) {
          draftState = applyEvent(draftState, events, 'ADD_SYSTEM', { text: 'Your strength gives out. Sounds drift in and out of reach.' });
        }
      }
    }
  } else if (escapedCleanly && draftState.combat?.active) {
    draftState = applyEvent(draftState, events, 'END_COMBAT');
    draftState = applyEvent(draftState, events, 'ADD_SYSTEM', { text: '🏃 You break away cleanly from combat!' });
  }
  return { draftState, resolvedEnemyTurn, tookEnemyDamage };
}
