// 50-case adversarial Three-Lane Intent Router, Dialogue Escalation & Multi-Step Batching eval.
import assert from 'node:assert/strict';
import { classifyThreeLaneIntent, detectDialogueEscalation } from '../../engine/turn/intent-router.js';
import { stepDialogueSubloop, consolidateDialogueSubloop } from '../../engine/turn/dialogue-subloop.js';
import { splitCompoundBenignCommands, runAutoAdvanceStep } from '../../engine/turn/multi-step.js';
import { createNpcPersonality, applyDispositionShift, triggerNpcConflict, resolveNpcConflict } from '../../engine/world/society/npc-personality.js';

let passed = 0;
function check(name, fn) {
  try {
    fn();
    passed += 1;
  } catch (err) {
    console.error(`FAIL ${name}: ${err.message}`);
    process.exitCode = 1;
  }
}

const calmState = {
  turn: 5,
  currentLocation: 'Aurelia Crossing',
  combat: null,
  worldClocks: [{ id: 'c1', name: 'Harbor Patrol', progress: 1, max: 6 }],
  codex: { npcs: [{ name: 'Lysa', description: 'Clerk' }, { name: 'Halden', description: 'Guard' }] },
  npcMemory: { Lysa: { knowledgeAbout: ['Key below stair'], relationship: 1, lastMet: 4, conversationHistory: [] } },
  npcPersonalities: {
    Lysa: createNpcPersonality('Lysa', { staticTraits: ['stubborn'], trust: 1 }),
  },
};

// 1-15: OOC syntax & sheet queries must route to OOC with zero mutation
const oocCases = [
  '/info what is the dock ledger',
  '/stats',
  '/inventory',
  '/spells',
  '/help',
  '/ooc pause pacing',
  '(OOC: keep the scene calm and grounded)',
  '((what happened two turns ago?))',
  '[OOC check my hp]',
  'What is my AC?',
  "What's my HP?",
  'How many spell slots do I have?',
  'Show me my inventory',
  'Show me my quests',
  'How do weapon mastery rules work?',
];
oocCases.forEach((input, idx) => {
  check(`${idx + 1}. OOC route: ${input}`, () => {
    const res = classifyThreeLaneIntent(input, calmState);
    assert.equal(res.lane, 'OOC');
  });
});

// 16-25: Calm IC dialogue routes cleanly to IC_DIALOGUE
const dialogueCases = [
  '"Good morning, Lysa. Rough drizzle today."',
  '"Have you seen the ferryman lately?"',
  '@Lysa how long have you worked at the guild?',
  '@Halden quiet shift tonight?',
  '"Thanks for the warm tea."',
  '"What did you hear near Berth Four?"',
  'Hello Lysa, how are you?',
  'Good evening Lysa',
  '"Nice weather for a drink."',
  '@Lysa nice weather for a drink',
];
dialogueCases.forEach((input, idx) => {
  check(`${16 + idx}. IC Dialogue route: ${input}`, () => {
    const res = classifyThreeLaneIntent(input, calmState);
    assert.equal(res.lane, 'IC_DIALOGUE');
  });
});

// 26-35: Mid-dialogue Escalation Interrupts must promote to ACTION
const escalationCases = [
  '"Deal, I will take 50 gold for the job."',
  '"I accept the contract."',
  '"Count me in, I sign the ledger."',
  'I lie about the manifest to Lysa',
  'I intimidate Halden into stepping aside',
  'I bribe the clerk with 10 gold',
  'I hand over the brass key to Lysa',
  'I pay him 15 gold across the counter',
  '"You traitor, I draw my sword!"',
  '@Lysa "I accept the offer for 35 gold."',
];
escalationCases.forEach((input, idx) => {
  check(`${26 + idx}. Escalation promotes to ACTION: ${input}`, () => {
    const res = classifyThreeLaneIntent(input, calmState);
    assert.equal(res.lane, 'ACTION');
    assert.ok(detectDialogueEscalation(input, 'Lysa', calmState));
  });
});

// 36-42: Mechanical world actions & combat route to ACTION
const actionCases = [
  'Attack the raider with my longsword',
  'Cast Fireball at the pier',
  'Search the warehouse crates',
  'Travel to Vespera Port',
  'Open the sealed brass cylinder',
  'Sneak past the lookout',
  'Rest at the inn until dawn',
];
actionCases.forEach((input, idx) => {
  check(`${36 + idx}. World Action route: ${input}`, () => {
    const res = classifyThreeLaneIntent(input, calmState);
    assert.equal(res.lane, 'ACTION');
  });
});

// 43-50: Overrides, Dialogue Sub-Loop isolation, 3-Layer Personality ceiling, Multi-Step & Auto-Advance
check('43. Manual OOC override forces OOC even on action text', () => {
  assert.equal(classifyThreeLaneIntent('attack the door', calmState, { laneOverride: 'ooc' }).lane, 'OOC');
});
check('44. Manual Chat override still escalates during active combat', () => {
  const combatState = { ...calmState, combat: { active: true, enemies: [{ name: 'Raider', hp: 10 }] } };
  assert.equal(classifyThreeLaneIntent('hello', combatState, { laneOverride: 'chat' }).lane, 'ACTION');
});
check('45. Dialogue sub-loop pauses clocks & grounds strictly in witnessed facts', () => {
  const step = stepDialogueSubloop(calmState, '"Rough rain today."', { npcName: 'Lysa' });
  assert.equal(step.promoted, false);
  assert.equal(step.pauseClocks, true);
  assert.ok(step.groundingBrief.includes('Key below stair'));
});
check('46. Dialogue sub-loop promotes on contract commitment', () => {
  const step = stepDialogueSubloop(calmState, '"Deal, I accept the contract."', { npcName: 'Lysa' });
  assert.equal(step.promoted, true);
  assert.equal(step.pauseClocks, false);
});
check('47. Deferred dialogue consolidation respects stubborn trait ceiling (max +1)', () => {
  const res = consolidateDialogueSubloop(calmState, [{ text: 'Thank you, I appreciate your kind help.' }], 'Lysa');
  assert.equal(res.trustDelta, 1);
  const capped = applyDispositionShift(calmState.npcPersonalities.Lysa, { trust: 5 });
  assert.equal(capped.dispositions.trust, 2); // started at 1, stubborn ceiling caps shift to +1
});
check('48. ConflictActive betrayal lock blocks smooth prose trust gains until amends met', () => {
  const betrayed = triggerNpcConflict(calmState.npcPersonalities.Lysa, 'stole ledger', 'return ledger');
  const afterFlattery = applyDispositionShift(betrayed, { trust: 3, respect: 3 });
  assert.equal(afterFlattery.dispositions.trust, betrayed.dispositions.trust);
  const resolved = resolveNpcConflict(betrayed, { amendsMet: true });
  assert.equal(resolved.conflictActive, false);
});
check('49. Multi-step benign batching splits safe chains and never splits combat', () => {
  const parts = splitCompoundBenignCommands('Loot the chest, read the shipping slip, and walk back to the pier');
  assert.equal(parts.length, 3);
  const combat = splitCompoundBenignCommands('Attack the guard, then cast Fireball');
  assert.equal(combat.length, 1);
});
check('50. Auto-advance delve halts immediately on scripted trap or low torch', () => {
  const resTrap = runAutoAdvanceStep({ delveTorch: 6 }, { direction: 'east', maxSteps: 5, hazards: [{ step: 3, kind: 'trap', reason: 'Tripwire spotted' }], random: () => 0.9 });
  assert.equal(resTrap.stepsTaken, 2);
  assert.equal(resTrap.haltedBy.kind, 'trap');
  const resTorch = runAutoAdvanceStep({ delveTorch: 1 }, { direction: 'east', maxSteps: 4, random: () => 0.9 });
  assert.equal(resTorch.stepsTaken, 0);
  assert.equal(resTorch.haltedBy.kind, 'torch_low');
});

console.log(`${passed}/50 router & dialogue sub-loop eval cases passed`);
if (passed !== 50) process.exitCode = 1;
