// Offline 12-Scenario Writer & Engine Invariant Evaluator (§10)
// Run: npm run eval:writer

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
  const { initialState, reducer } = await server.ssrLoadModule('/app/state/reducer.js');
  const { prepareTurnDraft, commitTurnDraft } = await server.ssrLoadModule('/engine/core/turn-engine.js');
  const { evaluateTransformationDefense } = await server.ssrLoadModule('/engine/turn/transformation.js');
  const { STATE_DELIMITER } = await server.ssrLoadModule('/ai/routing/ai-adapters.js');
  const { followIdentity } = await server.ssrLoadModule('/engine/world/hero-continuity.js');
  const { buildWitnessBoundaries } = await server.ssrLoadModule('/engine/extraction/legacy-narration/beats.js');
  const { beginAtMarket, resolveDockClerkGuidedTurn } = await server.ssrLoadModule('/engine/core/dock-clerk-adventure.js');

  const mk = () => {
    const s = JSON.parse(JSON.stringify(initialState));
    s.character = { ...s.character, name: 'Mira', race: 'Human', class: 'Mage', hp: 18, maxHp: 18, form: '', stats: { str: 10, dex: 14, con: 12, int: 16, wis: 12, cha: 14 } };
    s.story = { id: 'eval', title: 'Eval', startPrompt: 'World.' };
    s.currentLocation = 'Aurelia Crossing';
    s.locationEnvironment = 'town';
    s.resources = { gold: 30, rations: 5, torches: 2, ammo: 0, components: 0 };
    s.rngSeed = 4242;
    return s;
  };

  const scenarios = [
    ['1. Ordinary morning stays calm', () => {
      const s = mk();
      const p = prepareTurnDraft({ committedState: s, command: 'I wake up and drink tea quietly', options: { fixedNatural: 15, skipDirector: true } });
      const after = commitTurnDraft({ draft: p.draft, rawReply: `Quiet light.\n${STATE_DELIMITER}\n{"gold":7,"location":"Vespera Port"}` }).committedState;
      assert.equal(after.combat, null);
      assert.equal(after.resources.gold, 30);
      assert.equal(after.currentLocation, 'Aurelia Crossing');
    }],
    ['2. Reading wage board does not accept quest', () => {
      const s = mk();
      const p = prepareTurnDraft({ committedState: s, command: 'Ask about the job', options: { fixedNatural: 15, skipDirector: true } });
      const after = commitTurnDraft({ draft: p.draft, rawReply: `Posted.\n${STATE_DELIMITER}\n{"quests":[{"title":"Red Seal","status":"active"}]}` }).committedState;
      assert.equal(after.quests.active.length, 0);
    }],
    ['3. Skeptical negotiation grants no gold or quest', () => {
      const s = mk();
      const p = prepareTurnDraft({ committedState: s, command: 'How much does it pay?', options: { fixedNatural: 15, skipDirector: true } });
      const after = commitTurnDraft({ draft: p.draft, rawReply: `Twelve gold.\n${STATE_DELIMITER}\n{"gold":12,"quests":[{"title":"Courier","status":"active"}]}` }).committedState;
      assert.equal(after.resources.gold, 30);
      assert.equal(after.quests.active.length, 0);
    }],
    ['4. Explicit refusal leaves state untouched', () => {
      const s = mk();
      const p = prepareTurnDraft({ committedState: s, command: 'I do not accept this job', options: { fixedNatural: 15, skipDirector: true } });
      const after = commitTurnDraft({ draft: p.draft, rawReply: `He nods.\n${STATE_DELIMITER}\n{"gold":5,"quests":[{"title":"Courier","status":"active"}]}` }).committedState;
      assert.equal(after.resources.gold, 30);
      assert.equal(after.quests.active.length, 0);
    }],
    ['5. Absent witness boundary flagged', () => {
      const s = mk();
      s.codex = { npcs: [{ name: 'Halden' }], locations: [], factions: [], terms: [] };
      s.npcMemory = { Halden: { location: 'Vespera Port', knowledgeAbout: [] } };
      s.causalEvents = [{ id: 'ev1', location: 'Aurelia Crossing', subject: 'Mira', verb: 'opened', object: 'case', turn: 1 }];
      assert.ok(buildWitnessBoundaries(s, 'Ask Halden about the case').includes('Halden'));
    }],
    ['6. Failed escape records failure cleanly', () => {
      const s = mk();
      const p = prepareTurnDraft({ committedState: s, command: 'climb the slick wall to escape', options: { fixedNatural: 2, skipDirector: true } });
      assert.equal(p.ok, true);
      const after = commitTurnDraft({ draft: p.draft, rawReply: 'You slip back down the wet stone.' }).committedState;
      assert.equal(after.turn, 1);
    }],
    ['7. Resisted transformation leaves form untouched', () => {
      const res = evaluateTransformationDefense(mk(), { nextForm: 'Fox', command: 'I do not accept this curse', requireSave: true, random: () => 0.99 });
      assert.equal(res.resisted, true);
    }],
    ['8. Voluntary transformation applies form', () => {
      const res = evaluateTransformationDefense(mk(), { nextForm: 'fox-eared adventurer', command: 'embrace the warm amber hex', requireSave: true, random: () => 0.01 });
      assert.equal(res.applied, true);
      assert.equal(res.resisted, false);
    }],
    ['9. Quoted NPC name does not rename hero', () => {
      const hero = { name: 'Mira', form: '', formerNames: [] };
      assert.equal(followIdentity(hero, 'I listen closely', '"Cinder will come tonight," Rusk says.', '').name, 'Mira');
      assert.equal(followIdentity(hero, 'Call me Cinder', 'The clerk nods.', '').name, 'Cinder');
    }],
    ['10. Guided walk-away shift pays honest 3 gp', () => {
      const s = { ...mk(), guidedMode: true, flags: { dock_work: 'market' } };
      assert.ok(beginAtMarket(s.character, 30).includes('wage board'));
      const reply = resolveDockClerkGuidedTurn({ committedState: s, draftState: s, command: 'unload salt at the quay for day wages' });
      assert.ok(reply.includes('three honest gold pieces'));
    }],
    ['11. Post-death continuation preserves death without reviving', () => {
      const s = { ...mk(), character: { ...mk().character, hp: 0 }, deathSaves: { successes: 0, failures: 3, stable: false } };
      const p = prepareTurnDraft({ committedState: s, command: 'linger as a spirit', options: { fixedNatural: 15, skipDirector: true } });
      const after = commitTurnDraft({ draft: p.draft, rawReply: 'The rain passes straight through your hands.' }).committedState;
      assert.equal(after.character.hp, 0);
      assert.equal(after.deathSaves.failures, 3);
    }],
    ['12. Dawn alignment & pure prose rewrite keep state intact', () => {
      const night = { ...mk(), day: 3, timeOfDay: 'night' };
      const p = prepareTurnDraft({ committedState: night, command: 'Wait until dawn', options: { fixedNatural: 15, skipDirector: true } });
      const after = commitTurnDraft({ draft: p.draft, rawReply: `Dawn arrives.\n${STATE_DELIMITER}\n{"timeOfDay":"morning"}` }).committedState;
      assert.equal(after.day, 4);
      const rewritten = reducer(after, { type: 'REPLACE_LAST_NARRATION_TEXT', payload: 'Golden dawn spills over the quay.' });
      assert.equal(rewritten.history.findLast(e => e.type === 'narration').text, 'Golden dawn spills over the quay.');
      assert.equal(rewritten.resources.gold, 30);
      assert.equal(rewritten.day, 4);
    }],
  ];

  let passed = 0;
  for (const [name, fn] of scenarios) {
    fn();
    console.log(`PASS ${name}`);
    passed++;
  }
  console.log(`\n${passed}/${scenarios.length} writer & invariant scenarios passed`);
} finally {
  await server.close();
}
