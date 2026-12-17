// Comprehensive deterministic verification suite for Arcane Text master-plan boosts & bug fixes.
// Uses Vite's module loader so extensionless relative imports resolve identically to the production bundle.

import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

function makeStorageMock() {
  const map = new Map();
  return {
    getItem(k) { return map.has(String(k)) ? map.get(String(k)) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(String(k)); },
    clear() { map.clear(); },
    key(i) { return Array.from(map.keys())[i] ?? null; },
    get length() { return map.size; },
  };
}

globalThis.localStorage = makeStorageMock();
globalThis.sessionStorage = makeStorageMock();

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const vite = await createServer({
  root: rootDir,
  logLevel: 'silent',
  server: { middlewareMode: true },
  appType: 'custom',
});

let passed = 0;
try {
  const load = (p) => vite.ssrLoadModule(p);

  const [
    { getEngineHealthSnapshot },
    { sanitizeStateDelta },
    { parseStateBlock },
    { buildChatBody, checkServerStatus },
    { buildSystemPrompt, buildFrozenSystemPrefix },
    {
      TRANSFORMATION_TREES,
      getActiveTransformationSummary,
      getNextStageInTree,
      getTransformationModifiers,
      getTransformationSkillBonus,
      getTransformationAcBonus,
    },
    { skillBonus },
    { getChoiceOddsLabel },
    {
      forgeAffixOnItem,
      getEligibleForgeAffixes,
      computeRiftExchangeRate,
      quoteRiftExchange,
      goldToCredits,
      creditsToGold,
      getCrossRealmTradeBonus,
    },
    { pickCampfireVignette, advanceSimAdventurers },
    { runFourInSixFactionTurns },
    { getFullNpcName },
    { rollOverloadedHazardDie },
    { rollDirectorEvent },
    { createSeededRng },
    { buildOpenWorld },
    { pickCreativeThreat, pickQbnStorylet },
    { validateModPack, saveModPacks, applyActiveModPacks },
    { getRaces, getClasses },
    { getRestOptions },
    {
      storeMediaBlob,
      getMediaBlobRecord,
      exportCampaignBundle,
      parseZipArchive,
      importCampaignBundle,
    },
    { Store },
    { reducer, initialState },
    { getBuyPrice, getChaPricePct, getSellPrice, generateShop, hagglePrice },
    { inferCheck, rollD20, rollSkillCheck, rollExpression },
    { retrieveRelevantMemories },
    { curseForCheck },
    { generateItem, generateLoot },
    { computeStatePatch, applyStatePatch },
    { getProactiveReaction },
    { rollLoot, getRandomEncounter, generateHints, generateTrapForArea, rollInitiative, simulatePriceFluctuation, simulateFactionTurn },
    { Dice, Oracle, getWildSurge },
    { buildEncounter, harvestMonster },
    { getRandomPlace },
    { getRandomCurse },
  ] = await Promise.all([
    load('/src/services/comfyui.js'),
    load('/src/services/schema-gate.js'),
    load('/src/services/ai-parser.js'),
    load('/src/services/ai-config.js'),
    load('/src/services/ai-prompt.js'),
    load('/src/services/transformations.js'),
    load('/src/services/equipment.js'),
    load('/src/services/action-choices.js'),
    load('/src/services/salvage-forge.js'),
    load('/src/services/companions.js'),
    load('/src/services/factions.js'),
    load('/src/services/names.js'),
    load('/src/services/world-graph.js'),
    load('/src/engine/director.js'),
    load('/src/services/prng.js'),
    load('/src/engine/world-genesis.js'),
    load('/src/engine/story-deck.js'),
    load('/src/services/mod-loader.js'),
    load('/src/data/gameData.js'),
    load('/src/services/rest-rules.js'),
    load('/src/services/db.js'),
    load('/src/services/storage.js'),
    load('/src/context/reducer.js'),
    load('/src/services/economy.js'),
    load('/src/services/dice-engine.js'),
    load('/src/services/rag-index.js'),
    load('/src/services/curses.js'),
    load('/src/services/item-generator.js'),
    load('/src/services/patch-undo.js'),
    load('/src/services/relationships.js'),
    load('/src/services/systems.js'),
    load('/src/services/ai-dice.js'),
    load('/src/services/encounters.js'),
    load('/src/services/content/places.js'),
    load('/src/services/content/curses.js'),
  ]);

async function check(name, fn) {
  await fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

console.log('Running Arcane Text boost verification suite...');

// 1. Engine Health Snapshot Contract (TopBar pill <-> comfyui.js)
await check('getEngineHealthSnapshot exposes TopBar-compatible health fields (online + offline)', async () => {
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => {
      if (String(url).includes('/llm/health')) {
        return new Response(JSON.stringify({ loaded: true, model: 'Qwen3-14B', max_context: 16384 }), { status: 200 });
      }
      if (String(url).includes('/comfy/queue')) {
        return new Response(JSON.stringify({ queue_running: ['a'], queue_pending: ['b', 'c'] }), { status: 200 });
      }
      throw new Error('unexpected url');
    };
    const snap = await getEngineHealthSnapshot();
    assert.equal(snap.llmOnline, true);
    assert.equal(snap.llmLoaded, true);
    assert.equal(snap.llmModel, 'Qwen3-14B');
    assert.equal(snap.llmContext, 16384);
    assert.equal(snap.comfyOnline, true);
    assert.equal(snap.comfyQueue, 3);
    assert.ok(snap.qwen);
    assert.equal(snap.comfy, true);

    globalThis.fetch = async () => { throw new Error('ECONNREFUSED'); };
    const off = await getEngineHealthSnapshot();
    assert.equal(off.llmOnline, false);
    assert.equal(off.comfyOnline, false);
    assert.equal(off.comfyQueue, 0);
  } finally {
    globalThis.fetch = realFetch;
  }
});

// 2. Schema-Gate Hostile Fuzzing & Parser MOOD/GRUDGE/LOOT emission
await check('schema-gate clamps hostile deltas & ai-parser emits MOOD/GRUDGE/LOOT updates', () => {
  const sanitized = sanitizeStateDelta({
    mood: 'APOCALYPTIC',
    xp: 999999,
    gold: -999999,
    loot: { gold: 999999, rarity: 'cosmic', item: '<script>bad</script>Blade' },
    resource: { name: 'gold', delta: -9999 },
    grudge: { name: 'Kael', delta: 99, scar: 'burned tavern' },
    condition: { name: 'stunned', duration: 999 },
    progress: { id: 'vault', progress: 9999, max: 9999 },
    proficiencyBonus: 99,
    exhaustion: 42,
    armorClass: 999,
    hitDiceSpent: 99,
  });
  assert.equal(sanitized.mood, undefined);
  assert.equal(sanitized.xp, 500);
  assert.equal(sanitized.gold, -500);
  assert.equal(sanitized.loot.gold, 500);
  assert.equal(sanitized.loot.rarity, 'common');
  assert.ok(!sanitized.loot.item.includes('<script>') && sanitized.loot.item.includes('Blade'));
  assert.equal(sanitized.resource.delta, -200);
  assert.equal(sanitized.grudge.delta, 4);
  assert.equal(sanitized.condition.duration, 10);
  assert.equal(sanitized.progress.progress, 100);
  assert.equal(sanitized.proficiencyBonus, 6);
  assert.equal(sanitized.exhaustion, 6);
  assert.equal(sanitized.armorClass, 30);
  assert.equal(sanitized.hitDiceSpent, 5);

  const parsed = parseStateBlock(
    'Rain falls.\n```json\n{"mood":"tense","grudge":{"name":"Vex","delta":-2,"scar":"sniped"},"loot":{"rarity":"rare","gold":40}}\n```'
  );
  assert.ok(parsed.updates.some(u => u.type === 'MOOD' && u.value === 'tense'));
  assert.ok(parsed.updates.some(u => u.type === 'GRUDGE' && u.name === 'Vex' && u.delta === -2));
  assert.ok(parsed.updates.some(u => u.type === 'LOOT' && u.rarity === 'rare' && u.gold === 40));
});

// 3. Transformation Build Trees, Stage Mechanics, Skill Odds, & Reducer Sync
await check('All 7 transformation trees have 4 stages + live mechanical modifiers & reducer tag/AC sync', () => {
  const treeIds = Object.keys(TRANSFORMATION_TREES);
  assert.equal(treeIds.length, 7);
  for (const tree of Object.values(TRANSFORMATION_TREES)) {
    assert.equal(tree.stages.length, 4, `${tree.id} should have 4 stages`);
    for (const s of tree.stages) {
      const mods = getTransformationModifiers({ form: s.form });
      assert.ok((mods.acBonus || 0) > 0 || Object.keys(mods.skills).length > 0, `Stage ${s.form} missing mechanics`);
    }
  }
  const dragSummary = getActiveTransformationSummary({ form: 'cinder-crowned dragonkin' });
  assert.equal(dragSummary.treeId, 'draconic_ember_scale');
  assert.equal(getTransformationAcBonus({ form: 'cinder-crowned dragonkin' }), 3);
  assert.equal(getTransformationSkillBonus({ form: 'lynx-eared rogue' }, 'stealth'), 2);
  assert.equal(getNextStageInTree('feline_velvet_curse', 1).form, 'velvet pantherid');

  const s0 = reducer(initialState, {
    type: 'START_GAME',
    payload: {
      character: { name: 'Lyra', race: 'Human', class: 'Rogue', stats: { str: 10, dex: 14, con: 12, int: 10, wis: 12, cha: 12 }, hp: 20, maxHp: 20 },
      startingItems: [],
      difficulty: 'Medium',
      openWorldSeed: 777,
    },
  });
  const acBefore = s0.armorClass;
  const shifted = reducer(s0, { type: 'UPDATE_CHARACTER_FORM', payload: { form: 'cinder-crowned dragonkin', description: 'Scaled' } });
  assert.ok(shifted.character.formTags.includes('dragon'));
  assert.equal(shifted.armorClass, acBefore + 3);
  assert.ok(skillBonus(shifted, 'persuasion') >= 3);
  const oddsLabel = getChoiceOddsLabel({ check: 'persuasion' }, shifted);
  assert.ok(oddsLabel.includes('+4'), `Expected +4 Persuasion odds label, got: ${oddsLabel}`);

  const purified = reducer(shifted, { type: 'UPDATE_CHARACTER_FORM', payload: { form: '', description: '' } });
  assert.equal(purified.character.formTags.length, 0);
  assert.equal(purified.armorClass, acBefore);
});

// 4. Forge Affixes (Prefix + Suffix + Refund), Rift Exchange Spread, & Dual-Realm Resale Non-Arbitrage
await check('Forge supports prefix+suffix without infinite stacking, Rift spread blocks currency loops, dual-realm capped', () => {
  const sword = { id: 'sw1', name: 'Iron Longsword', type: 'weapon', identified: true, stats: { damage: 6 }, value: 20 };
  const armor = { id: 'ar1', name: 'Leather Coat', type: 'armor', identified: true, acBonus: 2, stats: { armor: 2 }, value: 30 };
  const richShards = { iron: 10, arcane: 10, hex: 10, nanite: 10 };

  const swEligible = getEligibleForgeAffixes(sword, richShards, 100);
  const arEligible = getEligibleForgeAffixes(armor, richShards, 100);
  assert.ok(swEligible.some(a => a.id === 'keen_iron'));
  assert.ok(!arEligible.some(a => a.id === 'keen_iron'), 'Armor must not offer weapon-only keen_iron');
  assert.ok(arEligible.some(a => a.id === 'warden_plate'));

  const f1 = forgeAffixOnItem(sword, 'keen_iron', richShards, 50);
  assert.equal(f1.ok, true);
  assert.equal(f1.updatedItem.stats.damage, 8);
  // Adding suffix keeps prefix damage +2 and adds suffix +2 = 10
  const f2 = forgeAffixOnItem(f1.updatedItem, 'helios_coil', richShards, 50);
  assert.equal(f2.ok, true);
  assert.equal(f2.updatedItem.stats.damage, 10);
  assert.equal(f2.updatedItem.forgedAffixes.prefix, 'keen_iron');
  assert.equal(f2.updatedItem.forgedAffixes.suffix, 'helios_coil');
  // Replacing prefix refunds old +2 and applies arcane_focus (+0) => 8 (never stacking!)
  const f3 = forgeAffixOnItem(f2.updatedItem, 'arcane_focus', richShards, 50);
  assert.equal(f3.ok, true);
  assert.equal(f3.updatedItem.stats.damage, 8);
  // Incompatible target fails
  assert.equal(forgeAffixOnItem(armor, 'keen_iron', richShards, 50).ok, false);

  // Rift live rate + 5% spread non-arbitrage check across clock progress and zone states
  const rateCalm = computeRiftExchangeRate({ worldClocks: [{ id: 'clock_helios_rift', progress: 0, max: 6 }], zoneStates: {} });
  const rateSurge = computeRiftExchangeRate({ worldClocks: [{ id: 'clock_helios_rift', progress: 6, max: 6 }], zoneStates: { 'Helios-9 Arcology': 'rift_surge' } });
  const rateBlock = computeRiftExchangeRate({ worldClocks: [{ id: 'clock_helios_rift', progress: 0, max: 6 }], zoneStates: { 'Helios-9 Arcology': 'blockaded' } });
  assert.ok(rateSurge > rateCalm && rateCalm > rateBlock);

  for (const r of [0.85, 1.0, 1.15, 1.2, 1.45, 1.85]) {
    const cr = goldToCredits(10, r);
    const backGp = creditsToGold(cr, r * 1.05);
    assert.ok(backGp < 10, `Round-trip gp->cr->gp leaked value at rate=${r}: ${backGp}`);
  }
  const q = quoteRiftExchange({ worldClocks: [{ id: 'clock_helios_rift', progress: 3, max: 6 }], zoneStates: {} });
  assert.ok(q.creditsFor10Gp < Math.ceil(10 * q.sellRate));

  assert.equal(getCrossRealmTradeBonus({ name: 'Arc Blaster', identified: true }, 'Vespera Port', 'town'), 1.35);
  assert.equal(getCrossRealmTradeBonus({ name: 'Moonthorn Relic', identified: true }, 'Helios-9 Arcology', 'scifi'), 1.3);
  assert.equal(getCrossRealmTradeBonus({ name: 'Arc Blaster', identified: false }, 'Vespera Port', 'town'), 1.0);
});

// 5. 50-Turn PatchTimeline Deep Undo, Redo, & Branch Isolation
await check('50-turn patchTimeline undoes all 50 turns past undoStack cap(3) & isolates What-If branches', () => {
  let st = reducer(initialState, {
    type: 'START_GAME',
    payload: {
      character: { name: 'Kael', race: 'Wolfkin', class: 'Ranger', stats: { str: 12, dex: 16, con: 14, int: 10, wis: 14, cha: 10 }, hp: 30, maxHp: 30 },
      startingItems: [],
      difficulty: 'Medium',
      openWorldSeed: 9001,
    },
  });
  const startGold = st.resources.gold;
  assert.equal(st.turn, 0);

  for (let i = 1; i <= 50; i++) {
    const before = st;
    st = reducer(st, { type: 'PUSH_UNDO_STATE', payload: { state: before } });
    st = reducer(st, { type: 'ADD_ACTION', payload: { text: `Explore step ${i}` } });
    st = reducer(st, { type: 'ADJUST_RESOURCE', payload: { resource: 'gold', delta: 3 } });
    st = reducer(st, { type: 'ADD_NARRATION', payload: { text: `Narration turn ${i}` } });
    st = reducer(st, { type: 'COMMIT_TURN_PATCH', payload: { beforeState: before, label: `Step ${i}` } });
  }
  assert.equal(st.turn, 50);
  assert.equal(st.resources.gold, startGold + 150);
  assert.ok(st.undoStack.length <= 3, 'undoStack bounded to 3 snapshots');
  assert.equal(st.patchTimeline.length, 50, 'patchTimeline retained all 50 patches');

  // Undo all 50 turns step by step (last 3 via snapshot, remaining 47 via inverse patchTimeline!)
  for (let i = 0; i < 50; i++) {
    st = reducer(st, { type: 'POP_UNDO_STATE' });
  }
  assert.equal(st.turn, 0);
  assert.equal(st.resources.gold, startGold);
  assert.equal(st.patchTimeline.length, 0);

  // Redo 20 turns, fork at Turn 10, mutate branch, switch back to Main & verify isolation
  for (let i = 0; i < 20; i++) st = reducer(st, { type: 'REDO_STATE' });
  assert.equal(st.turn, 20);
  assert.equal(st.resources.gold, startGold + 60);

  st = reducer(st, { type: 'FORK_TIMELINE', payload: { turn: 10, label: 'Dark Fork' } });
  assert.equal(st.turn, 10);
  assert.equal(st.resources.gold, startGold + 30);
  st = reducer(st, { type: 'ADJUST_RESOURCE', payload: { resource: 'gold', delta: 500 } });
  assert.equal(st.resources.gold, startGold + 530);

  st = reducer(st, { type: 'SWITCH_TIMELINE', payload: 'main' });
  assert.equal(st.turn, 20);
  assert.equal(st.resources.gold, startGold + 60, 'Branch mutation must not leak into Main timeline');
});

// 6. 100-Turn Deterministic PRNG Replay & Dread Spending
await check('100-turn seeded simulation replays identically across Director, Factions, SimAdventurers, Names & Hazards', () => {
  const simulate = (seed) => {
    let st = reducer(initialState, {
      type: 'START_GAME',
      payload: {
        character: { name: 'Vesper', race: 'Kitsune', class: 'Mage', stats: { str: 8, dex: 14, con: 12, int: 16, wis: 12, cha: 14 }, hp: 22, maxHp: 22 },
        startingItems: [],
        difficulty: 'Hard',
        openWorldSeed: seed,
      },
    });
    st = reducer(st, { type: 'ADJUST_DREAD', payload: 4 });
    const trace = [];
    for (let t = 0; t < 100; t++) {
      const rand = createSeededRng((st.rngSeed || 1337) + t * 131 + 17);
      const dir = rollDirectorEvent({ ...st, turn: t + 1 }, 'scout ahead', rand);
      const fac = runFourInSixFactionTurns(st.factions, rand);
      const sims = advanceSimAdventurers(st.simAdventurers, st.worldGraph, rand);
      const haz = rollOverloadedHazardDie(rand);
      const npc = getFullNpcName('wild', t % 2 === 0 ? 'female' : 'male', rand);
      trace.push({
        dir: dir?.kind || null,
        dreadSpent: dir?.dreadSpent || 0,
        enemyId: dir?.spawnCombat?.enemies?.[0]?.id || null,
        news: fac.news[0] || null,
        simLoc: sims[0]?.location || null,
        haz: haz.roll,
        npc,
      });
      st = reducer({ ...st, factions: fac.factions, simAdventurers: sims, turn: t + 1 }, { type: 'ADVANCE_FACTIONS_DAY' });
    }
    return trace;
  };

  const runA = simulate(20261217);
  const runB = simulate(20261217);
  assert.deepEqual(runA, runB, '100-turn simulation with identical seed must be deterministic');
  assert.ok(runA.some(step => step.dreadSpent >= 2), 'Director must spend Dread when dread >= 3');
});

// 7. Live JSON Def Patch Packs Wired into Live World & Races
await check('JSON Def Patch Packs register cleanly and inject live into getRaces, getClasses, buildOpenWorld, & story-deck', () => {
  const packValidation = validateModPack({
    id: 'test_pack_boost',
    name: 'Test Starforged Pack',
    patches: [
      { op: 'add', target: 'races', patch: { id: 'star_lynx', name: 'Star-Lynx', bonus: '+2 DEX', stats: { dex: 2 } } },
      { op: 'add', target: 'classes', patch: { id: 'chronomancer', name: 'Chronomancer', stats: { int: 2 }, items: [] } },
      { op: 'add', target: 'places', patch: { id: 'aether_observatory', name: 'Aether Observatory', environment: 'scifi', danger: 3, description: 'Orbital spire.' } },
      { op: 'add', target: 'threats', patch: { id: 'void_harpy', name: 'Void Harpy', kind: 'hazard', biomes: ['orbital'], maxStage: 3, stages: [{ cue: 'Wingbeat', form: '', appearance: '' }] } },
      { op: 'add', target: 'storylets', patch: { id: 'mod_observatory', title: 'Lens Alignment', biomes: ['scifi'], minTurn: 0, text: 'Starmap aligns.', promptHook: 'Align it.' } },
    ],
  });
  assert.equal(packValidation.ok, true);
  saveModPacks([packValidation.pack]);
  try {
    assert.ok(getRaces().some(r => r.id === 'star_lynx'));
    assert.ok(getClasses().some(c => c.id === 'chronomancer'));
    const world = buildOpenWorld(555);
    assert.ok(world.worldGraph.nodes['Aether Observatory'], 'Custom mod place should enter live world graph');
    const threat = pickCreativeThreat('orbital', createSeededRng(42));
    assert.equal(threat.id, 'void_harpy');
    const storylet = pickQbnStorylet({ locationEnvironment: 'scifi', turn: 2, history: [] }, createSeededRng(42));
    assert.ok(storylet);
  } finally {
    saveModPacks([]);
  }
});

// 8. .arcane.zip Bundle Export + Round-Trip Import + Corrupt CRC32 Rejection + Quota Fallback
await check('.arcane.zip exports portraitHistory mediaHash assets & round-trips import; corrupt ZIP fails cleanly; QuotaExceeded falls back', async () => {
  const bytes = new Uint8Array([82, 73, 70, 70, 1, 2, 3, 4, 87, 69, 66, 80]);
  const blob = new Blob([bytes], { type: 'image/webp' });
  const mediaHash = await storeMediaBlob(blob, { kind: 'portrait' });
  assert.ok(mediaHash);

  const sampleState = {
    ...initialState,
    character: { ...initialState.character, name: 'ZipHero' },
    characterPortrait: { url: 'blob:stale', mediaHash },
    portraitHistory: [{ id: 'm1', form: 'half-fox beastfolk', turn: 4, mediaHash, url: 'data:image/png;base64,' + 'A'.repeat(200) }],
    sceneIllustrations: [{ turn: 1, prompt: 'tavern', mediaHash }],
  };

  const bundle = await exportCampaignBundle(sampleState, 'zipuser', 'manual');
  assert.ok(bundle.filename.endsWith('.arcane.zip'));
  assert.ok(bundle.bytes instanceof Uint8Array);

  const { campaign, mediaCount } = await importCampaignBundle(bundle.bytes);
  assert.equal(campaign.character.name, 'ZipHero');
  assert.equal(mediaCount, 1);
  const rec = await getMediaBlobRecord(mediaHash);
  assert.deepEqual(Array.from(rec.bytes), Array.from(bytes));

  // Corrupt one byte inside campaign.json file data -> CRC32 check must throw
  const corrupted = new Uint8Array(bundle.bytes);
  corrupted[80] ^= 0xff;
  assert.throws(() => parseZipArchive(corrupted), /CRC32|truncated|ZIP/i);

  // QuotaExceededError local fallback + portraitHistory data-URI stripping
  const origSetItem = globalThis.localStorage.setItem;
  let calls = 0;
  try {
    globalThis.localStorage.setItem = (k, v) => {
      calls += 1;
      if (calls === 1) {
        const err = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      }
      return origSetItem.call(globalThis.localStorage, k, v);
    };
    Store.save('quotatester', 'auto', sampleState);
    assert.equal(calls, 2, 'Store.save should retry with lean compaction on QuotaExceededError');
    const saved = JSON.parse(globalThis.localStorage.getItem('at_saves_quotatester')).slot_auto;
    assert.equal(saved.portraitHistory[0].url, '', 'data: URL should be stripped from local portraitHistory');
    assert.equal(saved.portraitHistory[0].mediaHash, mediaHash, 'mediaHash must survive local compaction');
  } finally {
    globalThis.localStorage.setItem = origSetItem;
  }
});

// 9. KV Prefix Cache & Prompt Non-Duplication
await check('buildChatBody enables cache_prompt + id_slot for qwen and frozen prefix stays byte-stable', () => {
  const body = buildChatBody({ provider: 'qwen', model: 'qwen3' }, { messages: [{ role: 'user', content: 'hi' }] });
  assert.equal(body.cache_prompt, true);
  assert.equal(body.id_slot, 0);

  const st1 = {
    ...initialState,
    story: { title: 'Sandbox', genre: 'Fantasy' },
    character: { name: 'Ayla', race: 'Foxkin', class: 'Rogue', form: 'lynx-eared rogue', stats: { str: 10, dex: 16, con: 12, int: 12, wis: 12, cha: 14 }, hp: 24, maxHp: 24 },
    epiphanies: [{ name: 'Moonstep', note: 'Advantage at dusk' }],
    vows: [{ id: 'v1', title: 'Break the Glass Seal', rank: 'Dangerous', progress: 4, max: 10 }],
    grudgeRegistry: { Vex: { name: 'Vex', affinity: -4, scars: ['stole map'] } },
  };
  const st2 = {
    ...st1,
    currentLocation: 'Helios-9 Arcology',
    character: { ...st1.character, hp: 5 },
    resources: { ...st1.resources, gold: 999 },
  };
  assert.equal(
    buildFrozenSystemPrefix(st1.story, st1.character, st1),
    buildFrozenSystemPrefix(st2.story, st2.character, st2),
  );
  const prompt = buildSystemPrompt(st1.story, st1.character, st1);
  assert.ok(prompt.includes('Velvet-Lynx Glamour'));
  assert.ok(prompt.includes('Break the Glass Seal'));
  assert.ok(prompt.includes('Vex'));
});

// 10. Campfire Vignettes & Safeguarded Rests
await check('Campfire vignettes generate deterministically and Safe Haven rules gate wilderness Long Rest on Medium/Hard', () => {
  const st = {
    ...initialState,
    currentLocation: 'Hollowbone Crypts',
    difficulty: 'Hard',
    safehouse: { owned: false },
    character: { ...initialState.character, form: 'half-fox beastfolk' },
    companions: [{ name: 'Nyx', bond: 3, class: 'Rogue' }],
  };
  const v1 = pickCampfireVignette(st.companions, st, createSeededRng(123));
  const v2 = pickCampfireVignette(st.companions, st, createSeededRng(123));
  assert.deepEqual(v1, v2);
  assert.ok(v1?.text.includes('Nyx'));

  const blocked = getRestOptions(st);
  assert.equal(blocked.canLongRest, false);
  const allowedEasy = getRestOptions({ ...st, difficulty: 'Easy' });
  assert.equal(allowedEasy.canLongRest, true);
  const allowedShrine = getRestOptions({ ...st, currentLocation: 'Silver Fox Shrine' });
  assert.equal(allowedShrine.canLongRest, true);
});

// 11. Parser Unfenced Trailing JSON Sanitization & Schema-Gate PassKey Bounding
await check('Trailing unfenced JSON fallback routes through sanitizeStateDelta and passKey fields stay bounded', () => {
  const hugeTwist = 'x'.repeat(5000);
  const raw = `The lantern flickers along the wet stone alley.\n\n{"location":"Shadow Alley","mood":"tense","xp":999999,"enemyDamage":99999,"gold":9999999,"twist":"${hugeTwist}","choices":[{"label":"A","command":"a"},{"label":"B","command":"b"},{"label":"C","command":"c"},{"label":"D","command":"d"},{"label":"E","command":"e"}]}`;
  const { prose, updates } = parseStateBlock(raw);
  assert.ok(prose.includes('wet stone alley'));
  assert.equal(updates.find(u => u.type === 'MOOD')?.value, 'tense');
  const xpU = updates.find(u => u.type === 'XP');
  assert.ok(xpU && xpU.amount <= 500, `XP not clamped: ${xpU?.amount}`);
  const dmgU = updates.find(u => u.type === 'ENEMY_DAMAGE');
  assert.ok(dmgU && dmgU.amount <= 200, `Enemy damage not clamped: ${dmgU?.amount}`);
  const goldU = updates.find(u => u.type === 'RESOURCE' && u.name === 'gold');
  assert.ok(goldU && goldU.delta <= 500, `Gold not clamped: ${goldU?.delta}`);
  const twistU = updates.find(u => u.type === 'TWIST');
  assert.ok(twistU && twistU.description.length <= 240, `Twist not bounded: ${twistU?.description?.length}`);
  const choicesU = updates.find(u => u.type === 'CHOICES');
  assert.ok(choicesU && choicesU.choices.length <= 4, `Choices not bounded: ${choicesU?.choices?.length}`);

  const dirty = JSON.parse('{"__proto__":{"polluted":true},"loot":{"rarity":"mythic","gold":9999,"item":"Shard"},"legacy":{"deep":{"a":{"b":1}},"name":"Shard"}}');
  const clean = sanitizeStateDelta(dirty);
  assert.equal(({}).polluted, undefined);
  assert.equal(clean.loot.gold, 500);
  assert.equal(clean.loot.rarity, 'common');
  assert.ok(clean.legacy && clean.legacy.name === 'Shard' && !clean.legacy.deep?.a);
});

// 12. Economy + Rift Exchange Non-Arbitrage Invariant
await check('Shop buy/haggle/sell and gp<->cr exchange prevent floating-point truncation & arbitrage', () => {
  assert.equal(goldToCredits(100, 1.15), 115, '100 * 1.15 float precision must yield 115 not 114');
  for (const rate of [0.55, 0.85, 1.0, 1.15, 1.25, 1.45, 1.9]) {
    for (const gp of [1, 5, 10, 27, 100, 250]) {
      const cr = goldToCredits(gp, rate);
      const back = creditsToGold(cr, rate);
      assert.ok(back <= gp, `Rift exchange arbitrage at gp=${gp}, rate=${rate}: ${gp} -> ${cr} -> ${back}`);
    }
  }
  const sampleItem = { name: 'Rift Plasma Coil', basePrice: 1000, tags: ['scifi', 'tech'], price: 1000 };
  for (const cha of [8, 10, 14, 18, 22]) {
    const buy = getBuyPrice(sampleItem, { cha, hagglePenalty: 0.70 });
    const sell = getSellPrice(sampleItem, { cha, location: 'Vespera Port' });
    assert.ok(buy >= sell, `Single/cross-realm buy<sell arbitrage at cha=${cha}: buy=${buy} sell=${sell}`);
  }
});

// 13. White Check Inference Nouns & Skill-Specific Curses
await check('inferCheck covers White Check skill nouns & animal_handling priority, and curses enforce skill specificity', () => {
  assert.equal(inferCheck('Press the envoy with persuasion')?.skill, 'persuasion');
  assert.equal(inferCheck('Use deception to pass the guard')?.skill, 'deception');
  assert.equal(inferCheck('Try intimidation on the thug')?.skill, 'intimidation');
  assert.equal(inferCheck('Use animal_handling on the pack hound')?.skill, 'animal_handling');
  assert.equal(inferCheck('Try sleight of hand to lift the key')?.skill, 'sleight_of_hand');

  const cursedState = {
    curses: [
      { id: 'c1', active: true, effect: { kind: 'disadvantage', check: 'perception' } },
      { id: 'c2', active: true, effect: { kind: 'disadvantage' } },
    ],
  };
  assert.equal(curseForCheck(cursedState, 'stealth')?.id, 'c2');
  assert.equal(curseForCheck(cursedState, 'perception')?.id, 'c1');
});

// 14. Secret Grudge & Causal Event Visibility Gate
await check('engine_hidden / npc_private NPCs never leak via grudgeRegistry or causalEvents into prompts or RAG', () => {
  const secretState = {
    ...initialState,
    character: { name: 'Lyra', race: 'Human', class: 'Rogue', stats: { str: 10, dex: 16, con: 12, int: 12, wis: 12, cha: 14 }, hp: 20, maxHp: 20 },
    codex: {
      npcs: [
        { name: 'Agent Vesper', role: 'Assassin', visibility: 'engine_hidden', secret: 'Hides in vent' },
        { name: 'Captain Rowan', role: 'Guard', visibility: 'public' },
      ],
      locations: [],
      factions: [],
      terms: [],
    },
    grudgeRegistry: {
      'Agent Vesper': { name: 'Agent Vesper', affinity: -4, scars: ['stole seal'] },
      'Captain Rowan': { name: 'Captain Rowan', affinity: -2, scars: ['insulted gate'] },
    },
    causalEvents: [
      { id: 'ev1', subject: 'Agent Vesper', verb: 'planted', object: 'hidden bomb', turn: 2 },
      { id: 'ev2', subject: 'Captain Rowan', verb: 'patrolled', object: 'South Gate', turn: 2 },
    ],
  };
  const prompt = buildSystemPrompt(secretState.story, secretState.character, secretState);
  assert.ok(!prompt.includes('Agent Vesper'), 'engine_hidden grudge/causal leaked into system prompt');
  assert.ok(prompt.includes('Captain Rowan'));

  const ragDocs = retrieveRelevantMemories(secretState, 'Agent Vesper hidden bomb', { limit: 8 });
  const ragText = ragDocs.map(d => `${d.subject} ${d.text}`).join(' ');
  assert.ok(!ragText.includes('Agent Vesper') && !ragText.includes('hidden bomb'), 'engine_hidden leaked into RAG context');
  assert.ok(ragDocs.some(d => d.subject === 'Captain Rowan'));
});

// 15. Provider Health Probe (/slots + Ollama + Cloud API key check)
await check('checkServerStatus supports Ollama and getEngineHealthSnapshot probes /llm/slots & cloud keys', async () => {
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => {
      const s = String(url);
      if (s.includes('/v1/models')) return { ok: true, json: async () => ({ data: [{ id: 'llama3.2' }] }) };
      if (s.includes('/llm/health')) return { ok: true, json: async () => ({ loaded: true, model: 'Qwen3-30B' }) };
      if (s.includes('/llm/slots')) return { ok: true, json: async () => ([{ id: 0, n_ctx: 8192 }]) };
      if (s.includes('/comfy/queue')) return { ok: false, status: 503 };
      return { ok: false, status: 404 };
    };
    const ollamaOk = await checkServerStatus({ provider: 'ollama', baseUrl: 'http://localhost:11434' });
    assert.equal(ollamaOk.online, true);

    const qwenHealth = await getEngineHealthSnapshot({ mode: 'local', provider: 'qwen', baseUrl: '/llm/v1/chat/completions' });
    assert.equal(qwenHealth.llmOnline, true);
    assert.equal(qwenHealth.kvSlots, true);
    assert.equal(qwenHealth.llmContext, 8192);

    const missingCloudKey = await getEngineHealthSnapshot({ mode: 'cloud', provider: 'openai', apiKey: '' });
    assert.equal(missingCloudKey.llmOnline, false);
  } finally {
    globalThis.fetch = realFetch;
  }
});

// 16. blob: URL Stripping on Save/ZIP + skipHistory Portrait Hydration
await check('Save compaction and ZIP export strip stale blob: URLs when mediaHash exists, and skipHistory preserves history metadata', async () => {
  const hash = 'abcdef0123456789abcdef0123456789';
  const st = {
    ...initialState,
    characterPortrait: { url: 'blob:http://localhost/dead1', mediaHash: hash, stage: 1 },
    portraitHistory: [{ id: 'p1', turn: 2, stage: 1, label: 'Stage 1', url: 'blob:http://localhost/dead1', mediaHash: hash, at: '2026-01-01T00:00:00Z' }],
    sceneIllustrations: [{ id: 'g1', turn: 2, url: 'blob:http://localhost/dead2', mediaHash: hash }],
  };
  Store.save('bloblocal', 'slot1', st);
  const compact = Store.load('bloblocal', 'slot1');
  assert.equal(compact.characterPortrait.url, '');
  assert.equal(compact.portraitHistory[0].url, '');
  assert.equal(compact.sceneIllustrations[0].url, '');

  const bundle = await exportCampaignBundle(st, 'blobtest');
  const { campaign } = await importCampaignBundle(bundle.bytes);
  assert.equal(campaign.characterPortrait.url, '');
  assert.equal(campaign.portraitHistory[0].url, '');
  assert.equal(campaign.sceneIllustrations[0].url, '');

  const hydrated = reducer(st, {
    type: 'SET_CHARACTER_PORTRAIT',
    payload: { url: 'blob:http://localhost/fresh', mediaHash: hash, stage: 1, label: 'Stage 1', skipHistory: true },
  });
  assert.equal(hydrated.portraitHistory.length, 1);
  assert.equal(hydrated.portraitHistory[0].at, '2026-01-01T00:00:00Z');
});

// 17. Mod Pack Curse Injection + Undo/Redo Patch Timeline Consistency
await check('Mod Pack curses inject cleanly into item generation and POP_UNDO_STATE + REDO_STATE preserve patchTimeline', () => {
  try {
    const mod = validateModPack({
      id: 'curse_mod',
      name: 'Curse Test Mod',
      enabled: true,
      patches: [
        {
          op: 'add',
          target: 'curses',
          patch: {
            id: 'void_frostbite',
            name: 'Void Frostbite',
            severity: 'major',
            warning: 'Frost numbs your stride',
            effect: { kind: 'disadvantage', check: 'athletics' },
          },
        },
      ],
    });
    assert.equal(mod.ok, true);
    saveModPacks([mod.pack]);
    const merged = applyActiveModPacks({ curses: [{ id: 'base' }] }).curses;
    assert.ok(merged.some(c => c.id === 'void_frostbite'));
    const cursed = generateItem({ level: 3, rarity: 'rare', cursed: true });
    assert.ok(cursed && cursed.curse && cursed.tags.includes('cursed'));
  } finally {
    saveModPacks([]);
  }

  let st = { ...initialState, turn: 0, resources: { ...initialState.resources, gold: 50 } };
  const s0 = st;
  const s1 = { ...s0, turn: 1, resources: { ...s0.resources, gold: 80 } };
  const { forward, inverse } = computeStatePatch(s0, s1);
  st = {
    ...s1,
    patchTimeline: [{ id: 'n1', turn: 1, label: 'Turn 1', forward, inverse }],
    undoStack: [],
    redoStack: [],
  };
  const undone = reducer(st, { type: 'POP_UNDO_STATE' });
  assert.equal(undone.resources.gold, 50);
  assert.equal(undone.patchTimeline.length, 0);
  const redone = reducer(undone, { type: 'REDO_STATE' });
  assert.equal(redone.resources.gold, 80);
  assert.equal(redone.patchTimeline.length, 1);
  assert.deepEqual(applyStatePatch(s0, forward).resources.gold, 80);
});

// 18. Rift exchange calm rate consistency, 5% spread round-trip invertibility, & CHA shop discount accuracy
await check('Rift exchange baseline matches initialState (1.2), reverse quote is always valid without arbitrage, & CHA discount matches UI cap', () => {
  const started = reducer(initialState, {
    type: 'START_GAME',
    payload: {
      character: { name: 'Vera', race: 'Human', class: 'Mage', stats: { str: 8, dex: 12, con: 10, int: 16, wis: 12, cha: 14 }, hp: 20, maxHp: 20 },
      startingItems: [],
      difficulty: 'Medium',
      openWorldSeed: 4242,
    },
  });
  assert.equal(started.worldExchangeRate, 1.2);
  assert.equal(computeRiftExchangeRate(started), 1.2);
  const tickedOther = reducer(started, { type: 'ADVANCE_WORLD_CLOCK', payload: { id: 'clock_beast_moon', delta: 1 } });
  assert.equal(tickedOther.worldExchangeRate, 1.2, 'Ticking non-rift clock must keep calm baseline 1.2');

  for (const progress of [0, 1, 3, 6]) {
    for (const zone of ['', 'rift_checkpoint', 'rift_surge', 'blockaded', 'patrolled']) {
      const q = quoteRiftExchange({
        worldClocks: [{ id: 'clock_helios_rift', progress, max: 6 }],
        zoneStates: zone ? { 'Helios-9 Arcology': zone } : {},
      });
      assert.ok(q.creditsFor10Gp >= 8, `unexpected creditsFor10Gp=${q.creditsFor10Gp}`);
      const backGp = creditsToGold(q.creditsFor10Gp, q.sellRate);
      assert.ok(backGp >= 1 && backGp < 10, `round-trip gp->cr->gp invalid (${q.creditsFor10Gp} cr -> ${backGp} gp)`);
    }
  }

  assert.equal(getChaPricePct(0), 0);
  assert.equal(getChaPricePct(2), -16);
  assert.equal(getChaPricePct(5), -20);
  assert.equal(getChaPricePct(-2), 16);
  assert.equal(getChaPricePct(-5), 30);
});

// 19. Deterministic seeded PRNG across gameplay services + rollD20 object args + STORY_SHIFT + mediaHash portrait history
await check('Seeded PRNG reproduces economy, items, dice, encounters, relationships, systems, and rollD20/STORY_SHIFT work properly', () => {
  const sampleRun = (seed) => {
    const r = createSeededRng(seed);
    const shop = generateShop('Helios-9 Arcology', 'cyber_clinic', r);
    const haggle = hagglePrice(100, 3, r);
    const loot = generateLoot({ level: 4, rarity: 'rare', random: r });
    const dice = [rollSkillCheck({ character: { stats: { dex: 14 } }, skill: 'stealth', dc: 15, random: r }).total, rollExpression('2d6+3', r).total];
    const oracle = Oracle.ask('likely', r);
    const diceObj = Dice.d20(r);
    const surge = getWildSurge(r);
    const react = getProactiveReaction('Lyra', 9, 'Aurelia Crossing', () => 0.05);
    const sysLoot = rollLoot('uncommon', 2, r);
    const enc = getRandomEncounter('forest', r);
    const hints = generateHints({ sceneType: 'exploration', currentLocation: 'Aurelia Crossing', quests: { active: [] }, inventory: [], flags: {}, companions: [] }, r);
    const trap = generateTrapForArea('Crypts', 'Medium', r);
    const init = rollInitiative(['Hero', 'Goblin'], { Hero: 3, Goblin: 2 }, r);
    const price = simulatePriceFluctuation(100, 5, r);
    const facTurn = simulateFactionTurn({ name: 'Vanguard' }, [{ name: 'Vanguard' }, { name: 'Syndicate' }], r);
    const encounter = buildEncounter(3, 'forest', 1, r);
    const harvest = harvestMonster('wolf', r);
    const place = getRandomPlace({ environment: 'forest' }, r);
    const curse = getRandomCurse({}, r);
    return {
      shopKeeper: shop.shopkeeper.name,
      shopKeys: shop.items.map(i => i.key),
      haggle: haggle.finalPrice,
      lootId: loot.items[0]?.id,
      lootGold: loot.gold,
      dice,
      oracle: oracle.roll,
      diceObj: diceObj.result,
      surge,
      react,
      sysLootIds: sysLoot.map(i => i.id),
      enc,
      hints,
      trapId: trap.id,
      init,
      price,
      facTurn,
      encounterEnemies: encounter.enemies.map(e => e.name),
      harvestIds: harvest.map(h => h.id),
      placeId: place.id,
      curseId: curse.id,
    };
  };

  assert.deepEqual(sampleRun(999111), sampleRun(999111), 'Seeded gameplay services must replay identically');

  const advRoll = rollD20({ mode: 'advantage', modifier: 5, random: () => 0.45 });
  assert.equal(advRoll.mode, 'advantage');
  assert.equal(advRoll.modifier, 5);
  assert.equal(advRoll.total, advRoll.natural + 5);

  const shifted = reducer(initialState, { type: 'STORY_SHIFT', payload: { kind: 'clock_climax', text: 'Rift opened' } });
  assert.equal(shifted.storyShift.text, 'Rift opened');
  assert.equal(shifted.storyShiftCount, 1);

  const hashPortrait = reducer(initialState, {
    type: 'SET_CHARACTER_PORTRAIT',
    payload: { url: '', mediaHash: 'deadbeef1234', form: 'fox-eared adventurer', promptSignature: 'sig1' },
  });
  assert.equal(hashPortrait.portraitHistory.length, 1);
  assert.equal(hashPortrait.portraitHistory[0].mediaHash, 'deadbeef1234');
});

console.log(`\nALL ${passed} BOOST VERIFICATION CHECKS PASSED!`);
} finally {
  await vite.close();
}
