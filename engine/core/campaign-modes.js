/**
 * Campaign Modes, Session Zero, One-Shot 5-Room Generator, Daily Seed Challenge,
 * Generational Legacy, Time-Loop Mode, Inverted Dungeon, Epilogue/Stats,
 * Play-by-Post Signed Turn Packets, and Helios-9 Offline Guided Adventure.
 */

import { generateDungeonGrid } from './affordance-graph.js';
import { simulateWorldLegends } from '../world/legends-nemesis.js';
import { rankUtilityActions } from '../world/tactical-ai.js';
import { stableStateHash, createSeededRng } from '../rules/prng.js';
import { createIntensityDirectorState } from './intensity-director.js';
import { createReactorState } from '../rules/helios-heat.js';

export function applySessionZero(state = {}, answers = {}) {
  const crunch = ['story', 'tactical', 'crunch'].includes(answers.crunch) ? answers.crunch : 'tactical';
  const storyteller = ['cassandra', 'phoebe', 'randy'].includes(answers.storyteller) ? answers.storyteller : 'cassandra';
  const mode = answers.mode || 'standard';
  const attitude = answers.attitude || 'distanced';
  const tone = answers.tone || 'epic';
  return {
    combatStyle: crunch,
    narrativeMood: tone,
    attitude,
    campaignMode: mode,
    intensityDirector: createIntensityDirectorState({ storyteller }),
    sessionZero: {
      completed: true,
      tone,
      crunch,
      storyteller,
      linesVeils: Array.isArray(answers.linesVeils) ? answers.linesVeils : [],
      forbiddenTropes: Array.isArray(answers.forbiddenTropes) ? answers.forbiddenTropes : [],
      mode,
    },
    ...(mode === 'timeloop' ? { timeLoop: { active: true, loopCount: 1, dayAnchor: state.day || 1, retainedKnowledge: [] } } : {}),
    ...(answers.realm === 'scifi' ? { locationEnvironment: 'scifi', reactor: createReactorState() } : {}),
  };
}

export function generateOneShotCampaign(seed = 2026) {
  const dungeon = generateDungeonGrid(19, 13, seed, 5);
  const rooms = [
    { step: 1, role: 'entrance', title: 'The Flooded Sluice Gate', beat: 'Gain entry and read the warning sigils.' },
    { step: 2, role: 'puzzle', title: 'Counterweight Lock', beat: 'Solve the three-lever sluice mechanism.' },
    { step: 3, role: 'setback', title: 'Collapsed Catwalk', beat: 'A rival crew springs a trap as water rises.' },
    { step: 4, role: 'climax', title: 'The Brass Vault', beat: 'Confront the Vault Warden before the seal locks.' },
    { step: 5, role: 'twist', title: 'The Double Manifest', beat: 'Discover who actually hired you and escape.' },
  ];
  return {
    seed,
    mode: 'oneshot',
    maxTurns: 12,
    dungeon,
    rooms,
    clock: { id: 'clock_oneshot', name: 'Rising Tide Countdown', progress: 0, max: 6, location: 'Sluice Vault' },
  };
}

export function buildDailySeedConfig(dateStr = new Date().toISOString().slice(0, 10)) {
  let hash = 2166136261;
  for (let i = 0; i < dateStr.length; i += 1) {
    hash ^= dateStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const seed = (hash >>> 0) % 999999;
  return {
    date: dateStr,
    seed,
    code: encodeCampaignSeed({ seed, mode: 'daily_seed', crunch: 'tactical' }),
    constraint: 'Ironman Fate-Locked · 10-Turn High-Score Run',
  };
}

export function encodeCampaignSeed(cfg = {}) {
  const payload = `${Number(cfg.seed || 1337).toString(36)}-${cfg.mode || 'std'}-${cfg.crunch || 'tac'}`;
  return `AT3-${payload.toUpperCase()}`;
}

export function decodeCampaignSeed(code = '') {
  const clean = String(code || '').trim().toUpperCase().replace(/^AT3-/, '');
  const [seedHex, mode = 'standard', crunch = 'tactical'] = clean.split('-');
  const seed = parseInt(seedHex, 36);
  return {
    valid: Number.isFinite(seed) && seed > 0,
    seed: Number.isFinite(seed) && seed > 0 ? seed : 1337,
    mode: mode.toLowerCase(),
    crunch: crunch.toLowerCase(),
  };
}

/**
 * Generational Legacy: advance world legends 20 years after death/retirement,
 * archive the previous hero into history, and create an heir.
 */
export function advanceGenerationLegacy(state = {}, heirName = 'Aurelian Heir') {
  const nextGen = (state.generation || 1) + 1;
  const oldHero = state.character?.name || 'The Wanderer';
  const legends = simulateWorldLegends({
    seed: (state.rngSeed || 1337) + nextGen * 101,
    ticks: 24,
  });
  const archivedLegend = {
    generation: state.generation || 1,
    heroName: oldHero,
    level: state.level || 1,
    turnsSurvived: state.turn || 0,
    finalLocation: state.currentLocation || 'Aurelia Crossing',
    monument: `Weathered statue of ${oldHero} stands in ${state.currentLocation || 'Aurelia Crossing'}.`,
  };
  return {
    generation: nextGen,
    archivedLegend,
    worldLegends: legends,
    nextCharacter: {
      name: String(heirName || `${oldHero} II`).slice(0, 36),
      hp: state.character?.maxHp || 30,
      maxHp: state.character?.maxHp || 30,
      status: [],
    },
  };
}

/**
 * Time-Loop Mode: reset day/vitals/location to loop anchor while preserving
 * retained knowledge, Mystery Board clues, and bi-temporal memory.
 */
export function triggerTimeLoopReset(state = {}) {
  const loop = state.timeLoop || { active: true, loopCount: 0, dayAnchor: 1, retainedKnowledge: [] };
  const newMemories = [
    ...(state.pinnedClues || []).map(c => c.text),
    ...(state.mysteryBoard?.clues || []).map(c => c.text || c),
  ].filter(Boolean);
  const retainedKnowledge = [...new Set([...(loop.retainedKnowledge || []), ...newMemories])].slice(-30);
  return {
    timeLoop: {
      active: true,
      loopCount: (loop.loopCount || 0) + 1,
      dayAnchor: loop.dayAnchor || 1,
      retainedKnowledge,
    },
    day: loop.dayAnchor || 1,
    timeOfDay: 'morning',
    hpRestored: state.character?.maxHp || 30,
    notice: `⏳ Time Loop #${(loop.loopCount || 0) + 1}: Dawn resets, yet you remember ${retainedKnowledge.length} clue(s).`,
  };
}

/**
 * Inverted Dungeon Mode: player places traps while AI simAdventurers invade.
 */
export function stepInvertedDungeonWave(state = {}, trapType = 'oil_snare') {
  const rng = createSeededRng((state.rngSeed || 1337) + (state.turn || 0) * 29);
  const invaders = (state.simAdventurers?.length ? state.simAdventurers : [{ name: 'Ironclad Delver', hp: 24 }]).slice(0, 3);
  const trapBonus = trapType === 'rune_ward' ? 0.85 : trapType === 'oil_snare' ? 0.72 : 0.6;
  const aiPick = rankUtilityActions([
    { id: 'rush_vault', label: 'Rush the Vault', considerations: [0.8, 1 - trapBonus * 0.4] },
    { id: 'disarm_trap', label: 'Disarm Trap', considerations: [trapBonus, 0.7] },
    { id: 'retreat', label: 'Retreat & Regroup', considerations: [0.3, trapBonus * 0.8] },
  ])[0];
  const repelled = aiPick.id === 'retreat' || rng() < trapBonus;
  return {
    invaderCount: invaders.length,
    invaderAction: aiPick.label,
    repelled,
    lootCaptured: repelled ? 18 : 0,
    summary: repelled
      ? `Your ${trapType} repelled ${invaders[0].name}'s ${aiPick.label} (+18 gp salvage)!`
      : `${invaders[0].name} pushed past your ${trapType} via ${aiPick.label}!`,
  };
}

export function computeCampaignStats(state = {}) {
  const history = state.history || [];
  const words = history.reduce((sum, e) => sum + String(e?.text || '').split(/\s+/).filter(Boolean).length, 0);
  const npcsMet = Object.keys(state.npcMemory || {}).length;
  const vowsCompleted = (state.vows || []).filter(v => v.completed).length;
  const badges = [];
  if ((state.turn || 0) >= 5 && !(state.diceHistory || []).some(d => d.skill === 'attack')) badges.push('Pacifist');
  if (npcsMet >= 3) badges.push('Silver Tongue');
  if (vowsCompleted >= 1) badges.push('Oathkeeper');
  return {
    turns: state.turn || 0,
    days: state.day || 1,
    words,
    diceRolled: (state.diceHistory || []).length,
    npcsMet,
    gold: state.resources?.gold || 0,
    generation: state.generation || 1,
    badges,
    proofHash: stableStateHash(state),
  };
}

export function buildCampaignEpilogue(state = {}) {
  const stats = computeCampaignStats(state);
  const cards = [
    { title: state.character?.name || 'The Hero', body: `After ${stats.days} day(s) and ${stats.turns} turns across the frontier, their name endures in ${state.currentLocation || 'Aurelia Crossing'}.` },
  ];
  for (const [name, mem] of Object.entries(state.npcMemory || {}).slice(0, 4)) {
    const tone = (mem.relationship || 0) >= 3 ? 'remembers you with quiet loyalty' : (mem.relationship || 0) <= -2 ? 'still curses your name' : 'speaks of you as a passing storm';
    cards.push({ title: name, body: `${name} at ${mem.location || 'the frontier'} ${tone}.` });
  }
  for (const fac of (state.factions || []).slice(0, 3)) {
    cards.push({ title: fac.name || 'Faction', body: `Consolidated influence across the trade routes as the season turned.` });
  }
  return { generatedAt: new Date().toISOString(), stats, cards };
}

export function exportTurnPacket(state = {}) {
  const hash = stableStateHash(state);
  return {
    protocol: 'arcane-pbp-v1',
    turn: state.turn || 0,
    day: state.day || 1,
    location: state.currentLocation || 'Aurelia Crossing',
    hero: state.character?.name || 'Wanderer',
    hash,
    lastNarration: [...(state.history || [])].reverse().find(e => e?.type === 'narration')?.text?.slice(0, 400) || '',
  };
}

export function importTurnPacket(packet = {}) {
  if (!packet || packet.protocol !== 'arcane-pbp-v1' || !packet.hash) {
    return { ok: false, reason: 'Invalid or unsigned play-by-post packet.' };
  }
  return { ok: true, packet };
}

// --- Second Offline Guided Adventure: Helios-9 Derelict Station Mystery ---
export function buildHeliosGuidedOpening(character = {}) {
  const name = character?.name || 'Operative';
  return `Cold amber emergency strips blink along Docking Ring C of Helios-9. ${name}, your wrist-slate chimes with a quarantined distress ping from Derelict Relay 7 — its reactor is climbing toward Danger Zone while an unsigned salvage manifest blinks on the airlock console.`;
}

export function resolveHeliosGuidedTurn(state = {}, command = '') {
  const lower = String(command || '').toLowerCase();
  const loc = state.currentLocation || 'Relay 7';
  if (/stabilize|vent|cool|reactor/.test(lower)) {
    return `You cycle the magnetic vent relays. Superheated plasma hisses into the void as the ${loc} core drops out of Danger Zone, revealing an encrypted Directorate black-box tucked behind the bulkhead.`;
  }
  if (/manifest|console|hack|decrypt|read/.test(lower)) {
    return 'The airlock console decrypts a tampered transit log: someone rerouted three crates of Rift-alloy off-books twenty minutes before the distress beacon fired.';
  }
  return 'Boot magnets click across the frost-rimmed deck of Relay 7. Distant coolant pipes groan while the airlock console and humming reactor conduit wait for your next move.';
}
