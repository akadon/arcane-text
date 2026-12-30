/**
 * Pathfinder 2e 3-Action Economy, MAP, ±10 Degrees of Success,
 * Expected-Value Analyzer, and Remaster Recall Knowledge (Volume 2, Frontier 3.1).
 */

export const DEGREES = Object.freeze({
  CRITICAL_FAILURE: 0,
  FAILURE: 1,
  SUCCESS: 2,
  CRITICAL_SUCCESS: 3,
});

export function createThreeActionTurn(overrides = {}) {
  return {
    actionsRemaining: 3,
    reactionAvailable: true,
    attacksMade: 0,
    ...overrides,
  };
}

/**
 * Multiple Attack Penalty: standard (0 / -5 / -10) or Agile (0 / -4 / -8).
 */
export function getMultipleAttackPenalty(attacksMade = 0, { agile = false } = {}) {
  const step = agile ? 4 : 5;
  const clamped = Math.min(2, Math.max(0, Math.floor(attacksMade)));
  return -clamped * step;
}

/**
 * ±10 Degrees of Success with natural 20/1 step shift.
 */
export function evaluateDegreeOfSuccess(d20Roll, modifier, dc) {
  const total = d20Roll + modifier;
  let degree = DEGREES.FAILURE;
  if (total >= dc + 10) degree = DEGREES.CRITICAL_SUCCESS;
  else if (total >= dc) degree = DEGREES.SUCCESS;
  else if (total <= dc - 10) degree = DEGREES.CRITICAL_FAILURE;

  if (d20Roll === 20) degree = Math.min(DEGREES.CRITICAL_SUCCESS, degree + 1);
  if (d20Roll === 1) degree = Math.max(DEGREES.CRITICAL_FAILURE, degree - 1);

  const label = ['critical_failure', 'failure', 'success', 'critical_success'][degree];
  return { d20Roll, total, dc, degree, label };
}

/**
 * Spend actions from the 3-action pool and return updated turn state.
 */
export function spendTurnActions(turnState, cost = 1, { isAttack = false, agile = false } = {}) {
  if (turnState.actionsRemaining < cost) {
    return { ok: false, reason: 'insufficient_actions', state: turnState, map: 0 };
  }
  const map = isAttack ? getMultipleAttackPenalty(turnState.attacksMade, { agile }) : 0;
  return {
    ok: true,
    map,
    state: {
      ...turnState,
      actionsRemaining: turnState.actionsRemaining - cost,
      attacksMade: turnState.attacksMade + (isAttack ? 1 : 0),
    },
  };
}

/**
 * Exact d20 Expected Damage Value (EV) for an attack sequence.
 * Demonstrates PF2e tactical math: Demoralize (-1) + Off-Guard (-2) + 2 Strikes
 * beats 3 naked Strikes by +17.2% (23.80 vs 20.30 at +14 vs AC 22, 14 avg dmg).
 */
export function computeExpectedAttackEv({
  attackBonus = 14,
  targetAc = 22,
  avgDamage = 14,
  strikes = 3,
  agile = false,
  acPenalty = 0,
} = {}) {
  const effectiveAc = targetAc - acPenalty;
  let totalEv = 0;

  for (let s = 0; s < strikes; s += 1) {
    const map = getMultipleAttackPenalty(s, { agile });
    let strikeEv = 0;
    for (let die = 1; die <= 20; die += 1) {
      const res = evaluateDegreeOfSuccess(die, attackBonus + map, effectiveAc);
      if (res.degree === DEGREES.CRITICAL_SUCCESS) strikeEv += (avgDamage * 2) / 20;
      else if (res.degree === DEGREES.SUCCESS) strikeEv += avgDamage / 20;
    }
    totalEv += strikeEv;
  }

  return Number(totalEv.toFixed(2));
}

/**
 * PF2e Remaster Recall Knowledge (1-action reconnaissance maneuver).
 */
export function resolveRecallKnowledge({ d20Roll, modifier, dc, truth = '', falseHint = '' } = {}) {
  const res = evaluateDegreeOfSuccess(d20Roll, modifier, dc);
  if (res.degree === DEGREES.CRITICAL_SUCCESS) {
    return { ...res, questionsAnswered: 2, lockedOut: false, answer: truth, reliable: true };
  }
  if (res.degree === DEGREES.SUCCESS) {
    return { ...res, questionsAnswered: 1, lockedOut: false, answer: truth, reliable: true };
  }
  if (res.degree === DEGREES.FAILURE) {
    return { ...res, questionsAnswered: 0, lockedOut: true, answer: null, reliable: true };
  }
  return {
    ...res,
    questionsAnswered: 1,
    lockedOut: true,
    answer: falseHint || 'Plausible but erroneous tactical rumor.',
    reliable: false,
  };
}
