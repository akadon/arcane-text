/**
 * Specialized Deterministic Encounters: Chase Scenes, Heists (with Flashbacks),
 * Siege / Mass Battles, Deterministic Logic Puzzles, Language Garbling,
 * and Lingering Injuries & Multi-Day Recovery.
 */

import { resolveFlashback } from './flashbacks.js';

export function createChaseEncounter({ target = 'Harbor Pursuers', mode = 'flee', startGap = 2, goalGap = 5 } = {}) {
  return {
    active: true,
    target,
    mode,
    gap: startGap,
    goalGap,
    round: 1,
    obstacle: 'Overturned fishmonger cart narrowing the alley',
    resolved: null,
  };
}

const CHASE_OBSTACLES = [
  'Slick cobbles beside an open drainage grate',
  'Swing-bridge lifting across the canal',
  'Lantern patrol marching out of a side lane',
  'Stacked timber crates blocking the wharf exit',
];

export function stepChaseTurn(chase, { roll = 12, dc = 13, useShortcut = false } = {}) {
  if (!chase?.active) return chase;
  const effectiveRoll = roll + (useShortcut ? 2 : 0);
  const delta = effectiveRoll >= dc + 5 ? 2 : effectiveRoll >= dc ? 1 : -1;
  const nextGap = Math.max(0, Math.min(chase.goalGap, chase.gap + delta));
  const escaped = nextGap >= chase.goalGap;
  const caught = nextGap <= 0;
  return {
    ...chase,
    gap: nextGap,
    round: chase.round + 1,
    active: !escaped && !caught,
    obstacle: CHASE_OBSTACLES[chase.round % CHASE_OBSTACLES.length],
    resolved: escaped ? 'escaped' : caught ? 'caught' : null,
  };
}

export function createHeistPlan({ target = 'Vespera Vault', maxAlarm = 6 } = {}) {
  return {
    active: true,
    phase: 'planning',
    target,
    alarm: 0,
    maxAlarm,
    prep: { scouted: false, gearLoaded: false, insider: false },
    objectiveSecured: false,
    flashbacksUsed: 0,
  };
}

export function stepHeistExecution(heist, action = 'infiltrate', { state = {}, roll = 12, dc = 14, flashbackText = '' } = {}) {
  if (!heist?.active) return { heist, note: 'No active heist.' };
  const next = structuredClone(heist);
  if (action === 'scout') {
    next.prep.scouted = true;
    return { heist: next, note: `Scouted ${next.target} patrol schedules (-2 DC on infiltration).` };
  }
  if (action === 'flashback') {
    const fb = resolveFlashback(state, flashbackText || 'bribed the night watch', { costType: 'spark', dc: 12 });
    next.flashbacksUsed += 1;
    next.alarm = Math.max(0, next.alarm - 1);
    return { heist: next, flashback: fb, note: `Flashback triggered: ${fb.summary || 'contingency pays off (-1 Alarm)'}.` };
  }
  next.phase = 'execution';
  const adjDc = dc - (next.prep.scouted ? 2 : 0);
  if (roll >= adjDc) {
    next.objectiveSecured = true;
    if (action === 'extract') next.active = false;
    return { heist: next, note: `Clean execution (${roll} vs DC ${adjDc})! Objective ${next.objectiveSecured ? 'secured' : 'within reach'}.` };
  }
  next.alarm = Math.min(next.maxAlarm, next.alarm + 2);
  if (next.alarm >= next.maxAlarm) next.active = false;
  return { heist: next, note: `Complication! Alarm climbs to ${next.alarm}/${next.maxAlarm}.` };
}

export function createSiegeBattle({ enemyForce = 'Syndicate Raiders', allyMorale = 6, enemyMorale = 6 } = {}) {
  return {
    active: true,
    enemyForce,
    round: 1,
    allyMorale,
    enemyMorale,
    zonesHeld: 2,
    outcome: null,
  };
}

export function stepSiegeWave(siege, { heroSwing = 1, enemyPush = 1 } = {}) {
  if (!siege?.active) return siege;
  const allyMorale = Math.max(0, siege.allyMorale - Math.max(0, enemyPush - heroSwing));
  const enemyMorale = Math.max(0, siege.enemyMorale - Math.max(0, heroSwing));
  const won = enemyMorale <= 0;
  const lost = allyMorale <= 0 && !won;
  return {
    ...siege,
    round: siege.round + 1,
    allyMorale,
    enemyMorale,
    zonesHeld: Math.max(0, Math.min(4, siege.zonesHeld + (heroSwing >= enemyPush ? 1 : -1))),
    active: !won && !lost,
    outcome: won ? 'victory' : lost ? 'routed' : null,
  };
}

export function createLogicPuzzle({ id = 'sluice_levers', title = 'Three-Lever Sluice Lock', solution = ['brass', 'iron', 'copper'] } = {}) {
  return {
    id,
    title,
    solution: [...solution],
    entered: [],
    solved: false,
    attempts: 0,
  };
}

export function attemptPuzzleStep(puzzle, symbol) {
  if (!puzzle || puzzle.solved) return { puzzle, status: 'already_solved' };
  const clean = String(symbol || '').trim().toLowerCase();
  const nextEntered = [...(puzzle.entered || []), clean];
  const idx = nextEntered.length - 1;
  if (puzzle.solution[idx] !== clean) {
    return {
      puzzle: { ...puzzle, entered: [], attempts: (puzzle.attempts || 0) + 1 },
      status: 'reset_wrong_sequence',
    };
  }
  const solved = nextEntered.length === puzzle.solution.length;
  return {
    puzzle: { ...puzzle, entered: nextEntered, solved, attempts: (puzzle.attempts || 0) + 1 },
    status: solved ? 'solved' : 'step_accepted',
  };
}

export function garbleUnknownLanguage(text = '', knownLanguages = ['Common'], language = 'Old Draconic') {
  const known = new Set((knownLanguages || []).map(l => String(l).toLowerCase()));
  if (known.has(String(language).toLowerCase())) {
    return { readable: true, language, display: text };
  }
  const garbled = String(text || '').replace(/[A-Za-z]{3,}/g, (w) => `${w[0]}'${'khra'.slice(0, Math.min(4, w.length - 1))}`);
  return { readable: false, language, display: `[${language} — untranslated] ${garbled}` };
}

export function createLingeringInjury({ name = 'Fractured Rib', location = 'torso', daysToHeal = 3, penalty = -1 } = {}) {
  return {
    id: `inj_${Date.now().toString(36)}`,
    name,
    location,
    daysRemaining: Math.max(1, Number(daysToHeal || 3)),
    penalty,
    treated: false,
  };
}

export function tickInjuryRecovery(injuries = [], { healerBoost = false } = {}) {
  const step = healerBoost ? 2 : 1;
  const remaining = [];
  const healed = [];
  for (const inj of injuries || []) {
    const left = Number(inj.daysRemaining || 1) - step;
    if (left <= 0) healed.push(inj);
    else remaining.push({ ...inj, daysRemaining: left });
  }
  return { remaining, healed };
}
