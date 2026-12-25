import { BESTIARY } from './bestiary.js';

// ═══════════════════════════════════════════════════════════════
// LEGENDARY / LAIR ACTIONS
// ═══════════════════════════════════════════════════════════════
export function hasLegendaryActions(monsterName) {
  const monster = BESTIARY[monsterName?.toLowerCase().replace(/[^a-z0-9]+/g, '_')];
  return monster?.legendary?.length > 0 || false;
}

export function getLegendaryActions(monsterName) {
  const monster = BESTIARY[monsterName?.toLowerCase().replace(/[^a-z0-9]+/g, '_')];
  return monster?.legendary || [];
}

export function getLairActions(monsterName) {
  const monster = BESTIARY[monsterName?.toLowerCase().replace(/[^a-z0-9]+/g, '_')];
  return monster?.lair || [];
}

// ═══════════════════════════════════════════════════════════════
// INITIATIVE / COMBAT ROUND SYSTEM
// ═══════════════════════════════════════════════════════════════
export function rollInitiative(participants, dexMods = {}, random = Math.random) {
  return participants.map((name) => ({
    name,
    roll: Math.floor(random() * 20) + 1 + (dexMods[name] || 0),
    dexMod: dexMods[name] || 0,
  })).sort((a, b) => b.roll - a.roll);
}

export function getCombatRoundSummary(initiativeOrder, currentIndex, round) {
  return {
    round,
    currentTurn: initiativeOrder[currentIndex]?.name,
    order: initiativeOrder.map((p, i) => ({ ...p, isCurrent: i === currentIndex, hasGone: i < currentIndex })),
  };
}
