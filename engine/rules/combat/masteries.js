// Deterministic mechanical execution of ALL 8 D&D 2024 Weapon Masteries:
// Cleave, Graze, Nick, Push, Sap, Slow, Topple, Vex.

import { inferWeaponMastery } from '../srd52.js';
import { rollD20, rollExpression } from '../dice-engine.js';
import { shoveEntityZone } from './zones.js';
import { checkIntentDisruption } from './intents.js';

export function applyWeaponMasteryInCombat({
  weapon = null,
  hit = false,
  abilityMod = 0,
  profBonus = 2,
  target = null,
  enemies = [],
  combat = {},
  zones = {},
  offhandWeapon = null,
  random = Math.random,
} = {}) {
  const mastery = inferWeaponMastery(weapon);
  if (!mastery || !target) {
    return { mastery: null, enemies, combatPatch: {}, note: '', extraDamage: 0 };
  }

  let nextEnemies = enemies.map(e => ({ ...e }));
  const combatPatch = {};
  const notes = [];
  let extraDamage = 0;

  if (!hit) {
    if (mastery.id === 'graze') {
      const grazeDmg = Math.max(1, Math.floor(Number(abilityMod) || 0));
      extraDamage = grazeDmg;
      nextEnemies = nextEnemies.map(e => (e.id === target.id
        ? { ...e, hp: Math.max(0, e.hp - grazeDmg), defeated: e.hp - grazeDmg <= 0 }
        : e));
      notes.push(`Graze deals ${grazeDmg} damage to ${target.name} on the miss.`);
    }
    return { mastery, enemies: nextEnemies, combatPatch, note: notes.join(' '), extraDamage };
  }

  const mod = Math.max(0, Math.floor(Number(abilityMod) || 0));

  switch (mastery.id) {
    case 'push': {
      const idx = nextEnemies.findIndex(e => e.id === target.id);
      if (idx >= 0) {
        const shoved = shoveEntityZone(nextEnemies[idx], zones, 1);
        const disrupted = checkIntentDisruption(shoved.entity, 'push');
        nextEnemies[idx] = disrupted.enemy;
        extraDamage += shoved.hazardDamage || 0;
        notes.push(`Push shoves ${target.name} to ${shoved.to}${shoved.hazardNote ? ` (${shoved.hazardNote})` : ''}${disrupted.disrupted ? ` — ${disrupted.note}` : ''}.`);
      }
      break;
    }
    case 'sap': {
      nextEnemies = nextEnemies.map(e => {
        if (e.id !== target.id) return e;
        const disrupted = checkIntentDisruption({ ...e, sapped: true }, 'sap');
        return disrupted.enemy;
      });
      notes.push(`Sap: ${target.name} has Disadvantage on its next attack.`);
      break;
    }
    case 'vex': {
      combatPatch.vexedTargetId = target.id;
      notes.push(`Vex: Advantage on your next attack vs ${target.name}.`);
      break;
    }
    case 'slow': {
      nextEnemies = nextEnemies.map(e => (e.id === target.id ? { ...e, slowed: true } : e));
      notes.push(`Slow: ${target.name} cannot advance zones next round.`);
      break;
    }
    case 'topple': {
      const dc = 8 + (Number(profBonus) || 2) + mod;
      const conMod = Number(target.conMod ?? Math.floor((target.cr || 1) / 2));
      const save = rollD20({ modifier: conMod, random });
      if (save.total < dc) {
        nextEnemies = nextEnemies.map(e => {
          if (e.id !== target.id) return e;
          const disrupted = checkIntentDisruption({ ...e, prone: true }, 'topple');
          return disrupted.enemy;
        });
        notes.push(`Topple: ${target.name} fails CON save (${save.total} vs DC ${dc}) and falls Prone!`);
      } else {
        notes.push(`Topple: ${target.name} resists CON save (${save.total} vs DC ${dc}).`);
      }
      break;
    }
    case 'cleave': {
      const targetZone = target.zone || 'engaged';
      const adjacent = nextEnemies.find(e => e.id !== target.id && !e.defeated && e.hp > 0 && (e.zone || 'engaged') === targetZone);
      if (adjacent && !combat.cleaveUsedThisTurn) {
        const die = weapon?.damageDie || '1d10';
        const splash = Math.max(1, rollExpression(die, random).total);
        extraDamage += splash;
        combatPatch.cleaveUsedThisTurn = true;
        nextEnemies = nextEnemies.map(e => (e.id === adjacent.id
          ? { ...e, hp: Math.max(0, e.hp - splash), defeated: e.hp - splash <= 0 }
          : e));
        notes.push(`Cleave splashes ${splash} damage onto ${adjacent.name}!`);
      }
      break;
    }
    case 'nick': {
      const offDie = offhandWeapon?.damageDie || '1d4';
      const nickDmg = Math.max(1, rollExpression(offDie, random).total);
      extraDamage += nickDmg;
      nextEnemies = nextEnemies.map(e => (e.id === target.id
        ? { ...e, hp: Math.max(0, e.hp - nickDmg), defeated: e.hp - nickDmg <= 0 }
        : e));
      notes.push(`Nick off-hand strike deals +${nickDmg} bonus damage.`);
      break;
    }
    case 'graze':
      notes.push('Graze: clean strike.');
      break;
    default:
      break;
  }

  return { mastery, enemies: nextEnemies, combatPatch, note: notes.join(' '), extraDamage };
}
