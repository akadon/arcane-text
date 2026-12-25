// Deterministic Seeded Campaign Replay & Stability Diff Harness
// Run: npm run replay
// Replays a fixed-seed Dock Clerk adventure twice and verifies byte-identical stable gameplay hashes
// across turns, excluding timestamps and transient UI keys.

import assert from 'node:assert/strict';
import { createServer } from 'vite';

const storage = new Map();
globalThis.localStorage = {
  getItem: (k) => (storage.has(k) ? storage.get(k) : null),
  setItem: (k, v) => { storage.set(k, String(v)); },
  removeItem: (k) => { storage.delete(k); },
};

const server = await createServer({ root: process.cwd(), server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });

try {
  const { initialState } = await server.ssrLoadModule('/app/state/reducer.js');
  const { buildOpenWorld } = await server.ssrLoadModule('/engine/core/world-genesis.js');
  const { prepareTurnDraft, commitTurnDraft } = await server.ssrLoadModule('/engine/core/turn-engine.js');
  const { buildDockClerkOpeningReply, resolveDockClerkGuidedTurn } = await server.ssrLoadModule('/engine/core/dock-clerk-adventure.js');
  const { stableStateHash } = await server.ssrLoadModule('/engine/rules/prng.js');

  const SCRIPT = [
    { command: 'examine the crimson arcane ward etched into the sealed cylinder', fixedNatural: 15 },
    { command: 'present the Berth 4 cylinder evidence to Guard Halden to inspect the manifest', fixedNatural: 14 },
    { command: 'open the sealed brass cylinder carefully', fixedNatural: 16 },
    { command: 'embrace the warm amber hex and let your senses sharpen', fixedNatural: 12 },
    { command: 'disarm and spare Rusk at Berth 4', fixedNatural: 17 },
    { command: 'turn in the Berth 4 ledger at the Vanguard Guild Board for the bounty', fixedNatural: 15 },
    { command: 'travel to Vespera Port', fixedNatural: 13 },
  ];

  const stableProjection = (s) => ({
    turn: s.turn,
    day: s.day,
    location: s.currentLocation,
    gold: s.resources?.gold,
    rations: s.resources?.rations,
    hp: s.character?.hp,
    form: s.character?.form,
    corruption: s.corruption,
    flags: s.flags,
    claimedRewards: Object.keys(s.claimedRewards || {}).sort(),
    questsActive: (s.quests?.active || []).map(q => q.title),
    questsDone: (s.quests?.completed || []).map(q => q.title),
    npcs: Object.keys(s.npcMemory || {}).sort(),
    rngSeed: s.rngSeed,
  });

  const runCampaign = (seed) => {
    const world = buildOpenWorld(seed);
    let s = JSON.parse(JSON.stringify(initialState));
    s.rngSeed = seed;
    s.guidedMode = true;
    s.story = world.story;
    s.worldGraph = world.worldGraph;
    s.worldClocks = world.worldClocks;
    s.factions = world.factions;
    s.currentLocation = 'Aurelia Crossing';
    s.locationEnvironment = 'town';
    s.proficiencyBonus = 2;
    s.skillProficiencies = ['arcana', 'persuasion', 'athletics'];
    s.character = { ...s.character, name: 'Mira', race: 'Human', class: 'Mage', hp: 18, maxHp: 18, stats: { str: 10, dex: 14, con: 12, int: 18, wis: 12, cha: 14 } };
    s.resources = { gold: 30, rations: 4, torches: 2, ammo: 0, components: 0 };

    const openDraft = { committedState: s, draftState: s, command: '', preEvents: [], check: null, skipStateUpdates: false };
    s = commitTurnDraft({ draft: openDraft, rawReply: buildDockClerkOpeningReply(s.character), options: { isOpening: true } }).committedState;

    const trace = [];
    for (const step of SCRIPT) {
      const prep = prepareTurnDraft({
        committedState: s,
        command: step.command,
        options: { fixedNatural: step.fixedNatural, skipDirector: true },
      });
      assert.equal(prep.ok, true, `step failed: ${step.command}`);
      const reply = resolveDockClerkGuidedTurn(prep.draft);
      s = commitTurnDraft({ draft: prep.draft, rawReply: reply }).committedState;
      const proj = stableProjection(s);
      trace.push({ step: step.command.slice(0, 42), turn: proj.turn, loc: proj.location, gold: proj.gold, form: proj.form || 'baseline', hash: stableStateHash(proj) });
    }
    return { finalHash: stableStateHash(stableProjection(s)), finalState: stableProjection(s), trace };
  };

  const runA = runCampaign(4242);
  const runB = runCampaign(4242);
  assert.equal(runA.finalHash, runB.finalHash, 'Replay drift detected between identical seeded runs!');
  assert.deepEqual(runA.trace, runB.trace, 'Per-turn replay hashes diverged!');
  assert.equal(runA.finalState.turn, 7);
  assert.equal(runA.finalState.location, 'Vespera Port');
  assert.equal(runA.finalState.gold, 63);
  assert.equal(runA.finalState.form, 'fox-eared adventurer');
  assert.ok(runA.finalState.questsDone.includes('The Missing Dock Clerk'));
  assert.ok(runA.finalState.claimedRewards.includes('dock_clerk_vanguard_bounty'));
  console.log(`PASS deterministic 7-turn campaign replay (seed=4242, finalHash=${runA.finalHash})`);
  console.table(runA.trace);
} finally {
  await server.close();
}
