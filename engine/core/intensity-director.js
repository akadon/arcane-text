/**
 * Adaptive Intensity & Drama Director (Volume 2, Frontier 1.5).
 * Unifies three deterministic control models with zero LLM token overhead:
 *   1. Left 4 Dead 4-state Intensity FSM (build_up -> sustain_peak -> peak_fade -> relax)
 *   2. RimWorld Storyteller Threat-Point Budget (Cassandra / Phoebe / Randy, decor <= 25%)
 *   3. Facade Beat Sequencer (target tension proximity + precondition fit + interrupt handling)
 */

export const DIRECTOR_PHASES = Object.freeze([
  'build_up',
  'sustain_peak',
  'peak_fade',
  'relax',
]);

export const STORYTELLER_PROFILES = Object.freeze({
  cassandra: { name: 'Cassandra', varianceMin: 0.92, varianceMax: 1.08, relaxMinTurns: 3, peakMaxTurns: 2 },
  phoebe: { name: 'Phoebe', varianceMin: 0.85, varianceMax: 1.0, relaxMinTurns: 5, peakMaxTurns: 1 },
  randy: { name: 'Randy', varianceMin: 0.5, varianceMax: 1.5, relaxMinTurns: 2, peakMaxTurns: 2 },
});

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function createIntensityDirectorState(overrides = {}) {
  return {
    phase: 'build_up',
    intensity: 0.2,
    phaseTurns: 0,
    sustainLimit: 2,
    relaxTurnsRemaining: 0,
    adaptationFactor: 1.0,
    storyteller: 'cassandra',
    playedBeats: [],
    activeBeatId: null,
    ...overrides,
  };
}

/**
 * Compute max party emotional intensity (0..1) from combat, injury, strain, and close calls.
 */
export function computePartyIntensity(snapshot = {}) {
  const hpRatio = snapshot.maxHp > 0 ? clamp(snapshot.hp / snapshot.maxHp, 0, 1) : 1;
  const strainRatio = snapshot.maxStrain > 0 ? clamp((snapshot.strain || 0) / snapshot.maxStrain, 0, 1) : 0;
  const damageSignal = clamp(snapshot.recentDamageRatio || 0, 0, 1);
  const activeThreats = Math.max(0, Number(snapshot.activeThreats || 0));
  const closeCall = snapshot.closeCall ? 0.28 : 0;
  const combatBase = activeThreats > 0 ? Math.min(0.45, 0.22 + activeThreats * 0.08) : 0;
  const raw = (1 - hpRatio) * 0.48 + strainRatio * 0.24 + damageSignal * 0.35 + combatBase + closeCall;
  return Number(clamp(raw, 0, 1).toFixed(3));
}

/**
 * Advance the 4-state L4D Intensity FSM by one turn.
 * Structurally protects calm roleplay (Invariant #4) during relax and peak_fade.
 */
export function advanceIntensityFsm(directorState, telemetry = {}) {
  const prev = createIntensityDirectorState(directorState);
  const profile = STORYTELLER_PROFILES[prev.storyteller] || STORYTELLER_PROFILES.cassandra;
  const calmTurn = Boolean(telemetry.isCalmAction);
  const activeThreats = Math.max(0, Number(telemetry.activeThreats || 0));
  const severeInjury = Boolean(telemetry.severeInjury);
  const measured = telemetry.intensity != null ? clamp(telemetry.intensity, 0, 1) : computePartyIntensity(telemetry);

  let intensity = Number(clamp(prev.intensity * 0.45 + measured * 0.55 - (calmTurn ? 0.08 : 0), 0, 1).toFixed(3));
  let phase = prev.phase;
  let phaseTurns = prev.phaseTurns + 1;
  let relaxTurnsRemaining = prev.relaxTurnsRemaining;
  let adaptationFactor = prev.adaptationFactor;

  if (severeInjury) {
    adaptationFactor = Number(clamp(adaptationFactor - 0.18, 0.65, 1.5).toFixed(3));
  } else if (activeThreats === 0 && intensity < 0.35) {
    adaptationFactor = Number(clamp(adaptationFactor + 0.04, 0.65, 1.5).toFixed(3));
  }

  if (phase === 'build_up') {
    if (intensity >= 0.72 || activeThreats >= 2) {
      phase = 'sustain_peak';
      phaseTurns = 0;
    }
  } else if (phase === 'sustain_peak') {
    if (phaseTurns >= profile.peakMaxTurns || (activeThreats === 0 && intensity < 0.5)) {
      phase = 'peak_fade';
      phaseTurns = 0;
    }
  } else if (phase === 'peak_fade') {
    if (activeThreats === 0 && intensity <= 0.4) {
      phase = 'relax';
      phaseTurns = 0;
      relaxTurnsRemaining = profile.relaxMinTurns;
    }
  } else if (phase === 'relax') {
    relaxTurnsRemaining = Math.max(0, relaxTurnsRemaining - 1);
    if (relaxTurnsRemaining === 0 && !calmTurn) {
      phase = 'build_up';
      phaseTurns = 0;
    }
  }

  const allowRandomEncounter = phase === 'build_up' && !calmTurn && activeThreats === 0;
  return {
    ...prev,
    phase,
    intensity,
    phaseTurns,
    relaxTurnsRemaining,
    adaptationFactor,
    allowRandomEncounter,
  };
}

/**
 * RimWorld-style threat-point budget with Combat Readiness weighting.
 * Non-combat safehouse decor is strictly discounted at <= 25% (default 0.2).
 */
export function computeThreatPointBudget(params = {}) {
  const combatGearValue = Math.max(0, Number(params.combatGearValue || 0));
  const safehouseDecorValue = Math.max(0, Number(params.safehouseDecorValue || 0));
  const decorWeight = clamp(Number(params.decorWeight ?? 0.2), 0, 0.25);
  const partyCount = Math.max(1, Number(params.partyCount || 1));
  const partyLevel = Math.max(1, Number(params.partyLevel || 1));
  const difficulty = clamp(Number(params.difficultyMultiplier ?? 1.0), 0.5, 2.0);
  const turnCount = Math.max(0, Number(params.turnCount || 0));
  const startFactor = turnCount < 8 ? 0.7 : 1.0;
  const adaptFactor = clamp(Number(params.adaptationFactor ?? 1.0), 0.65, 1.5);
  const profile = STORYTELLER_PROFILES[params.storyteller] || STORYTELLER_PROFILES.cassandra;
  const roll01 = clamp(Number(params.varianceRoll ?? 0.5), 0, 1);
  const variance = profile.varianceMin + (profile.varianceMax - profile.varianceMin) * roll01;

  const combatWealthPts = combatGearValue * 0.1 + safehouseDecorValue * decorWeight * 0.1;
  const partyPts = partyCount * (40 + partyLevel * 18);
  const total = Math.round((combatWealthPts + partyPts) * difficulty * startFactor * adaptFactor * variance);

  return {
    total,
    combatWealthPts: Number(combatWealthPts.toFixed(2)),
    partyPts,
    decorWeight,
    startFactor,
    adaptFactor,
    variance: Number(variance.toFixed(3)),
  };
}

/**
 * Facade Beat Sequencer: picks the best unplayed beat matching preconditions
 * and closest to target dramatic tension, or aborts active beat on player interrupt.
 */
export function selectDramaticBeat(beats = [], context = {}) {
  const played = new Set(context.playedBeats || []);
  const targetTension = clamp(Number(context.targetTension ?? 0.5), 0, 1);
  const flags = context.flags || {};

  if (context.playerInterrupt && context.activeBeatId) {
    return { selected: null, abortedBeatId: context.activeBeatId, reason: 'player_interrupt' };
  }

  let best = null;
  let bestScore = -Infinity;

  for (const beat of beats) {
    if (!beat || !beat.id || played.has(beat.id)) continue;
    const reqs = Array.isArray(beat.requires) ? beat.requires : [];
    const satisfied = reqs.every((key) => Boolean(flags[key]));
    if (!satisfied) continue;

    const tensionDelta = Math.abs(clamp(Number(beat.tension ?? 0.5), 0, 1) - targetTension);
    const specificity = reqs.length * 0.15;
    const priority = Number(beat.priority || 0) * 0.1;
    const score = (1 - tensionDelta) + specificity + priority;
    if (score > bestScore) {
      bestScore = score;
      best = beat;
    }
  }

  return {
    selected: best,
    score: best ? Number(bestScore.toFixed(3)) : 0,
    abortedBeatId: null,
    reason: best ? 'matched' : 'none_eligible',
  };
}
