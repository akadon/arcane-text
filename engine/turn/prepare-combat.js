// Pre-narration combat strike & enemy counter-turn resolution extracted from prepare.js.

import { applyEvent } from './events.js';
import { createSeededRng } from '../rules/prng';
import { rollExpression } from '../rules/dice-engine';
import { effectiveStats } from '../rules/equipment';
import { evaluateEnemyMorale, resolveEnemyTurn } from '../rules/tactical-open';
import { resolveWeaponMasteryEffect } from '../rules/srd52';
import { settleCombatVictoryDraft } from './rewards.js';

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
      const dmgDie = weapon?.damageDie || '1d8';
      const strMod = Math.floor(((effectiveStats(draftState).str || 10) - 10) / 2);
      const bonusDmg = Number(weapon?.stats?.damage || 0) + Math.max(0, strMod);
      const rolled = rollExpression(dmgDie, turnRand);
      const critExtra = check.criticalSuccess ? rollExpression(dmgDie, turnRand).total : 0;
      const dmg = Math.max(1, rolled.total + critExtra + bonusDmg);
      const newHp = Math.max(0, target.hp - dmg);
      const defeatedNow = newHp <= 0 ? 1 : 0;
      let enemies = draftState.combat.enemies.map(e => (e.id === target.id ? { ...e, hp: newHp, defeated: newHp <= 0 } : e));
      if (!enemies.every(e => e.defeated || e.hp <= 0)) {
        const moraleRes = evaluateEnemyMorale(enemies, defeatedNow, turnRand);
        enemies = moraleRes.enemies;
        moraleRes.messages.forEach(msg => {
          draftState = applyEvent(draftState, events, 'ADD_SYSTEM', { text: `⚑ Morale: ${msg}` });
        });
      }
      const masteryRes = resolveWeaponMasteryEffect(weapon, {
        hit: true,
        abilityMod: strMod,
        profBonus: draftState.proficiencyBonus || 2,
        targetName: target.name,
      });
      const masteryNote = masteryRes?.note || '';
      preResolvedPlayerHit = { target: target.name, damage: dmg, remainingHp: newHp, defeated: newHp <= 0, ...(masteryNote ? { masteryNote } : {}) };
      draftState = applyEvent(draftState, events, 'ADD_SYSTEM', {
        text: `⚔ Your strike hits ${target.name} for ${dmg} damage (${newHp}/${target.maxHp} HP).${masteryNote ? ` ${masteryNote}` : ''}`,
      });
      if (enemies.every(e => e.defeated || e.hp <= 0)) {
        draftState = applyEvent(draftState, events, 'UPDATE_COMBAT', { enemies });
        draftState = settleCombatVictoryDraft(draftState, events, { random: turnRand });
      } else {
        draftState = applyEvent(draftState, events, 'UPDATE_COMBAT', { enemies });
      }
    }
  } else if (check?.skill === 'attack' && !check.success && draftState.combat?.active) {
    const target = pickEnemyTarget(draftState.combat.enemies, cmd);
    const weapon = draftState.equipment?.mainhand;
    const strMod = Math.floor(((effectiveStats(draftState).str || 10) - 10) / 2);
    const graze = target ? resolveWeaponMasteryEffect(weapon, { hit: false, abilityMod: strMod, targetName: target.name }) : null;
    if (graze?.grazeDamage > 0) {
      const newHp = Math.max(0, target.hp - graze.grazeDamage);
      const enemies = draftState.combat.enemies.map(e => (e.id === target.id ? { ...e, hp: newHp, defeated: newHp <= 0 } : e));
      draftState = applyEvent(draftState, events, 'ADD_SYSTEM', {
        text: `⚔ ${graze.note} (${newHp}/${target.maxHp} HP).`,
      });
      draftState = applyEvent(draftState, events, 'UPDATE_COMBAT', { enemies });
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
