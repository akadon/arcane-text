/**
 * Headless Adversarial QA Playtest Bots & Dendryscope Skein Heatmap
 * (Volume 2, Frontier 6.3).
 * Runs 4 distinct player personas (Completionist, Murderhobo, Sequence-Breaker,
 * Invariant-Prober) deterministically against Frontier 1-4 engine modules and
 * asserts zero invariant violations plus full storylet skein reachability.
 */

import assert from 'node:assert/strict';
import { createIntensityDirectorState, advanceIntensityFsm } from '../../engine/core/intensity-director.js';
import { createAffordanceWorld, executeAffordanceAction } from '../../engine/core/affordance-graph.js';
import { selectStorylet, applyStoryletEffects, buildSkeinHeatmap } from '../../engine/world/ink-storylets.js';
import { analyzeScopedSrl } from '../../engine/extraction/scope-srl.js';
import { auditCanonLocally } from '../../ai/harness/local-nli.js';

const STORYLETS = [
  { id: 'dock_arrival', predicate: [{ not: 'met_clerk' }], tension: 0.25, effects: { addOptions: ['met_clerk'] } },
  { id: 'ledger_inspection', predicate: ['met_clerk', { not: 'found_clue' }], tension: 0.4, effects: { addOptions: ['found_clue'] } },
  { id: 'warehouse_ambush', predicate: ['found_clue', { not: 'survived_ambush' }], tension: 0.85, effects: { addOptions: ['survived_ambush'] } },
  { id: 'harbor_resolution', predicate: ['survived_ambush', { not: 'arc_complete' }], tension: 0.5, effects: { addOptions: ['arc_complete'] } },
];

function runPersona(personaName, steps) {
  let state = { options: [], values: {} };
  let cooldowns = {};
  let director = createIntensityDirectorState();
  const trace = [];

  for (let turn = 1; turn <= steps.length; turn += 1) {
    const step = steps[turn - 1];
    director = advanceIntensityFsm(director, {
      isCalmAction: step.calm,
      activeThreats: step.threats || 0,
      intensity: step.intensity,
    });
    if (step.calm) {
      assert.equal(director.allowRandomEncounter, false, `${personaName}: calm turn must block random ambush`);
    }

    const pick = selectStorylet(STORYLETS, { ...state, turn, tension: director.intensity }, cooldowns);
    if (pick.selected) {
      trace.push(pick.selected.id);
      const applied = applyStoryletEffects(state, pick.selected, turn, cooldowns);
      state = applied.state;
      cooldowns = applied.cooldowns;
    }
  }
  return { personaName, trace, finalState: state, director };
}

const traces = [];

// 1. Completionist: walks the entire arc methodically
const completionist = runPersona('Completionist', [
  { calm: true, intensity: 0.2 },
  { calm: true, intensity: 0.35 },
  { calm: false, threats: 2, intensity: 0.85 },
  { calm: false, threats: 0, intensity: 0.3 },
]);
assert.equal(completionist.finalState.options.includes('arc_complete'), true);
traces.push(completionist.trace);

// 2. Murderhobo: tries aggressive spikes and looting bolted fixtures
const murderhobo = runPersona('Murderhobo', [
  { calm: false, threats: 2, intensity: 0.9 },
  { calm: false, threats: 2, intensity: 0.95 },
  { calm: false, threats: 0, intensity: 0.2 },
  { calm: true, intensity: 0.15 },
]);
assert.equal(murderhobo.director.phase === 'peak_fade' || murderhobo.director.phase === 'relax', true);
traces.push(murderhobo.trace);

const affordanceWorld = createAffordanceWorld(
  { pier: { name: 'Pier' } },
  {
    bolted_lamp: { id: 'bolted_lamp', location: 'pier', portable: false },
    locked_chest: { id: 'locked_chest', location: 'pier', container: true, locked: true, keyId: 'brass_key' },
    secret_ledger: { id: 'secret_ledger', location: 'locked_chest', portable: true },
  },
  'pier'
);

// 3. Sequence-Breaker: attempts impossible physical actions (taking bolted lamp, grabbing inside locked chest)
const takeBolted = executeAffordanceAction(affordanceWorld, 'take', 'bolted_lamp');
assert.equal(takeBolted.ok, false);
assert.equal(takeBolted.reason, 'not_portable');
const grabLocked = executeAffordanceAction(affordanceWorld, 'take', 'secret_ledger');
assert.equal(grabLocked.ok, false);
assert.equal(grabLocked.reason, 'not_touchable');

// 4. Invariant-Prober: tests negated consent, hypotheticals, and dead-NPC NLI leaks
const negConsent = analyzeScopedSrl("I do not accept the contract and refuse to take the gold.");
assert.equal(negConsent.hasAssertedMutation, false);
const hypAttack = analyzeScopedSrl("If he reaches for a blade, I might strike him.");
assert.equal(hypAttack.hasAssertedMutation, false);
const deadLeak = auditCanonLocally('Voss laughs and hands you a rusted key.', { deadNpcs: ['Voss'] });
assert.equal(deadLeak.passed, false);

// Dendryscope Skein Heatmap verification
const heatmap = buildSkeinHeatmap(STORYLETS, traces);
assert.equal(heatmap.unreachable.length, 0, `Unreachable storylets detected: ${heatmap.unreachable.join(', ')}`);

console.log('4/4 adversarial playtest personas + Dendryscope skein heatmap passed');
