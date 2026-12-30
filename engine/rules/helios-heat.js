/**
 * Helios-9 Reactor Heat, Danger Zone, Overcharge Ladder, Reactor Stress,
 * and Lancer p. 281 1-Stress Grunt Exposed Safeguard (Volume 2, Frontier 3.2).
 */

export const OVERCHARGE_LADDER = Object.freeze([
  { step: 0, label: '1', avg: 1, max: 1 },
  { step: 1, label: '1d3', avg: 2, max: 3 },
  { step: 2, label: '1d6', avg: 4, max: 6 },
  { step: 3, label: '1d6+4', avg: 8, max: 10 },
]);

export function createReactorState(overrides = {}) {
  return {
    heat: 0,
    heatCap: 6,
    stress: 4,
    maxStress: 4,
    overchargeStep: 0,
    isGrunt: false,
    exposed: false,
    meltdownPending: false,
    ...overrides,
  };
}

export function isInDangerZone(reactor) {
  return reactor.heatCap > 0 && reactor.heat >= Math.ceil(reactor.heatCap * 0.5);
}

/**
 * Apply reactor heat. Exceeding Heat Cap triggers Overheating:
 *   - Lancer p. 281 safeguard: 1-stress grunts become Exposed (2x incoming damage)
 *     instead of detonating immediately on overheat.
 *   - Multi-stress frames clear heat, lose 1 Stress, and trigger Meltdown at 0 Stress.
 */
export function applyReactorHeat(reactor, amount = 1) {
  const next = { ...reactor, heat: Math.max(0, reactor.heat + Math.max(0, Number(amount))) };
  let overheated = false;

  if (next.heat > next.heatCap) {
    overheated = true;
    if (next.isGrunt || next.maxStress <= 1) {
      next.heat = next.heatCap;
      next.exposed = true;
      next.meltdownPending = false;
    } else {
      next.heat = Math.max(0, next.heat - next.heatCap);
      next.stress = Math.max(0, next.stress - 1);
      if (next.stress === 0) {
        next.meltdownPending = true;
      }
    }
  }

  return {
    state: next,
    overheated,
    dangerZone: isInDangerZone(next),
    meltdownPending: next.meltdownPending,
    exposed: next.exposed,
  };
}

/**
 * Overcharge for a free Quick Action along the escalating heat ladder (1 -> 1d3 -> 1d6 -> 1d6+4).
 */
export function triggerOvercharge(reactor, rolledHeat = null) {
  const idx = Math.min(OVERCHARGE_LADDER.length - 1, Math.max(0, reactor.overchargeStep || 0));
  const rung = OVERCHARGE_LADDER[idx];
  const heatAdded = rolledHeat != null ? Number(rolledHeat) : rung.avg;
  const result = applyReactorHeat(
    { ...reactor, overchargeStep: Math.min(OVERCHARGE_LADDER.length - 1, idx + 1) },
    heatAdded
  );
  return { ...result, rung, heatAdded };
}

export function stabilizeReactor(reactor) {
  return {
    ...reactor,
    heat: 0,
    exposed: false,
  };
}
