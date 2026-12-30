/**
 * Mythras Post-Roll Differential Special Effects & Sekiro Posture / Guard-Break
 * (Volume 2, Frontier 3.1).
 */

export const MYTHRAS_SPECIAL_EFFECTS = Object.freeze({
  offensive: ['impale', 'bleed', 'bypass_armor', 'trip', 'disarm', 'choose_location', 'bash', 'sunder'],
  defensive: ['disarm', 'trip', 'withdraw', 'bash', 'blind_opponent', 'overextend'],
});

/**
 * Compare opposed combat degrees (0..3) and award post-roll Special Effects
 * equal to the differential without punishing pre-roll called-shot penalties.
 */
export function resolveMythrasDifferential(attackerDegree, defenderDegree, { preferredEffect = null } = {}) {
  const diff = attackerDegree - defenderDegree;
  if (diff === 0) {
    return { winner: 'tie', effectCount: 0, availableEffects: [], chosenEffect: null };
  }
  const winner = diff > 0 ? 'attacker' : 'defender';
  const effectCount = Math.abs(diff);
  const pool = winner === 'attacker' ? MYTHRAS_SPECIAL_EFFECTS.offensive : MYTHRAS_SPECIAL_EFFECTS.defensive;
  const chosenEffect = preferredEffect && pool.includes(preferredEffect) ? preferredEffect : pool[0];

  return {
    winner,
    effectCount,
    availableEffects: [...pool],
    chosenEffect,
  };
}

/**
 * Sekiro Posture / Guard-Break state for boss duels.
 * Partial posture fill imposes zero action-count death spiral; reaching max
 * opens a single-turn Staggered Deathblow window, while lower HP slows recovery.
 */
export function createPostureState(maxPosture = 100, maxHp = 100) {
  return {
    posture: 0,
    maxPosture,
    hp: maxHp,
    maxHp,
    staggered: false,
    deathblowAvailable: false,
  };
}

export function applyPostureDamage(state, amount, { deflected = false } = {}) {
  const mult = deflected ? 1.5 : 1.0;
  const nextPosture = Math.min(state.maxPosture, Math.max(0, state.posture + Math.round(amount * mult)));
  const broken = nextPosture >= state.maxPosture;
  return {
    ...state,
    posture: nextPosture,
    staggered: broken,
    deathblowAvailable: broken,
  };
}

export function recoverPosture(state, baseRecovery = 20) {
  if (state.staggered) {
    return { ...state, posture: Math.round(state.maxPosture * 0.4), staggered: false, deathblowAvailable: false };
  }
  const hpRatio = state.maxHp > 0 ? Math.max(0.25, state.hp / state.maxHp) : 1;
  const recovered = Math.round(baseRecovery * hpRatio);
  return {
    ...state,
    posture: Math.max(0, state.posture - recovered),
  };
}
