import assert from 'node:assert/strict';
import { createServer } from 'vite';

const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => (storage.has(key) ? storage.get(key) : null),
  setItem: (key, value) => { storage.set(key, String(value)); },
  removeItem: (key) => { storage.delete(key); },
};

const server = await createServer({
  root: process.cwd(),
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
});

const { reducer, initialState } = await server.ssrLoadModule('/src/context/reducer.js');
const { Store } = await server.ssrLoadModule('/src/services/storage.js');
const { buildOpenWorld } = await server.ssrLoadModule('/src/engine/world-genesis.js');
const { buildSystemPrompt, buildFrozenSystemPrefix, compressWorldState, buildMinimalPrompt, estimateTokenCount } = await server.ssrLoadModule('/src/services/ai-prompt.js');
const { buildChronicleMemory, filterVisibleSecrets } = await server.ssrLoadModule('/src/services/chronicle-memory.js');
const { parseStateBlock, stripNarrativeArtifacts } = await server.ssrLoadModule('/src/services/ai-parser.js');
const { buildActionChoices, fallbackActionChoices, isStallingChoice, isNearDuplicateChoice, analyzeStoryMomentum } = await server.ssrLoadModule('/src/services/action-choices.js');
const { sanitizeStateDelta } = await server.ssrLoadModule('/src/services/schema-gate.js');
const { STATE_DELIMITER, splitDelimitedReply, PROVIDER_CAPABILITIES } = await server.ssrLoadModule('/src/services/ai-adapters.js');
const { computeStatePatch, applyStatePatch } = await server.ssrLoadModule('/src/services/patch-undo.js');
const { createSeededRng, stableStateHash } = await server.ssrLoadModule('/src/services/prng.js');
const { storeMediaBlob, exportCampaignBundle, buildZipArchive, crc32 } = await server.ssrLoadModule('/src/services/db.js');
const { derivePositionAndEffect, getEnemyNextIntent, getBossVillainAction, resolveEnemyTurn, evaluateEnemyMorale, resolveNonLethalDefeat, resolveStrainFallout } = await server.ssrLoadModule('/src/services/tactical-open.js');
const { TRANSFORMATION_TREES, findTransformationStage, getActiveTransformationSummary, getActiveTransformationBuild, getNextStageInTree } = await server.ssrLoadModule('/src/services/transformations.js');
const { runFourInSixFactionTurns } = await server.ssrLoadModule('/src/services/factions.js');
const { getPointcrawlRoutes, rollOverloadedHazardDie, projectGraphToViewport } = await server.ssrLoadModule('/src/services/world-graph.js');
const { salvageShardYield, forgeAffixOnItem, FORGE_AFFIXES, goldToCredits, creditsToGold, getSpeciesAttitudeMarketMultiplier } = await server.ssrLoadModule('/src/services/salvage-forge.js');
const { maxGambitSlotsForRank, evaluateCompanionGambit, executeCompanionGambit, advanceSimAdventurers } = await server.ssrLoadModule('/src/services/companions.js');
const { buildPrintableChronicleHtml } = await server.ssrLoadModule('/src/services/chronicle-export.js');
const { buildMinimalPngBytes, buildCharacterCardV3Payload, writeCharacterCardPng, readCharacterCardPng, cardToSimAdventurer } = await server.ssrLoadModule('/src/services/card-interop.js');
const { validateModPack, applyJsonPatchPack } = await server.ssrLoadModule('/src/services/mod-loader.js');
const { scanProseSlop, buildSlopFeedback, TIER1_SLOP_PHRASES } = await server.ssrLoadModule('/src/services/slop-guard.js');
const { retrieveRelevantMemories, buildMemoryDocuments } = await server.ssrLoadModule('/src/services/rag-index.js');
const { resolveAutoAmbient } = await server.ssrLoadModule('/src/services/ambient.js');
const { getRestOptions } = await server.ssrLoadModule('/src/services/rest-rules.js');
const { rollDirectorEvent } = await server.ssrLoadModule('/src/engine/director.js');
const { narrateStreamWithRetry, narrateStream, buildTurnPrompt, readNarration, resolveTurnSampling } = await server.ssrLoadModule('/src/services/ai-narrate.js');
const { buildChatBody, getConfig, setNarratorPrefs, requestRuleTip, reviewInventory } = await server.ssrLoadModule('/src/services/ai-config.js');
const { buildNovaFurryWorkflow, buildNovaFurryNegativePrompt, buildWorldMapWorkflow, COMFY_QUALITY_PRESETS } = await server.ssrLoadModule('/src/services/comfyui.js');
const { detectCharacterForm, detectAcquiredGold } = await server.ssrLoadModule('/src/services/narrative-parser.js');
const { generateShopMagic } = await server.ssrLoadModule('/src/services/item-generator.js');
const { getMonster } = await server.ssrLoadModule('/src/services/systems.js');
const { createZoneChemistryState, applyZoneChemistry, tickZoneChemistry, summarizeZoneChemistry } = await server.ssrLoadModule('/src/services/zone-chemistry.js');
const { createAnatomyGraph, applyAnatomyMutation, computeAveragedLimbAc, compileAnatomyBooruTags } = await server.ssrLoadModule('/src/services/anatomy-graph.js');
const { createSocialDuel, resolveSocialExchange, getSignatureTraits, getPracticeAffordances } = await server.ssrLoadModule('/src/services/social-duel.js');
const { buildActionSpec, interpretFreeTextIntent } = await server.ssrLoadModule('/src/services/action-spec.js');
const { prepareTurnDraft, commitTurnDraft, claimEligibleReward, buildStructuredRecap, buildSpellPreEvents, buildLocalFallbackReply } = await server.ssrLoadModule('/src/engine/turn-engine.js');
const { buildDawnEvents } = await server.ssrLoadModule('/src/engine/dawn.js');
const { buildDockClerkOpeningReply, resolveDockClerkGuidedTurn, getClassCylinderClue, DOCK_CLERK_BOUNTY_ID } = await server.ssrLoadModule('/src/engine/dock-clerk-adventure.js');
const {
  characterPortraitSignature,
  generateCharacterPortraitPrompt,
  generateSceneImagePrompt,
  currentScenePrompt,
  proseToBooruTags,
  inferSpeciesTexture,
  extractFeralColorCues,
  sanitizeGmImageTags,
  finalizePromptTags,
  buildDuoSubjectConditioning,
  applyComfyPreset,
  getComfySettings,
} = await server.ssrLoadModule('/src/services/media.js');
const {
  detectPromptFamily,
  detectPredictionType,
  checkLoraCompatibility,
  adaptPromptForFamily,
  isFullFeralForm,
  resolveRenderMode,
  resolveRenderProfile,
  pickNextBatchedJob,
  setModeOverride,
  resetModeOverrides,
} = await server.ssrLoadModule('/src/services/render-profiles.js');
const { castSpell, canCastSpell } = await server.ssrLoadModule('/src/services/spellbook.js');

const clone = (value) => JSON.parse(JSON.stringify(value));
const rng = createSeededRng(90210);
const pick = (list) => list[Math.floor(rng() * list.length)];
const randInt = (min, max) => min + Math.floor(rng() * (max - min + 1));
const base = () => {
  const state = clone(initialState);
  state.character = { ...state.character, name: 'Talia', class: 'Warrior', race: 'Human', hp: 30, maxHp: 30, stats: { str: 14, dex: 16, con: 14, int: 10, wis: 12, cha: 10 } };
  state.story = { id: 'evo_test', title: 'Evolution Test', startPrompt: 'A living world.', seed: { villain: 'The Hollow Regent', faction: 'Silver Concord', artifact: 'Sunwell Crown', secret: 'the crown remembers' } };
  state.inventory = [];
  state.equipment = {};
  state.attunedItems = [];
  state.quarters = [];
  state.currentLocation = 'Aurelia Crossing';
  state.locationEnvironment = 'town';
  state.worldGraph = buildOpenWorld(4242).worldGraph;
  state.worldClocks = buildOpenWorld(4242).worldClocks;
  state.factions = buildOpenWorld(4242).factions;
  return state;
};

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

const PASSIVE_LEGACY = [
  'Look more closely at the scene',
  'Look again at Aurelia Crossing',
  'Study the signs around Aurelia Crossing',
  'Move carefully through Aurelia Crossing',
  'Read the nearest person’s intent',
  'Ask a direct question about what is happening',
  'Search for something out of place',
  'Sense for a magical trace',
  'Take stock of the situation',
  'Watch and wait',
  'Reconsider what you were told',
];

test('every legacy passive choice is classified as stalling', () => {
  for (const text of PASSIVE_LEGACY) {
    assert.equal(isStallingChoice(text), true, `not classified as stalling: ${text}`);
  }
  assert.equal(isStallingChoice('Search the reeds for the missing oar'), false);
  assert.equal(isStallingChoice('Force the tide gate and cross'), false);
});

test('action choices satisfy invariants under randomized state fuzzing', () => {
  const locations = ['Aurelia Crossing', 'Whispering Timberline', 'Hollowbone Crypts', 'Vespera Port', 'Helios-9 Arcology', 'Unknown'];
  const narratives = [
    'A hooded ferryman waits beside a broken lantern while rain needles the pier.',
    'The tomb door stands sealed with a rune that hums in time with your heartbeat.',
    'A fox-eared courier slides a cracked chrome cylinder across the market counter.',
    'Blood marks the trail leading toward an unmarked shrine in the cedar wilds.',
  ];
  for (let i = 0; i < 120; i += 1) {
    const state = {
      ...base(),
      turn: i,
      locationEnvironment: pick(['town', 'world', 'cave', 'scifi']),
      currentLocation: pick(locations),
      sceneType: pick(['exploration', 'combat', 'dialogue', 'downtime']),
      quests: { active: rng() < 0.5 ? [{ title: `Recover the ${pick(['Bell', 'Crown', 'Shard', 'Ledger'])}` }] : [], completed: [], failed: [] },
      character: { ...base().character, hp: rng() < 0.2 ? 4 : 30 },
      inventory: rng() < 0.5 ? [{ name: 'Moon Charm', identified: true }] : [],
      codex: { npcs: rng() < 0.5 ? [{ name: 'Mara', description: 'A ferryman' }] : [], locations: [], factions: [], terms: [] },
      actionChoices: rng() < 0.5
        ? [
          { label: 'Inspect the lantern', command: 'inspect the cracked lantern', check: 'investigation' },
          { label: 'Question the ferryman', command: 'ask the ferryman about the bell', check: 'insight' },
          { label: 'Slip onto the boat', command: 'slip onto the moored boat', check: 'stealth' },
        ]
        : [],
    };
    const narrative = pick(narratives);
    const fallback = fallbackActionChoices(state, narrative, state.actionChoices);
    assert.equal(fallback.length, 3, `fallback count at iteration ${i}`);
    assert.equal(new Set(fallback.map(c => c.command)).size, 3);
    assert.equal(new Set(fallback.map(c => c.check)).size, 3);
    for (const choice of fallback) {
      assert.ok(choice.label && choice.command);
      assert.equal(isStallingChoice(choice.command), false);
      assert.equal(isStallingChoice(choice.label), false);
      for (const prev of state.actionChoices) {
        assert.equal(isNearDuplicateChoice(choice.command, prev.command), false);
      }
    }

    const raw = [
      { label: 'Look around', command: 'look around', check: 'perception' },
      { label: 'Ask the ferryman about the bell', command: 'ask the ferryman about the bell', check: 'insight' },
      { label: 'Look around again', command: 'look around again', check: 'insight' },
      { label: 'Search the reeds', command: 'search the reeds for the missing oar', check: 'investigation' },
      { label: 'Cross the pier', command: 'cross the pier before the tide turns', check: 'athletics' },
      { label: 'Question the ferryman', command: 'question the ferryman about the drowned bell', check: 'persuasion' },
    ];
    const built = buildActionChoices(raw, state, narrative);
    assert.equal(built.length, 3, `built count at iteration ${i}`);
    assert.equal(new Set(built.map(c => c.command)).size, 3);
    assert.equal(new Set(built.map(c => c.check)).size, 3);
    built.forEach(choice => assert.equal(isStallingChoice(choice.command), false));
  }
});

test('schema gate survives hostile deltas and bounds pass-through payloads', () => {
  const allowedWeather = ['clear', 'rain', 'storm', 'fog', 'snow', 'overcast'];
  const hostile = {
    location: 'X'.repeat(10000),
    weather: 'acid_rain',
    timeOfDay: null,
    sceneType: 'dream',
    act: 999,
    choices: Array.from({ length: 20 }, (_, i) => ({ label: 'C'.repeat(1000), command: 'D'.repeat(5000), check: i % 2 ? 'x'.repeat(500) : null })),
    xp: Infinity,
    enemyDamage: -10,
    sparkDelta: 100,
    dreadDelta: NaN,
    rumors: Array.from({ length: 20 }, () => ({ name: 'R'.repeat(1000), summary: 'S'.repeat(5000), environment: 'junk' })),
    clock: { id: 'K'.repeat(500), delta: 100 },
    quests: Array.from({ length: 20 }, () => ({ title: 'Q'.repeat(1000), status: 'weird', detail: 'D'.repeat(5000) })),
    flags: Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`flag_${i}`, 'V'.repeat(5000)])),
    items: Array.from({ length: 200 }, () => ({ name: 'I'.repeat(1000), description: 'D'.repeat(5000) })),
    companions: Array.from({ length: 200 }, () => ({ name: 'C'.repeat(1000), bond: 9999 })),
    __proto__: { polluted: true },
    extra: { huge: 'Z'.repeat(100000) },
  };
  const clean = sanitizeStateDelta(hostile);
  assert.ok(clean !== hostile);
  assert.ok(clean.weather === undefined || allowedWeather.includes(clean.weather));
  assert.ok(clean.act >= 1 && clean.act <= 3);
  assert.ok(clean.choices.length <= 4);
  for (const c of clean.choices) {
    assert.ok(c.label.length <= 72 && c.command.length <= 160 && c.check.length <= 32);
  }
  assert.ok(clean.xp === undefined || clean.xp <= 500);
  assert.ok(clean.rumors.length <= 3);
  assert.ok(clean.clock.delta >= 1 && clean.clock.delta <= 3);
  assert.ok(clean.quests.length <= 3);
  const serialized = JSON.stringify(clean);
  assert.ok(serialized.length < 30000, `sanitized delta is still huge: ${serialized.length}`);
  assert.equal({}.polluted, undefined);
  assert.equal(clean.extra, undefined);

  for (let i = 0; i < 300; i += 1) {
    const random = {
      location: rng() < 0.5 ? 'x'.repeat(randInt(0, 50)) : randInt(-5, 99),
      choices: rng() < 0.5 ? 'nope' : [{ label: pick([null, '', 'A', 'B'.repeat(100)]), command: pick([undefined, 'C', 'D'.repeat(200)]) }],
      xp: pick([NaN, Infinity, -1, 0, 10, 10000]),
      strain: { track: pick(['body', 'mind', 'hex', 'standing', 'junk']), delta: randInt(-20, 20) },
      npcs: [{ name: 123 }, null, { name: 'Ok', description: 'Fine' }],
    };
    const result = sanitizeStateDelta(random);
    assert.ok(result && typeof result === 'object');
    assert.ok(JSON.stringify(result).length < 30000);
  }
});

test('parser and streaming stripper survive fuzzed and malformed replies', () => {
  for (let i = 0; i < 200; i += 1) {
    const chars = 'abc {}[]"`<>:\\n\t-—' + JSON.stringify({ location: 'Test', choices: [] });
    const text = Array.from({ length: randInt(0, 120) }, () => chars[Math.floor(rng() * chars.length)]).join('');
    const parsed = parseStateBlock(text);
    assert.equal(typeof parsed.prose, 'string');
    assert.ok(Array.isArray(parsed.updates));
    const stripped = stripNarrativeArtifacts(text);
    assert.equal(stripped.includes(STATE_DELIMITER), false);
    assert.equal(/```\s*json/i.test(stripped.slice(-20)), false);
  }

  const deltaReply = `The gate shudders open.\n${STATE_DELIMITER}\n{"location":"Outer Docks","choices":[{"label":"Step through","command":"step through the gate","check":"athletics"}],"xp":12}`;
  const parsedDelta = parseStateBlock(deltaReply);
  assert.equal(parsedDelta.prose, 'The gate shudders open.');
  assert.ok(parsedDelta.updates.some(u => u.type === 'LOCATION' && u.value === 'Outer Docks'));
  assert.ok(parsedDelta.updates.some(u => u.type === 'XP' && u.amount === 12));
  assert.ok(parsedDelta.updates.some(u => u.type === 'CHOICES' && u.choices.length === 1));

  const partial = stripNarrativeArtifacts(`Story prose here\n<<<ARCANE_STATE`);
  assert.equal(partial, 'Story prose here');
  const split = splitDelimitedReply(`Prose one\n${STATE_DELIMITER}\n{"xp":5}\n${STATE_DELIMITER}\n{"xp":9}`);
  assert.equal(split.hasDelimiter, true);
  assert.equal(split.prose, 'Prose one');
  assert.equal(split.deltaRaw.includes('{"xp":5}'), true);
  assert.equal(splitDelimitedReply('no delimiter').hasDelimiter, false);
});

test('prompt visibility gate never leaks hidden tokens and cache prefix stays frozen', () => {
  const state = base();
  state.curses = [
    { id: 'curse_hidden', name: 'Nameless Dread', description: 'HIDDEN_CURSE_DESC_TOKEN', warning: 'cold air follows you', revealed: false, removed: false, effect: { kind: 'disadvantage', ability: 'wis' } },
  ];
  state.inventory = [
    { id: 'relic', name: 'HIDDEN_RELIC_NAME_TOKEN', identified: false, category: 'artifact', description: 'HIDDEN_RELIC_DESC_TOKEN', equipped: false },
  ];
  state.equipment = { mainhand: { id: 'relic2', name: 'HIDDEN_EQUIPPED_NAME_TOKEN', identified: false, category: 'weapon' } };
  state.codex = { npcs: [{ name: 'HIDDEN_NPC_NAME_TOKEN', description: 'HIDDEN_NPC_DESC_TOKEN' }, { name: 'Mara the Ferryman', description: 'A visible ally' }], locations: [], factions: [], terms: [] };
  state.visibilityTags = { curses: {}, npcs: { HIDDEN_NPC_NAME_TOKEN: 'engine_hidden', 'Mara the Ferryman': 'public' }, rules: {} };
  state.npcMemory = {
    HIDDEN_NPC_NAME_TOKEN: { relationship: 0, lastMet: 2, knowledgeAbout: ['HIDDEN_NPC_FACT_TOKEN'] },
    'Mara the Ferryman': { relationship: 2, lastMet: 2, knowledgeAbout: ['Knows the tide schedule'] },
  };
  state.causalEvents = [
    { id: 'evt_hidden', subject: 'HIDDEN_EVENT_SUBJECT_TOKEN', verb: 'did', object: 'HIDDEN_EVENT_OBJECT_TOKEN', location: 'Aurelia Crossing', turn: 1, visibility: 'engine_hidden' },
    { id: 'evt_public', subject: 'Visible Event', verb: 'happened', object: 'publicly', location: 'Aurelia Crossing', turn: 1, visibility: 'public' },
  ];
  const character = state.character;
  const prompt = buildSystemPrompt(state.story, character, state);
  const minimal = buildMinimalPrompt(state, 'look around');
  const memory = buildChronicleMemory(state, 'ferryman tide');
  const world = compressWorldState(state);
  const combined = `${prompt}\n${minimal}\n${memory}\n${world}`;
  for (const token of [
    'HIDDEN_CURSE_DESC_TOKEN', 'HIDDEN_RELIC_NAME_TOKEN', 'HIDDEN_RELIC_DESC_TOKEN',
    'HIDDEN_EQUIPPED_NAME_TOKEN', 'HIDDEN_NPC_NAME_TOKEN', 'HIDDEN_NPC_DESC_TOKEN',
    'HIDDEN_NPC_FACT_TOKEN', 'HIDDEN_EVENT_SUBJECT_TOKEN', 'HIDDEN_EVENT_OBJECT_TOKEN',
  ]) {
    assert.equal(combined.includes(token), false, `hidden token leaked to prompt: ${token}`);
  }
  assert.equal(filterVisibleSecrets(state).includes('HIDDEN_NPC_NAME_TOKEN'), true);
  assert.ok(world.includes('Mara the Ferryman'), 'visible NPC was filtered out of world state');

  const prefixA = buildFrozenSystemPrefix(state.story, character, state);
  const changed = {
    ...state,
    currentLocation: 'Helios-9 Arcology',
    timeOfDay: 'night',
    weather: 'storm',
    turn: 77,
    resources: { gold: 999, rations: 1, torches: 0, ammo: 0, components: 9 },
    character: { ...character, hp: 3, maxHp: 30, form: 'red fox', formDescription: 'small fox' },
    conditions: [{ name: 'poisoned', duration: 3 }],
  };
  const prefixB = buildFrozenSystemPrefix(changed.story, changed.character, changed);
  assert.equal(prefixA, prefixB, 'frozen prefix changed with volatile state');
  assert.ok(prompt.includes('ANTI-SLOP CRAFT & PROSE DISCIPLINE'));
  assert.ok(prompt.includes(STATE_DELIMITER));
  assert.ok(estimateTokenCount(prompt) < 9000, 'prompt abnormally large');
});

test('v8 storage round-trips evolution state, compacts media, and is idempotent', async () => {
  const state = base();
  state.rngSeed = 987654;
  state.chaosFactor = 8;
  state.adaptationFactor = 1.4;
  state.fate = { spark: 2, dread: 3 };
  state.strain = { body: 2, mind: 1, hex: 0, standing: 4 };
  state.fallout = [{ id: 'f1', tier: 'Minor', name: 'Bruised Ribs' }];
  state.restsSinceLong = 2;
  state.guildRank = 'Silver';
  state.guildPoints = 12;
  state.shards = { iron: 5, arcane: 4, hex: 3, nanite: 2 };
  state.safehouse = { owned: true, level: 1, upgrades: ['forge'] };
  state.simAdventurers = [{ name: 'Bram', preset: 'vanguard' }];
  state.grudgeRegistry = { 'Pale Curate': { affinity: -4, scars: ['burned_by_fire'] } };
  state.causalEvents = [{ id: 'c1', subject: 'Hero', verb: 'broke', object: 'seal', turn: 2, visibility: 'public' }];
  state.vows = [{ id: 'v1', title: 'Clear the Crypts', progress: 3, max: 10 }];
  state.whiteChecks = { crypt_gate: { mods: 1 } };
  state.portraitHistory = [{ stage: 2, form: 'half-fox beastfolk' }];
  state.zoneStates = { 'Vespera Port': 'blockaded' };
  state.unlockedSystems = { guild: true, tactics: true, factions: true, safehouse: true };
  state.credits = 44;
  state.epiphanies = [{ name: 'Foxfire', note: '+2 AC' }];
  state.slopStats = { turnsScanned: 3, totalHits: 2, lastIssues: ['cliche:delve'] };
  state.recentChoiceHistory = [{ label: 'Cross the pier', command: 'cross the pier', check: 'athletics' }];
  state.characterPortrait = {
    url: `data:image/png;base64,${'A'.repeat(600000)}`,
    mediaHash: 'abc123',
    promptSignature: 'sig',
    form: 'red fox',
  };
  state.sceneIllustrations = [{
    id: 'img1',
    url: `data:image/png;base64,${'B'.repeat(600000)}`,
    mediaHash: 'def456',
    prompt: 'scene',
    location: 'Aurelia Crossing',
    turn: 2,
  }];

  const packed = Store._pack(state);
  assert.equal(packed.version, 8);
  Store.save('EvolutionTest', '1', state);
  const rawLocal = storage.get(Store.key('EvolutionTest')) || '';
  assert.ok(rawLocal.length < 50000, `localStorage save kept media payload: ${rawLocal.length} bytes`);
  assert.equal(rawLocal.includes('AAAAAAAA'), false);
  const loaded = Store.load('EvolutionTest', '1');
  assert.ok(loaded.characterPortrait.mediaHash === 'abc123');
  assert.ok(loaded.sceneIllustrations[0].mediaHash === 'def456');

  await Store.saveAsync('EvolutionTest', 'async', state);
  const asyncLoaded = await Store.loadAsync('EvolutionTest', 'async');
  assert.equal(asyncLoaded.rngSeed, 987654);
  assert.equal(asyncLoaded.restsSinceLong, 2);
  assert.equal(asyncLoaded.guildRank, 'Silver');
  assert.deepEqual(asyncLoaded.safehouse, state.safehouse);
  assert.deepEqual(asyncLoaded.visibilityTags, { curses: {}, npcs: {}, rules: {} });
  assert.deepEqual(asyncLoaded.slopStats, state.slopStats);

  const restored = Store.restore(loaded, []);
  for (const field of ['rngSeed', 'chaosFactor', 'adaptationFactor', 'fate', 'strain', 'fallout', 'restsSinceLong', 'guildRank', 'guildPoints', 'shards', 'safehouse', 'simAdventurers', 'grudgeRegistry', 'causalEvents', 'vows', 'whiteChecks', 'portraitHistory', 'zoneStates', 'unlockedSystems', 'credits', 'epiphanies', 'slopStats', 'recentChoiceHistory']) {
    assert.deepEqual(restored[field], clone(state[field]), `field not restored: ${field}`);
  }

  const legacy = { version: 5, character: state.character, history: [], currentLocation: 'Aurelia Crossing', inventory: [], codex: { locations: [] } };
  const migratedOnce = Store.migrate(clone(legacy));
  const migratedTwice = Store.migrate(clone(migratedOnce));
  assert.equal(migratedOnce.version, 8);
  assert.equal(stableStateHash(migratedOnce), stableStateHash(migratedTwice), 'migration is not idempotent');
});

test('IndexedDB zip bundle includes media and validates CRC/signatures', async () => {
  const png = buildMinimalPngBytes();
  const blob = new Blob([png], { type: 'image/png' });
  const hash = await storeMediaBlob(blob, { kind: 'portrait', maxEdge: 64 });
  assert.ok(hash);
  const state = { ...base(), characterPortrait: { mediaHash: hash, url: '' }, sceneIllustrations: [] };
  const bundle = await exportCampaignBundle(state, 'Tester', 'auto');
  assert.ok(bundle.filename.endsWith('.arcane.zip'));
  assert.equal(bundle.bytes[0], 0x50);
  assert.equal(bundle.bytes[1], 0x4b);
  const text = Buffer.from(bundle.bytes).toString('latin1');
  assert.ok(text.includes('campaign.json'));
  assert.ok(text.includes(`media/${hash}.webp`) || text.includes(`media/${hash}`));

  const files = [
    { name: 'a.txt', data: 'hello' },
    { name: 'b.bin', data: new Uint8Array([1, 2, 3, 255]) },
  ];
  const zip = buildZipArchive(files);
  assert.equal(zip[0], 0x50);
  assert.equal(zip[1], 0x4b);
  const eocdOffset = zip.length - 22;
  assert.equal(new DataView(zip.buffer).getUint32(eocdOffset, true), 0x06054b50);
  assert.equal(new DataView(zip.buffer).getUint16(eocdOffset + 10, true), files.length);
  assert.ok(crc32(new Uint8Array([1, 2, 3])) > 0);
});

test('all legacy save versions 0-7 migrate to v8 idempotently', () => {
  const required = [
    'rngSeed', 'chaosFactor', 'adaptationFactor', 'fate', 'strain', 'fallout', 'restsSinceLong', 'guildRank',
    'guildPoints', 'shards', 'safehouse', 'simAdventurers', 'grudgeRegistry', 'causalEvents', 'patchTimeline',
    'timelineBranches', 'activeBranchId', 'vows', 'whiteChecks', 'portraitHistory', 'zoneStates',
    'worldExchangeRate', 'unlockedSystems', 'credits', 'epiphanies', 'visibilityTags', 'slopStats',
  ];
  for (let version = 0; version <= 7; version += 1) {
    const legacy = {
      version,
      storyId: 'legacy',
      character: { name: 'Old Hero', class: 'Ranger', race: 'Elf', hp: 20, maxHp: 22, stats: { str: 10, dex: 14, con: 12, int: 10, wis: 12, cha: 10 } },
      history: [{ type: 'narration', text: 'Old roads.' }],
      inventory: [],
      codex: { locations: [{ name: 'Aurelia Crossing', description: 'Home.' }], npcs: [], factions: [], terms: [] },
      currentLocation: 'Aurelia Crossing',
      factions: [],
      curses: [],
      attunedItems: [],
      diceHistory: [],
      buffs: [],
    };
    const migrated = Store.migrate(clone(legacy));
    assert.equal(migrated.version, 8, `version ${version} did not reach v8`);
    assert.ok(migrated.worldGraph?.nodes?.['Aurelia Crossing']);
    assert.ok(migrated.worldClocks.length >= 3);
    for (const field of required) {
      assert.notEqual(migrated[field], undefined, `v${version} migration missing ${field}`);
    }
    const twice = Store.migrate(clone(migrated));
    assert.equal(stableStateHash(migrated), stableStateHash(twice), `migration not idempotent from v${version}`);
    const restored = Store.restore(clone(migrated), []);
    assert.equal(restored.rngSeed, migrated.rngSeed);
    assert.deepEqual(restored.visibilityTags, migrated.visibilityTags);
    assert.deepEqual(restored.slopStats, migrated.slopStats);
  }
});

test('director and living world survive 150 randomized campaign turns', () => {
  const world = buildOpenWorld(2027);
  const locations = Object.keys(world.worldGraph.nodes);
  const actions = [
    'inspect the shrine', 'travel to Whispering Timberline', 'question the ferryman',
    'look around the market', 'attack the ambusher', 'rest at the inn', 'search the reeds',
  ];
  const directorRng = createSeededRng(777);
  let state = {
    ...base(),
    level: 5,
    currentLocation: 'Aurelia Crossing',
    locationEnvironment: 'town',
    worldGraph: world.worldGraph,
    worldClocks: world.worldClocks,
    factions: world.factions,
  };
  for (let turn = 0; turn < 150; turn += 1) {
    const loc = pick(locations);
    state = {
      ...state,
      turn,
      currentLocation: loc,
      locationEnvironment: world.worldGraph.nodes[loc]?.environment || 'world',
      chaosFactor: randInt(1, 9),
      adaptationFactor: 0.7 + rng() * 0.8,
      character: { ...state.character, hp: randInt(5, 30) },
    };
    const event = rollDirectorEvent(state, pick(actions), directorRng);
    if (!event) continue;
    assert.ok(typeof event.brief === 'string' && event.brief.length > 10, `bad director brief at turn ${turn}`);
    if (event.spawnCombat) {
      const combat = event.spawnCombat;
      assert.equal(combat.active, true);
      assert.equal(combat.openCreative, true);
      assert.ok(combat.enemies.length >= 1);
      assert.ok(combat.enemies[0].hp > 0 && combat.enemies[0].maxHp >= combat.enemies[0].hp);
      assert.ok(combat.threatTrait?.stages?.length >= 2);
    }
    if (event.revealNode) assert.ok(world.worldGraph.nodes[event.revealNode], 'director revealed unknown node');
    if (event.clockId) assert.ok(state.worldClocks.some(c => c.id === event.clockId));
  }
});

test('evolution reducer clamps currencies, strain, ranks, vows, and discoveries', () => {
  let s = clone(initialState);
  s = reducer(s, { type: 'ADJUST_SPARK', payload: 99 });
  assert.equal(s.fate.spark, 3);
  s = reducer(s, { type: 'ADJUST_SPARK', payload: -99 });
  assert.equal(s.fate.spark, 0);
  s = reducer(s, { type: 'ADJUST_DREAD', payload: 99 });
  assert.equal(s.fate.dread, 5);
  s = reducer(s, { type: 'ADJUST_DREAD', payload: -99 });
  assert.equal(s.fate.dread, 0);

  s = reducer(s, { type: 'ADJUST_STRAIN', payload: { track: 'body', delta: 99 } });
  assert.equal(s.strain.body, 6);
  s = reducer(s, { type: 'ADJUST_STRAIN', payload: { track: 'mind', delta: -99 } });
  assert.equal(s.strain.mind, 0);
  const beforeInvalid = s;
  s = reducer(s, { type: 'ADJUST_STRAIN', payload: { track: 'bogus', delta: 2 } });
  assert.equal(s, beforeInvalid, 'invalid strain track mutated state');

  s = reducer(s, { type: 'ADJUST_SHARDS', payload: { type: 'iron', delta: 5 } });
  s = reducer(s, { type: 'ADJUST_SHARDS', payload: { type: 'iron', delta: -99 } });
  assert.equal(s.shards.iron, 0);
  s = reducer(s, { type: 'ADJUST_CREDITS', payload: 12.6 });
  assert.equal(s.credits, 13);
  s = reducer(s, { type: 'ADJUST_CREDITS', payload: -99 });
  assert.equal(s.credits, 0);
  s = reducer(s, { type: 'SET_RESTS_SINCE_LONG', payload: -5 });
  assert.equal(s.restsSinceLong, 0);
  s = reducer(s, { type: 'SET_RESTS_SINCE_LONG', payload: 2 });
  assert.equal(s.restsSinceLong, 2);

  s = reducer(s, { type: 'ADD_GUILD_POINTS', payload: 5 });
  assert.equal(s.guildRank, 'Copper');
  s = reducer(s, { type: 'ADD_GUILD_POINTS', payload: 24 });
  assert.equal(s.guildRank, 'Silver');
  s = reducer(s, { type: 'ADD_GUILD_POINTS', payload: 40 });
  assert.equal(s.guildRank, 'Gold');
  s = reducer(s, { type: 'ADD_GUILD_POINTS', payload: 30 });
  assert.equal(s.guildRank, 'Mithril');
  s = reducer(s, { type: 'ADD_GUILD_POINTS', payload: 60 });
  assert.equal(s.guildRank, 'Adamantite');

  s = reducer(s, { type: 'ADD_EPIPHANY', payload: { name: 'A', note: '1' } });
  s = reducer(s, { type: 'ADD_EPIPHANY', payload: { name: 'B', note: '2' } });
  s = reducer(s, { type: 'ADD_EPIPHANY', payload: { name: 'C', note: '3' } });
  s = reducer(s, { type: 'ADD_EPIPHANY', payload: { name: 'D', note: '4' } });
  s = reducer(s, { type: 'ADD_EPIPHANY', payload: { name: 'D', note: 'dup' } });
  assert.equal(s.epiphanies.length, 3);
  assert.equal(new Set(s.epiphanies.map(e => e.name)).size, 3);
  const beforeMissing = s;
  s = reducer(s, { type: 'ADD_EPIPHANY', payload: {} });
  assert.equal(s, beforeMissing, 'empty epiphany mutated state');

  s = reducer(s, { type: 'ADD_VOW', payload: { id: 'vow_test', title: 'Clear the Crypt' } });
  assert.equal(s.vows.length, 1);
  s = reducer(s, { type: 'ADVANCE_VOW', payload: { id: 'vow_test', boxes: 99 } });
  assert.equal(s.vows[0].progress, 10);
  assert.equal(s.vows[0].completed, true);

  s = reducer(s, { type: 'SET_ZONE_STATE', payload: { location: 'Vespera Port', zoneState: 'blockaded' } });
  assert.equal(s.zoneStates['Vespera Port'], 'blockaded');
  assert.ok(Number.isFinite(s.worldExchangeRate) && s.worldExchangeRate > 0);
  s = reducer(s, { type: 'REVEAL_SECRET', payload: { category: 'npcs', id: 'HiddenNpc' } });
  assert.equal(s.visibilityTags.npcs.HiddenNpc, 'player_known');
  s = reducer(s, { type: 'UNLOCK_SYSTEM', payload: 'tactics' });
  assert.equal(s.unlockedSystems.tactics, true);
  s = reducer(s, { type: 'UPDATE_SLOP_STATS', payload: { turnsScanned: 4, totalHits: 1, lastIssues: ['cliche:delve'] } });
  assert.equal(s.slopStats.turnsScanned, 4);
  s = reducer(s, { type: 'ADD_FALLOUT', payload: { id: 'f1', name: 'Bruised Ribs', tier: 'Minor' } });
  s = reducer(s, { type: 'CLEAR_FALLOUT', payload: 'f1' });
  assert.equal(s.fallout.length, 0);
});

test('stop aborts an in-flight stream, discards partial text, and never retries', async () => {
  const savedFetch = globalThis.fetch;
  const savedProvider = localStorage.getItem('at_ai_provider');
  const savedKey = localStorage.getItem('at_ai_key_qwen');
  const savedBase = localStorage.getItem('at_ai_baseUrl_qwen');
  localStorage.setItem('at_ai_provider', 'qwen');
  localStorage.setItem('at_ai_key_qwen', 'test-key');
  localStorage.setItem('at_ai_baseUrl_qwen', 'http://mock.local/v1/chat/completions');
  const encoder = new TextEncoder();

  const mockAbortableStream = (fetchCounter) => async (_url, opts = {}) => {
    assert.equal(_url, '/api/text/openuncensored/v1/chat/completions');
    assert.equal(opts.headers.Authorization, undefined);
    assert.ok(!opts.body.includes('test-key'));
    fetchCounter.count += 1;
    let sent = false;
    const body = new ReadableStream({
      start(controller) {
        opts.signal?.addEventListener('abort', () => {
          try {
            const abortErr = Object.assign(new Error('Aborted'), { name: 'AbortError' });
            controller.error(abortErr);
          } catch { /* already closed */ }
        });
      },
      pull(controller) {
        if (sent) return;
        sent = true;
        controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"Partial narration"}}]}\n\n'));
      },
    });
    return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  };

  try {
    const wrapperCalls = { count: 0 };
    globalThis.fetch = mockAbortableStream(wrapperCalls);
    const wrapperResult = await new Promise((resolve) => {
      let chunks = 0;
      let doneCalls = 0;
      let errorMessage = '';
      let resolveChunk;
      const chunkSeen = new Promise(r => { resolveChunk = r; });
      const stream = narrateStreamWithRetry(base(), 'inspect the shrine', {
        onChunk(_chunk, fullText) {
          chunks += 1;
          if (fullText.includes('Partial narration')) resolveChunk?.();
        },
        onDone() { doneCalls += 1; },
        onError(err) { errorMessage = err?.message || String(err); },
      });
      (async () => {
        await Promise.race([chunkSeen, new Promise(r => setTimeout(r, 1500))]);
        stream.abort();
        await new Promise(r => setTimeout(r, 100));
        resolve({ chunks, doneCalls, errorMessage });
      })();
    });
    assert.equal(wrapperResult.chunks, 1);
    assert.equal(wrapperResult.doneCalls, 0, 'aborted stream called onDone and could commit partial text');
    assert.match(wrapperResult.errorMessage, /stopped by the player/i);
    assert.equal(wrapperCalls.count, 1, 'aborted stream should not retry');

    const directCalls = { count: 0 };
    globalThis.fetch = mockAbortableStream(directCalls);
    const directResult = await new Promise((resolve) => {
      let doneCalls = 0;
      let errorMessage = '';
      let resolveChunk;
      const chunkSeen = new Promise(r => { resolveChunk = r; });
      const stream = narrateStream(base(), 'inspect the shrine', {
        onChunk(_chunk, fullText) {
          if (fullText.includes('Partial narration')) resolveChunk?.();
        },
        onDone() { doneCalls += 1; },
        onError(err) { errorMessage = err?.message || String(err); },
      });
      (async () => {
        await Promise.race([chunkSeen, new Promise(r => setTimeout(r, 1500))]);
        stream.abort();
        await new Promise(r => setTimeout(r, 100));
        resolve({ doneCalls, errorMessage });
      })();
    });
    assert.equal(directResult.doneCalls, 0, 'direct abort called onDone');
    assert.match(directResult.errorMessage, /stopped by the player/i);
  } finally {
    globalThis.fetch = savedFetch;
    if (savedProvider === null) localStorage.removeItem('at_ai_provider'); else localStorage.setItem('at_ai_provider', savedProvider);
    if (savedKey === null) localStorage.removeItem('at_ai_key_qwen'); else localStorage.setItem('at_ai_key_qwen', savedKey);
    if (savedBase === null) localStorage.removeItem('at_ai_baseUrl_qwen'); else localStorage.setItem('at_ai_baseUrl_qwen', savedBase);
  }
});

test('patch undo/redo restores random nested state mutations over 150 iterations', () => {
  let current = { a: 1, nested: { x: 1, y: [1, 2] }, list: [{ id: 1 }], name: 'alpha' };
  for (let i = 0; i < 150; i += 1) {
    const next = clone(current);
    const action = randInt(0, 5);
    if (action === 0) next.a = randInt(-100, 100);
    else if (action === 1) next.nested.x = randInt(-50, 50);
    else if (action === 2) {
      if (!Array.isArray(next.nested.y)) next.nested.y = [];
      next.nested.y.push(randInt(0, 9));
    }
    else if (action === 3) next.list.push({ id: randInt(1, 999), text: 'x'.repeat(randInt(0, 20)) });
    else if (action === 4) next.name = `name_${i}`;
    else delete next.nested.y;
    const patch = computeStatePatch(current, next);
    assert.deepEqual(applyStatePatch(current, patch.forward), next, `forward patch mismatch at ${i}`);
    assert.deepEqual(applyStatePatch(next, patch.inverse), current, `inverse patch mismatch at ${i}`);
    current = next;
  }
});

test('tactical combat helpers stay bounded under fuzzed input', () => {
  const positions = new Set(['controlled', 'risky', 'desperate']);
  const effects = new Set(['limited', 'standard', 'great']);
  const tracks = ['body', 'mind', 'hex', 'standing'];
  const commands = ['sneak past the guard', 'charge the bridge', 'disengage now', 'improvise a spell', 'wait', 'exploit the crack'];
  for (let i = 0; i < 300; i += 1) {
    const state = {
      turn: i,
      level: randInt(1, 20),
      character: { hp: randInt(0, 100), maxHp: 100, stats: {} },
      combat: rng() < 0.6 ? { active: true, enemies: [{ name: 'Foe', hp: randInt(0, 50), cr: randInt(1, 12) }] } : null,
    };
    const command = pick(commands);
    const pe = derivePositionAndEffect(command, state);
    assert.ok(positions.has(pe.position), `bad position ${pe.position}`);
    assert.ok(effects.has(pe.effect), `bad effect ${pe.effect}`);
    assert.ok(pe.bargain && typeof pe.bargain === 'string');

    const intent = getEnemyNextIntent({ name: 'Foe', cr: randInt(1, 10) }, randInt(1, 9), null);
    assert.ok(intent.icon && intent.label);
    const boss = getBossVillainAction(randInt(1, 5), { name: 'Boss', cr: randInt(1, 8) });
    if (boss !== null) assert.equal(typeof boss, 'string');

    const track = pick(tracks);
    const strain = randInt(0, 8);
    const fallout = resolveStrainFallout(track, strain, () => rng());
    if (strain < 3) assert.equal(fallout, null);
    if (fallout) {
      assert.ok(['Minor', 'Moderate', 'Severe'].includes(fallout.tier));
      assert.ok(fallout.name && fallout.track === track);
      assert.ok(fallout.roll >= 1 && fallout.roll <= 10);
    }
  }
});

test('transformation trees are complete and round-trip lookup helpers', () => {
  const trees = Object.values(TRANSFORMATION_TREES);
  assert.ok(trees.length >= 4);
  for (const tree of trees) {
    assert.equal(tree.stages.length, 4, `${tree.id} stage count`);
    tree.stages.forEach((stage, index) => {
      assert.equal(stage.stage, index + 1);
      assert.ok(stage.form && stage.boon && stage.flaw);
      assert.ok(stage.denoise >= 0.3 && stage.denoise <= 0.8);
      const found = findTransformationStage(stage.form);
      assert.equal(found.tree.id, tree.id);
      const summary = getActiveTransformationSummary({ form: stage.form });
      assert.equal(summary.stage, stage.stage);
      assert.equal(summary.maxStage, 4);
      const next = getNextStageInTree(tree.id, stage.stage - 1);
      assert.equal(next.stage, stage.stage);
    });
    assert.equal(getNextStageInTree(tree.id, 4), null);
    assert.equal(getNextStageInTree('missing_tree', 0), null);
  }
  assert.equal(findTransformationStage('human'), null);
  assert.equal(getActiveTransformationSummary({ form: 'human' }), null);
});

test('faction turns, world clocks, routes, hazards, and companions stay bounded', () => {
  const world = buildOpenWorld(31415);
  let factions = clone(world.factions);
  const allowedZones = new Set(['blockaded', 'rift_surge', 'hex_bloom', 'patrolled']);
  for (let turn = 0; turn < 180; turn += 1) {
    const result = runFourInSixFactionTurns(factions, () => rng());
    assert.equal(result.factions.length, factions.length);
    for (const f of result.factions) {
      assert.ok(Number.isFinite(f.resources.gold) && f.resources.gold >= 0);
      assert.ok(Number.isFinite(f.resources.soldiers) && f.resources.soldiers >= 0);
      if (f.clock) {
        assert.ok(f.clock.progress >= 0 && f.clock.progress <= f.clock.max, `clock out of bounds: ${JSON.stringify(f.clock)}`);
      }
    }
    for (const zc of result.zoneChanges) {
      assert.ok(allowedZones.has(zc.zoneState), `unexpected zone state ${zc.zoneState}`);
      assert.ok(world.worldGraph.nodes[zc.location]);
    }
    factions = result.factions;
  }

  const nodeNames = Object.keys(world.worldGraph.nodes);
  for (let i = 0; i < 80; i += 1) {
    const from = pick(nodeNames);
    const to = pick(nodeNames);
    const routes = getPointcrawlRoutes(world.worldGraph, from, to);
    assert.ok(routes.length >= 2);
    assert.equal(new Set(routes.map(r => r.id)).size, routes.length);
    assert.equal(new Set(routes.map(r => r.risk)).size, 2);
    assert.ok(routes.some(r => r.goldCost === 0));
    assert.ok(routes.some(r => r.goldCost > 0));
  }

  for (const sample of [0, 0.16, 0.34, 0.5, 0.67, 0.84, 0.999999]) {
    const hazard = rollOverloadedHazardDie(() => sample);
    assert.ok(hazard.roll >= 1 && hazard.roll <= 6);
    assert.ok(['encounter', 'omen', 'weather', 'supply', 'patrol', 'discovery'].includes(hazard.kind));
    assert.ok(hazard.text.length > 5);
  }

  for (const rank of ['Copper', 'Iron', 'Silver', 'Gold', 'Mithril', 'Adamantite', 'UnknownRank']) {
    const slots = maxGambitSlotsForRank(rank);
    assert.ok(Number.isInteger(slots) && slots >= 2 && slots <= 5);
  }
  assert.equal(evaluateCompanionGambit(null, {}), null);
  const lowHp = { character: { hp: 5, maxHp: 100 }, guildRank: 'Silver', strain: { body: 0, mind: 0, hex: 0, standing: 0 }, combat: { round: 1 } };
  const gambit = evaluateCompanionGambit({ name: 'Mara', preset: 'healer' }, lowHp);
  assert.ok(gambit && gambit.companion === 'Mara');

  const advanced = advanceSimAdventurers(
    [{ id: 's1', name: 'Bram', level: 1, location: 'Aurelia Crossing', preset: 'vanguard', lastDeed: '' }],
    world.worldGraph,
    () => 0.1,
  );
  assert.equal(advanced.length, 1);
  assert.ok(advanced[0].lastDeed);
});

test('salvage and forging preserve anti-arbitrage and non-stacking invariants', () => {
  const rarities = ['common', 'uncommon', 'rare', 'very rare', 'legendary'];
  for (let i = 0; i < 200; i += 1) {
    const value = randInt(1, 2000);
    const item = { name: pick(['Chrome Blade', 'Fox Charm', 'Oak Shield', 'Arcane Staff']), rarity: pick(rarities), value };
    const salvage = salvageShardYield(item);
    assert.ok(salvage.count >= 1 && salvage.count <= 4);
    assert.ok(salvage.shardValueEstimate >= 0 && salvage.shardValueEstimate <= value * 0.450001);
    assert.ok(['iron', 'arcane', 'hex', 'nanite'].includes(salvage.shardType));
  }

  let item = { id: 'sword1', name: 'Ember Sword', type: 'weapon', identified: true, stats: { damage: 6 }, value: 100 };
  for (let i = 0; i < 40; i += 1) {
    const affix = pick(FORGE_AFFIXES);
    const res = forgeAffixOnItem(item, affix.id, { iron: 99, arcane: 99, hex: 99, nanite: 99 }, 99999);
    if (!res.ok) continue;
    item = res.updatedItem;
    assert.ok(item.forgedAffixes && Object.keys(item.forgedAffixes).length <= 2, 'more than one prefix/suffix stacked');
    assert.ok(item.stats.damage <= 14, `damage stacked beyond single affix: ${item.stats.damage}`);
    assert.ok(item.acBonus <= 4, `AC stacked beyond single affix: ${item.acBonus}`);
  }
  assert.equal(forgeAffixOnItem({ ...item, identified: false }, 'keen_iron', { iron: 9 }, 99).ok, false);
  assert.equal(forgeAffixOnItem(item, 'warden_plate', { iron: 0 }, 99).ok, false);
  assert.equal(forgeAffixOnItem(item, 'warden_plate', { iron: 9 }, 0).ok, false);

  for (const gp of [0, 1, 10, 12, 100, 255]) {
    const cr = goldToCredits(gp, 1.2);
    assert.ok(Number.isFinite(cr) && cr >= 0);
    const back = creditsToGold(cr, 1.2);
    assert.ok(Number.isFinite(back) && back >= 0 && back <= gp + 1);
  }
  for (const bad of [NaN, -Infinity, -50, 'abc']) {
    assert.ok(Number.isFinite(goldToCredits(bad, 1.2)));
    assert.ok(Number.isFinite(creditsToGold(bad, 1.2)));
  }
});

test('card interop round-trips safely and chronicle export escapes hostile text', () => {
  const png = buildMinimalPngBytes();
  const state = { ...base(), character: { ...base().character, name: '<script>alert(1)</script>', form: 'red fox', formDescription: 'A fox', description: '<img src=x onerror=alert(1)>' } };
  const payload = buildCharacterCardV3Payload(state);
  assert.equal(payload.spec, 'chara_card_v3');
  assert.equal(payload.data.name, state.character.name);
  const out = writeCharacterCardPng(png, payload);
  assert.ok(out.length > png.length);
  const read = readCharacterCardPng(out);
  assert.equal(read.spec, 'chara_card_v3');
  assert.equal(read.data.name, '<script>alert(1)</script>');
  const adv = cardToSimAdventurer(read);
  assert.ok(adv.name && adv.preset);
  assert.throws(() => readCharacterCardPng(new Uint8Array([1, 2, 3, 4])), /PNG/);

  const exportHtml = buildPrintableChronicleHtml({
    ...state,
    history: [{ type: 'narration', text: '<script>bad()</script>' }, { type: 'action', text: '<img onerror=x>' }],
    sceneIllustrations: [{ url: 'javascript:alert(1)', location: '<b>X</b>', turn: 1 }],
  });
  assert.equal(exportHtml.includes('<script>bad()</script>'), false);
  assert.equal(exportHtml.includes('<img onerror=x>'), false);
  assert.ok(exportHtml.includes('&lt;script&gt;bad()&lt;/script&gt;'));
  assert.ok(exportHtml.includes('&lt;img onerror=x&gt;'));
  assert.ok(exportHtml.includes('<!DOCTYPE html>'));
});

test('mod packs validate hostile input, ignore disabled packs, and never mutate base data', () => {
  assert.equal(validateModPack(null).ok, false);
  assert.equal(validateModPack({}).ok, false);
  const invalid = validateModPack({ id: 'bad', patches: [{ op: 'explode', target: 'places', patch: {} }, { op: 'add', target: 'users', patch: {} }, null] });
  assert.equal(invalid.ok, false);
  assert.ok(invalid.errors.length >= 3);

  const baseData = { places: [{ id: 'p1', name: 'Aurelia' }], threats: [{ id: 't1', name: 'Fox' }] };
  const snapshot = clone(baseData);
  const pack = validateModPack({
    id: 'test_pack',
    patches: [
      { op: 'add', target: 'places', patch: { id: 'p2', name: 'Rift Market' } },
      { op: 'add', target: 'places', patch: { id: 'p2', name: 'Duplicate' } },
      { op: 'replace', target: 'places', id: 'p1', patch: { name: 'Aurelia Crossing' } },
      { op: 'remove', target: 'threats', id: 't1' },
    ],
  });
  assert.equal(pack.ok, true, pack.errors.join('; '));
  const applied = applyJsonPatchPack(baseData, pack.pack);
  assert.equal(applied.places.length, 2, 'duplicate add should be ignored');
  assert.equal(applied.places.find(p => p.id === 'p1').name, 'Aurelia Crossing');
  assert.equal(applied.threats.length, 0);
  assert.deepEqual(baseData, snapshot, 'applyJsonPatchPack mutated its input');

  const disabled = applyJsonPatchPack(baseData, { ...pack.pack, enabled: false });
  assert.equal(disabled.places.length, 1);
  assert.equal(disabled.threats.length, 1);
});

test('slop scanner flags every configured cliché and is stateless across calls', () => {
  for (const phrase of TIER1_SLOP_PHRASES) {
    const report = scanProseSlop(`The messenger said, "${phrase}," and left.`);
    assert.equal(report.clean, false, `missed cliché: ${phrase}`);
    assert.ok(report.issues.some(issue => issue.startsWith('cliche:')));
  }
  const neg = scanProseSlop("It wasn't fear — it was hunger.");
  assert.ok(neg.issues.includes('negative_parallelism'));
  assert.ok(scanProseSlop('One — two — three — four').issues.some(i => i.startsWith('excess_em_dash:')));
  assert.equal(scanProseSlop('The lantern sputtered. Mara gripped her knife.').clean, true);
  assert.equal(scanProseSlop("It wasn't fear — it was hunger.").issues.includes('negative_parallelism'), true, 'global regex leaked state');
  assert.ok(buildSlopFeedback({ lastIssues: ['cliche:delve', 'excess_em_dash:4'] }).includes('delve'));
  assert.equal(buildSlopFeedback({}), '');
});

test('RAG retrieval respects visibility, ranks salient matches, and handles large memories', () => {
  const state = base();
  state.npcMemory = {};
  for (let i = 0; i < 300; i += 1) {
    state.npcMemory[`Merchant ${i}`] = { relationship: 0, lastMet: i, knowledgeAbout: [`Trades ${pick(['salt', 'silk', 'relics', 'grain'])}`] };
  }
  state.npcMemory['Master Ferrow'] = { relationship: 4, lastMet: 90, knowledgeAbout: ['Knows the drowned bell route'] };
  state.npcMemory['Secret Agent'] = { relationship: 0, lastMet: 90, knowledgeAbout: ['SECRET_RAG_TOKEN'] };
  state.visibilityTags = { curses: {}, npcs: { 'Secret Agent': 'npc_private', 'Master Ferrow': 'public' }, rules: {} };
  state.quests = { active: [{ title: 'Find the Drowned Bell', description: 'Ferrow knows the way' }], completed: [], failed: [] };
  state.causalEvents = [
    { id: 'pub', subject: 'Ferrow', verb: 'hidden', object: 'drowned bell', location: 'Vespera', turn: 10, visibility: 'public' },
    { id: 'hid', subject: 'HIDDEN_RAG_CAUSAL', verb: 'secret', object: 'x', location: 'Vespera', turn: 11, visibility: 'engine_hidden' },
  ];
  const started = performance.now();
  const hits = retrieveRelevantMemories(state, 'drowned bell Ferrow', { limit: 8, visibleSecretCheck: (tag) => tag === 'public' || tag === 'player_known' });
  const elapsed = performance.now() - started;
  assert.ok(hits.length > 0);
  assert.ok(hits.some(h => h.subject === 'Master Ferrow'));
  assert.equal(hits.some(h => h.text.includes('SECRET_RAG_TOKEN')), false);
  assert.equal(hits.some(h => h.text.includes('HIDDEN_RAG_CAUSAL')), false);
  assert.ok(elapsed < 200, `retrieval too slow: ${elapsed}ms`);
  assert.ok(buildMemoryDocuments(state, { visibleSecretCheck: (tag) => tag === 'public' }).every(d => !d.text.includes('SECRET_RAG_TOKEN')));
});

test('providers, ambient resolution, rest edge cases, and story momentum helpers are safe', () => {
  for (const [name, caps] of Object.entries(PROVIDER_CAPABILITIES)) {
    assert.ok(caps.maxContextBudget >= 3000, `${name} budget too low`);
    assert.equal(typeof caps.supportsKvSlotSave, 'boolean');
    assert.ok(caps.defaults && typeof caps.defaults.temperature === 'number');
  }
  assert.equal(resolveAutoAmbient('town', 'rain'), 'rain');
  assert.equal(resolveAutoAmbient('scifi', 'clear'), 'scifi');
  assert.equal(resolveAutoAmbient('dungeon', 'clear'), 'dungeon');
  assert.equal(resolveAutoAmbient('weird_unknown', 'clear'), 'campfire');

  const wild = { ...base(), currentLocation: 'Whispering Timberline', locationEnvironment: 'world', hitDiceCurrent: 1, restsSinceLong: 0 };
  assert.equal(getRestOptions(wild).canLongRest, false);
  assert.equal(getRestOptions(wild).canShortRest, true);
  assert.equal(getRestOptions({ ...wild, restsSinceLong: 2 }).canShortRest, false);
  assert.equal(getRestOptions({ ...wild, restsSinceLong: 2, difficulty: 'Easy' }).canShortRest, true);

  const stalled = {
    ...base(),
    turn: 9,
    history: [
      { type: 'action', text: 'search the pier' }, { type: 'narration', text: 'Nothing.' },
      { type: 'action', text: 'search the pier' }, { type: 'narration', text: 'Still nothing.' },
      { type: 'action', text: 'search the pier again' }, { type: 'narration', text: 'Mist.' },
    ],
  };
  const report = analyzeStoryMomentum(stalled);
  assert.equal(report.stalled, true);
  assert.ok(report.forbidden.length > 0);
  assert.equal(report.missingMainQuest, true);
  const fresh = analyzeStoryMomentum({ ...base(), turn: 1, quests: { active: [{ title: 'First Lead' }], completed: [], failed: [] } });
  assert.equal(fresh.missingMainQuest, false);
});

test('ComfyUI Nova Furry XL enforces Clip Skip -2, zero-bleed duo conditioning, and 1216x832 World Map workflow', () => {
  const soloWf = buildNovaFurryWorkflow('anthro kitsune mage', { width: 832, height: 1216, seed: 42 });
  assert.equal(soloWf[13]?.class_type, 'CLIPSetLastLayer');
  assert.equal(soloWf[13]?.inputs?.stop_at_clip_layer, -2);
  assert.deepEqual(soloWf[4]?.inputs?.clip, ['13', 0]);
  assert.deepEqual(soloWf[5]?.inputs?.clip, ['13', 0]);

  const duoWf = buildNovaFurryWorkflow('2characters, tavern', {
    width: 1152,
    height: 896,
    seed: 77,
    duoSubjects: {
      left: 'anthro red fox rogue',
      right: 'anthro silver wolf knight',
      leftNeg: 'wolf, grey fur',
      rightNeg: 'fox, orange fur',
    },
  });
  assert.equal(duoWf[15]?.class_type, 'ConditioningSetArea');
  assert.equal(duoWf[17]?.class_type, 'ConditioningSetArea');
  assert.equal(duoWf[18]?.class_type, 'ConditioningCombine');
  assert.deepEqual(duoWf[8]?.inputs?.positive, ['19', 0]);
  assert.deepEqual(duoWf[8]?.inputs?.negative, ['25', 0]);

  const mapWf = buildWorldMapWorkflow('', { seed: 99 });
  assert.equal(mapWf[6]?.inputs?.width, 1216);
  assert.equal(mapWf[6]?.inputs?.height, 832);
  assert.equal(mapWf[11], undefined, 'world map should skip hiresFix');
  assert.equal(mapWf[26], undefined, 'world map should disable PAG');
  assert.ok(mapWf[5]?.inputs?.text.includes('character') && mapWf[5]?.inputs?.text.includes('text'));
});

test('ComfyUI RTX 4080 SUPER fine-tuning: PAG, Pixel Lanczos Hi-Res, img2img scale, species textures & duo conditioning', () => {
  // 1. Pixel Lanczos Hi-Res + PAG + CFGZeroStar
  const pxWf = buildNovaFurryWorkflow('anthro kitsune rogue', {
    ...COMFY_QUALITY_PRESETS.balanced,
    width: 832,
    height: 1216,
    seed: 101,
    cfgZeroStar: true,
  });
  assert.equal(pxWf[26]?.class_type, 'PerturbedAttentionGuidance');
  assert.equal(pxWf[26]?.inputs?.scale, 1.5);
  assert.equal(pxWf[27]?.class_type, 'CFGZeroStar');
  assert.equal(pxWf[28]?.class_type, 'VAEDecode');
  assert.equal(pxWf[29]?.class_type, 'ImageScale');
  assert.equal(pxWf[29]?.inputs?.upscale_method, 'lanczos');
  assert.equal(pxWf[29]?.inputs?.width % 64, 0, 'Pixel Hi-Res width should align to 64px SDXL blocks');
  assert.equal(pxWf[29]?.inputs?.height % 64, 0, 'Pixel Hi-Res height should align to 64px SDXL blocks');
  assert.equal(pxWf[30]?.class_type, 'VAEEncode');
  assert.equal(pxWf[12]?.class_type, 'KSampler');
  assert.deepEqual(pxWf[12]?.inputs?.latent_image, ['30', 0]);
  assert.equal(pxWf[33]?.class_type, 'ImageScale', 'Locked SSAA downsamples back to exact base canvas dimensions');
  assert.equal(pxWf[33]?.inputs?.width, 832);
  assert.equal(pxWf[33]?.inputs?.height, 1216);
  assert.deepEqual(pxWf[10]?.inputs?.images, ['33', 0]);

  // 2. Img2Img restores native SDXL portrait dimensions via ImageScale node 31
  const imgWf = buildNovaFurryWorkflow('nine-tail ember kitsune', {
    width: 832,
    height: 1216,
    seed: 101,
    sourceImageFilename: 'base_kael.webp',
    denoise: 0.55,
  });
  assert.equal(imgWf[31]?.class_type, 'ImageScale');
  assert.equal(imgWf[31]?.inputs?.width, 832);
  assert.equal(imgWf[31]?.inputs?.height, 1216);
  assert.deepEqual(imgWf[7]?.inputs?.pixels, ['31', 0]);

  // 3. Quality preset switching updates ComfyUI settings cleanly
  const ultraCfg = applyComfyPreset('ultra');
  assert.equal(ultraCfg.preset, 'ultra');
  assert.equal(ultraCfg.sampler, 'dpmpp_2m_sde');
  assert.equal(ultraCfg.hiresMode, 'pixel');
  applyComfyPreset('balanced');
  assert.equal(getComfySettings().preset, 'balanced');

  // 4. Species-accurate textures & zero literal BREAK / leather muzzle bleed
  assert.ok(inferSpeciesTexture('Drakkin').includes('scales'));
  assert.ok(!inferSpeciesTexture('Drakkin').includes('fur'));
  assert.ok(inferSpeciesTexture('Aven').includes('feathers'));
  assert.ok(!inferSpeciesTexture('Aven').includes('fur'));

  const drakkinPrompt = generateCharacterPortraitPrompt({ name: 'Veyra', race: 'Drakkin', class: 'Mage', sex: 'Female' });
  assert.ok(!drakkinPrompt.includes('detailed fluffy fur'), 'Drakkin must not get fluffy fur');
  assert.ok(!drakkinPrompt.includes('BREAK'), 'ComfyUI CLIPTextEncode must not receive literal BREAK');
  assert.ok(drakkinPrompt.includes('standing, upright bipedal'));

  const foxPrompt = generateCharacterPortraitPrompt({ name: 'Kael', race: 'Kitsune', class: 'Rogue', sex: 'Male' });
  assert.ok(!/\bmuzzle\b/.test(foxPrompt), 'Avoid standalone e621 muzzle tag that spawns leather dog muzzle straps');
  assert.ok(foxPrompt.includes('fox snout'));

  // 5. Smart negative prompts per species / hybrid stage
  const elfNeg = buildNovaFurryNegativePrompt(generateCharacterPortraitPrompt({ name: 'Lyra', race: 'Elf', class: 'Ranger', sex: 'Female' }));
  assert.ok(elfNeg.includes('furry') && !/\bhuman\b/.test(elfNeg), 'Non-furry humanoid should not negate human');
  const stage1Neg = buildNovaFurryNegativePrompt('1girl, kemonomimi fox-eared adventurer, Elf Rogue');
  assert.ok(!/\bhuman\b/.test(stage1Neg), 'Stage-1 kemonomimi hybrid should not negate human');
  const kitsuneNeg = buildNovaFurryNegativePrompt(foxPrompt);
  assert.ok(kitsuneNeg.includes('leather muzzle') && kitsuneNeg.includes('four ears'));

  // 6. Duo regional conditioning builds non-overlapping negative bleed masks
  const duo = buildDuoSubjectConditioning(
    { name: 'Kael', race: 'Kitsune', class: 'Rogue', sex: 'Male', portraitIdentity: 'russet-copper fur' },
    { name: 'Torin', species: 'Wolfkin', role: 'Knight', coat: 'silver-grey winter pelt' },
  );
  assert.ok(duo.left.includes('fox') && duo.right.includes('wolf'));
  assert.ok(duo.leftNeg.includes('wolf') && duo.rightNeg.includes('fox'));
  const sameSpeciesDuo = buildDuoSubjectConditioning(
    { name: 'Kael', race: 'Kitsune', class: 'Rogue' },
    { name: 'Rina', species: 'Kitsune', role: 'Bard' },
  );
  assert.equal(sameSpeciesDuo.leftNeg, undefined, 'Same-species duos should not suppress shared species');

  // 7. Extra scene context (timeOfDay, combat, zoneChemistry, scalie wet surface)
  const chemTags = proseToBooruTags('Lightning arcs across rain-slick stone.', 'Helios-9 Arcology', 'rain', 'Drakkin', {
    timeOfDay: 'night',
    combat: { active: true, threatId: 'chrome_nanite_bloom' },
    zoneChemistry: { Near: { surface: 'fire', cloud: 'electric' } },
  });
  assert.ok(chemTags.includes('wet scales') && !chemTags.includes('wet fur'));
  assert.ok(chemTags.includes('blazing flames') && chemTags.includes('crackling blue lightning arcs'));
  assert.ok(chemTags.includes('glowing hex aura'));
  const sceneNoBreak = generateSceneImagePrompt('Sparks fly.', 'Veyra', 'Helios-9 Arcology', 'clear', undefined, 'Drakkin');
  assert.ok(!sceneNoBreak.includes('BREAK'));
});

test('Multi-model render-profiles router, prompt families, queue batching & full-feral quadruped fixes work cleanly', () => {
  // 1. Prompt family detection & tag preamble swapping
  assert.equal(detectPromptFamily('novaFurryXL_ilV180A.safetensors'), 'illustrious');
  assert.equal(detectPromptFamily('noobaiXL_v11.safetensors'), 'illustrious');
  assert.equal(detectPromptFamily('ponyDiffusionV6XL.safetensors'), 'pony');
  assert.equal(detectPromptFamily('juggernautXL_ragnarok.safetensors'), 'sdxl');

  const ponyAdapted = adaptPromptForFamily('masterpiece, best quality, absurdres, newest, 1boy, fox rogue', 'pony');
  assert.ok(ponyAdapted.startsWith('score_9, score_8_up, score_7_up, score_6_up, source_furry'));
  assert.ok(ponyAdapted.includes('1boy, fox rogue') && !ponyAdapted.includes('newest'));

  // 2. Render mode detection & per-mode checkpoint/LoRA routing
  assert.equal(isFullFeralForm('red fox'), true);
  assert.equal(isFullFeralForm('half-fox beastfolk'), false);
  assert.equal(resolveRenderMode({ kind: 'world_map' }), 'world_map');
  assert.equal(resolveRenderMode({ kind: 'portrait', form: 'red fox' }), 'feral');
  assert.equal(resolveRenderMode({ kind: 'scene', hasDuo: true }), 'duo');
  assert.equal(resolveRenderMode({ kind: 'scene', location: 'Helios-9 Arcology' }), 'scifi');

  resetModeOverrides();
  setModeOverride('feral', { checkpoint: 'ponyDiffusionV6XL.safetensors', loraName: 'feral_anatomy.safetensors' });
  const feralProfile = resolveRenderProfile({ kind: 'portrait', form: 'red fox' }, getComfySettings());
  assert.equal(feralProfile.mode, 'feral');
  assert.equal(feralProfile.checkpoint, 'ponyDiffusionV6XL.safetensors');
  assert.equal(feralProfile.promptFamily, 'pony');
  assert.equal(feralProfile.cfg, 6.0, 'Secondary Pony checkpoint should adopt Pony native CFG');
  assert.equal(feralProfile.useImg2Img, false, 'Full-feral Stage 3 must not inherit vertical bipedal img2img');
  assert.equal(feralProfile.width, 832, 'by_slot locks all portraits (including feral) to exact 832x1216');
  assert.equal(feralProfile.height, 1216);
  const feralSceneProfile = resolveRenderProfile({ kind: 'scene', form: 'red fox' }, getComfySettings());
  assert.equal(feralSceneProfile.width, 1152);
  assert.equal(feralSceneProfile.height, 896);
  const squareLockProfile = resolveRenderProfile({ kind: 'portrait', form: 'Kitsune' }, { ...getComfySettings(), resolutionLock: 'square' });
  assert.equal(squareLockProfile.width, 1024);
  assert.equal(squareLockProfile.height, 1024);

  // 3. A/B raw baseline diagnostic disables PAG & Hi-Res
  const abProfile = resolveRenderProfile({ mode: 'default', diagnosticBaseline: true }, getComfySettings());
  assert.equal(abProfile.pagScale, 0);
  assert.equal(abProfile.hiresFix, false);
  resetModeOverrides();

  // 4. Same-checkpoint queue batching avoids VRAM checkpoint thrashing
  const q = [
    { id: 'j1', kind: 'scene', checkpoint: 'ponyDiffusionV6XL.safetensors' },
    { id: 'j2', kind: 'scene', checkpoint: 'novaFurryXL_ilV180A.safetensors' },
    { id: 'j3', kind: 'portrait', checkpoint: 'novaFurryXL_ilV180A.safetensors' },
  ];
  assert.equal(pickNextBatchedJob(q, 'novaFurryXL_ilV180A.safetensors').id, 'j3', 'Batches resident checkpoint first, portrait prioritized');
  assert.equal(pickNextBatchedJob(q, 'ponyDiffusionV6XL.safetensors').id, 'j1', 'Batches resident Pony checkpoint before switching');

  // 5. Full-feral prompt strips humanoid clothing & suppresses anthro/bipedal in negatives
  assert.equal(extractFeralColorCues('short auburn hair, amber eyes, emerald green hooded cloak, boots, white-tipped tail'), 'amber eyes, white-tipped tail');
  const feralPrompt = generateCharacterPortraitPrompt({
    name: 'Rowan',
    race: 'Human',
    class: 'Ranger',
    sex: 'Male',
    form: 'red fox',
    portraitIdentity: 'short auburn hair, amber eyes, emerald green hooded cloak, boots',
  });
  assert.ok(feralPrompt.includes('(feral:1.4)') && feralPrompt.includes('(quadruped:1.4)'));
  assert.ok(!/cloak|boots|adventure attire|anthro|standing, upright bipedal/i.test(feralPrompt));
  const feralNeg = buildNovaFurryNegativePrompt(feralPrompt);
  assert.ok(feralNeg.includes('(anthro:1.5)') && feralNeg.includes('(bipedal:1.5)') && feralNeg.includes('clothes'));

  // 6. GM imageTags sanitizer: underscores->spaces, stray weight strip, dedup, feral/duo & framing conflict resolution
  const cleanedTags = sanitizeGmImageTags('red_fox, Red Fox, (amber_eyes:1.9), muzzle, score_9, source_furry, hooded cloak, standing, close-up', { feralMode: true });
  assert.ok(cleanedTags.includes('red fox') && cleanedTags.includes('amber eyes 1.9'));
  assert.ok(cleanedTags.includes('score_9') && cleanedTags.includes('source_furry'), 'Preserve Pony score/source underscores');
  assert.ok(cleanedTags.includes('snout') && !/\bmuzzle\b/.test(cleanedTags), 'Rewrite bare muzzle tag to snout');
  assert.ok(!/cloak|standing/i.test(cleanedTags), 'Strip feral-conflicting humanoid tags');
  assert.equal(cleanedTags.match(/red fox/gi)?.length, 1, 'Deduplicate case-insensitively');

  const duoClean = sanitizeGmImageTags('solo, tavern_hearth, warm_glow', { hasDuo: true });
  assert.ok(!/\bsolo\b/i.test(duoClean) && duoClean.includes('tavern hearth'));

  const framingMerged = finalizePromptTags(['masterpiece, full body, amber eyes', 'close-up, Amber Eyes, lantern glow'], { explicitTags: 'close-up' });
  assert.ok(framingMerged.includes('close-up') && !framingMerged.includes('full body'), 'GM close-up overrides static full body');
  assert.equal(framingMerged.match(/amber eyes/gi)?.length, 1);

  // 7. v-prediction detection, ModelSamplingDiscrete node 32, extraNegativePrompt & LoRA family mismatch guard
  assert.equal(detectPredictionType('noobaiXL_vpred_1.0.safetensors'), 'v_prediction');
  assert.equal(detectPredictionType('novaFurryXL_ilV180A.safetensors'), 'epsilon');
  const vpredWf = buildNovaFurryWorkflow('anthro kitsune', { predictionType: 'v_prediction', extraNegativePrompt: 'rain, fog' });
  assert.equal(vpredWf[32]?.class_type, 'ModelSamplingDiscrete');
  assert.equal(vpredWf[32]?.inputs?.sampling, 'v_prediction');
  assert.equal(vpredWf[32]?.inputs?.zsnr, true);
  assert.ok(vpredWf[5]?.inputs?.text.includes('rain, fog'));

  const mismatch = checkLoraCompatibility('pony_fluffy_style_pdxl.safetensors', 'novaFurryXL_ilV180A.safetensors');
  assert.equal(mismatch.compatible, false);
  assert.ok(mismatch.warning.includes('Pony'));
  const match = checkLoraCompatibility('furry_painterly_ilxl.safetensors', 'noobaiXL_eps_1.1.safetensors');
  assert.equal(match.compatible, true);

  // 8. GM delta imageMode, imageChanged: false, imageNegTags & persistent history imageTags
  const delta = sanitizeStateDelta({
    imageTags: 'amber_eyes, tavern_lantern, close-up',
    imageMode: 'scifi',
    imageChanged: false,
    imageNegTags: 'snow, winter',
  });
  assert.equal(delta.imageMode, 'scifi');
  assert.equal(delta.imageChanged, false);
  assert.equal(delta.imageNegTags, 'snow, winter');

  const st = base();
  const prep = prepareTurnDraft({ committedState: st, command: 'talk to the broker quietly' });
  const reply = 'The broker leans across the brass counter.\n```json\n{"imageTags":"brass_counter, close-up, warm_lantern","imageMode":"default","imageChanged":false,"imageNegTags":"snow","choices":[{"label":"Ask price","command":"ask the price","check":"persuasion"},{"label":"Inspect seal","command":"inspect the seal","check":"investigation"},{"label":"Step outside","command":"step outside","check":"perception"}]}\n```';
  const committed = commitTurnDraft({ draft: prep.draft, rawReply: reply });
  assert.equal(committed.imageChanged, false);
  assert.equal(committed.imageMode, 'default');
  assert.equal(committed.imageNegTags, 'snow');
  const savedNarration = [...committed.committedState.history].reverse().find(h => h.type === 'narration');
  assert.equal(savedNarration.imageTags, 'brass_counter, close-up, warm_lantern');
  const promptFromState = currentScenePrompt(committed.committedState);
  assert.ok(promptFromState.includes('brass counter') && promptFromState.includes('close-up'));

  const edited = reducer(committed.committedState, {
    type: 'UPDATE_LAST_NARRATION_IMAGE_TAGS',
    payload: { imageTags: 'amber eyes, moonlight', imageMode: 'feral' },
  });
  const editedEntry = [...edited.history].reverse().find(h => h.type === 'narration');
  assert.equal(editedEntry.imageTags, 'amber eyes, moonlight');
  assert.equal(editedEntry.imageMode, 'feral');
});

test('Hosted streams ignore reasoning, reject incomplete replies and isolate rules tips', async () => {
  const sse = body => new Response(body, { headers: { 'content-type': 'text/event-stream' } });
  const first = 'data:{"choices":[{"delta":{"reasoning_content":"hidden"}}]}\r\ndata: {"choices":[{"delta":{"content":"Dawn 🌄"}}]}\n';
  assert.equal((await readNarration(sse(first + 'data: [DONE]'))).text, 'Dawn 🌄');
  await assert.rejects(readNarration(sse(first)), /interrupted/);
  await assert.rejects(readNarration(sse(first + 'data: {"choices":[{"finish_reason":"length"}]}')), /did not finish/);
  await assert.rejects(readNarration(sse(first + 'data: {"error":{}}\n')), /interrupted/);
  const savedFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url, opts) => {
      assert.equal(url, '/api/text/tip');
      assert.equal(opts.body, '{"topic":"combat"}');
      return Response.json({ provider: 'commandcode', content: 'Use cover.' });
    };
    assert.equal(await requestRuleTip('combat'), 'Use cover.');
  } finally { globalThis.fetch = savedFetch; }
});

test('Gear advice uses visible stats only, validates the selected item and never changes the pack', async () => {
  const savedFetch = globalThis.fetch;
  const gear = {
    hp: 9, maxHp: 18, history: ['private story'],
    items: [{ id: 'secret', name: 'private label', description: 'private description', type: 'consumable', stats: { healing: 8 } },
      { id: 'secret-curse', type: 'weapon', identified: false, name: 'private relic', stats: { damage: 18 } }],
  };
  const initial = JSON.stringify(gear);
  let picked = 1;
  try {
    globalThis.fetch = async (url, opts) => {
      assert.equal(url, '/api/text/inventory');
      assert.doesNotMatch(opts.body, /private|secret|weapon|damage/);
      assert.equal(JSON.parse(opts.body).items[0].stats.healing, 8);
      return Response.json({ provider: 'commandcode', content: JSON.stringify({ item: picked, advice: 'Heal now.', gold: 5000 }) });
    };
    assert.deepEqual(await reviewInventory(gear), { index: 0, advice: 'Heal now.' });
    picked = 3;
    await assert.rejects(reviewInventory(gear), /No matching item/);
    assert.equal(JSON.stringify(gear), initial);
  } finally { globalThis.fetch = savedFetch; }
});

test('multi-turn KV prompt keeps system message frozen, emits alternating turns, and omits local-only controls', () => {
  const s1 = base();
  s1.history = [
    { type: 'action', text: 'enter the Bronze Guild Hall', turn: 1 },
    { type: 'narration', text: 'Lanterns glow above oak counters.\n```json\n{"gold":10}\n```', turn: 1 },
  ];
  s1.inventory = [{ id: 'i1', name: 'Iron Dagger', identified: true }];
  s1.quests = { active: [{ title: 'Track the Fox Shrine', objectives: [{ text: 'Scout West Gate', done: false }] }], completed: [], failed: [] };
  const t1 = buildTurnPrompt(s1, 'question the guild clerk');

  const s2 = clone(s1);
  s2.turn = 14;
  s2.day = 4;
  s2.character.hp = 6;
  s2.currentLocation = 'Helios-9 Arcology';
  const t2 = buildTurnPrompt(s2, 'scan the neon checkpoint');

  assert.equal(t1.messages[0].role, 'system');
  assert.equal(t1.messages[0].content, t2.messages[0].content, 'system prefix must stay byte-identical across HP/turn/location shifts');
  assert.ok(t1.messages.length >= 4, `expected multi-turn messages, got ${t1.messages.length}`);
  assert.equal(t1.messages[1].role, 'user');

  // Verify scene-adaptive sampling, narrator model prefs, NPC voice visibility gating & slop repetitive-opener checks
  const combatSamp = resolveTurnSampling({ difficulty: 'Medium', sceneType: 'combat', inCombat: true, samplingPreset: 'balanced' });
  const dialogueSamp = resolveTurnSampling({ difficulty: 'Medium', sceneType: 'dialogue', samplingPreset: 'balanced' });
  assert.ok(combatSamp.temperature < dialogueSamp.temperature, 'Combat sampling should run tighter than dialogue');
  assert.ok(combatSamp.frequency_penalty > 0 && combatSamp.top_p > 0.8);

  setNarratorPrefs({ model: 'glm-5.3-flash-uncensored', samplingPreset: 'creative' });
  assert.equal(getConfig().model, 'glm-5.3-flash-uncensored');
  assert.equal(getConfig().samplingPreset, 'creative');
  setNarratorPrefs({ model: 'deepseek-v4.1-flash-1214-uncensored', samplingPreset: 'balanced' });

  const voiced = clone(s1);
  voiced.npcVoices = {
    Mira: { tone: 'wry', mannerisms: 'drums fingers' },
    SecretSpy: { tone: 'icy', mannerisms: 'whispers' },
  };
  voiced.codex = { npcs: [{ name: 'Mira', visibility: 'player_known' }, { name: 'SecretSpy', visibility: 'engine_hidden' }], locations: [], factions: [], terms: [] };
  voiced.establishedRules = { blood_oath: 'Oaths sworn at Moonthorn bind magic.' };
  const voicedPrompt = buildTurnPrompt(voiced, 'ask Mira about the ledger');
  const tailMsg = voicedPrompt.messages.at(-1).content;
  assert.ok(tailMsg.includes('Mira(wry, drums fingers)'), 'Visible NPC voice should appear in volatile ledger');
  assert.ok(!tailMsg.includes('SecretSpy'), 'Hidden NPC voice must never leak');
  assert.ok(tailMsg.includes('blood_oath'), 'Established world canon should appear');

  const repSlop = scanProseSlop('You step into the alley. You draw your blade quickly. You stare into the mist.');
  assert.ok(repSlop.issues.includes('repetitive_opener:you'));
  assert.ok(buildSlopFeedback({ lastIssues: repSlop.issues }).includes('"you"'));

  const magePortrait = generateCharacterPortraitPrompt({ name: 'Lyra', race: 'Kitsune', class: 'Mage', sex: 'Female' });
  assert.ok(magePortrait.includes('guild library background'));
  assert.equal(t1.messages[2].role, 'assistant');
  assert.equal(t1.messages[2].content.includes('```json'), false, 'assistant history must strip JSON blocks');
  const lastUser = t1.messages[t1.messages.length - 1].content;
  assert.ok(lastUser.includes('Iron Dagger'));
  assert.ok(lastUser.includes('Track the Fox Shrine'));
  assert.equal(t1.messages[0].content.includes('"Yes, and"'), false, 'anti-sycophancy should replace Yes, and directive');

  const hostedBody = buildChatBody(getConfig(), { messages: t1.messages, stream: true });
  assert.equal(hostedBody.stream, true);
  for (const local of ['dry_multiplier', 'min_p', 'cache_prompt', 'id_slot', 'chat_template_kwargs']) {
    assert.equal(hostedBody[local], undefined);
  }
});

test('gameplay truth: gold fallback, enemy intercept & morale cascades, safe shops, SRD aliases, and reducer sync', () => {
  assert.equal(detectAcquiredGold('The captain hands you 25 gold pieces for the scout report.'), 25);
  assert.equal(detectAcquiredGold('The blade costs 50 gold and the toll is 10 gp.'), 0);
  assert.equal(detectCharacterForm('A wild red fox darts across the mossy lane, tail flashing.', ''), null);

  // Safe city shop magic items never carry hidden curses
  const shopRng = createSeededRng(777);
  const stock = generateShopMagic(5, 12, shopRng);
  assert.equal(stock.every(it => it.identified === true && !it.curse), true);

  // Backwards-compatible SRD monster aliases
  assert.equal(getMonster('displacer_beast')?.name, 'Mirage Panther');
  assert.equal(getMonster('mind_flayer')?.name, 'Mind Leech');
  assert.equal(getMonster('beholder')?.name, 'Gaze Tyrant');

  // Vanguard Intercept Strike mitigation + combat.playerHp sync + day marker stamping
  const combatState = {
    ...base(),
    armorClass: 10,
    companions: [{ name: 'Bram', role: 'vanguard', gambits: [{ action: 'Intercept Strike' }] }],
    combat: { active: true, playerHp: 30, enemies: [{ id: 'e1', name: 'Goblin', cr: 1, hp: 10, maxHp: 10, ac: 12 }] },
  };
  const enemyTurn = resolveEnemyTurn(combatState, { label: 'Strike 7 dmg' }, () => 0.9);
  assert.ok(enemyTurn && enemyTurn.totalDamage >= 1);
  assert.ok(enemyTurn.summary.includes('Bram'));

  const morale = evaluateEnemyMorale([{ id: 'e2', name: 'Bandit', cr: 1, hp: 3, maxHp: 12, morale: 'steady' }], 1, () => 0.05);
  assert.equal(morale.enemies[0].morale, 'wavering');

  const defeat = resolveNonLethalDefeat(combatState.combat, combatState);
  assert.equal(defeat.hp, 1);
  assert.ok(defeat.narrativeHook.length > 10);

  let s = reducer(combatState, { type: 'DAMAGE_CHARACTER', payload: { amount: 6 } });
  assert.equal(s.character.hp, 24);
  assert.equal(s.combat.playerHp, 24);
  s = reducer(s, { type: 'ADJUST_CORRUPTION', payload: { delta: 4, churchNotorietyDelta: 2 } });
  assert.equal(s.corruption.level, 4);
  assert.equal(s.corruption.churchNotoriety, 2);
  s = reducer(s, { type: 'INCREMENT_DAY' });
  s = reducer(s, { type: 'ADD_DAY_BREAK_MARKER' });
  assert.equal(s.history[s.history.length - 1].day, 2);

  const morphBuild = getActiveTransformationBuild({ form: 'fox-eared adventurer' });
  assert.ok(morphBuild && morphBuild.lineName && morphBuild.boon && morphBuild.flaw);
});

test('furry world depth & Pass-4 engines: Church/enclaves, Zone Chemistry, Anatomy Graph, and Social Duel', () => {
  const world = buildOpenWorld(2026);
  assert.ok(world.factions.some(f => f.name === 'Order of the Unblemished Sun'));
  assert.ok(world.worldGraph.nodes['Highcrown Bastion']);
  assert.ok(world.worldGraph.nodes['Fanghearth Warren']);

  const kitsune = { race: 'Kitsune', form: '' };
  assert.ok(getSpeciesAttitudeMarketMultiplier('purist_human', kitsune) > 1.0);
  assert.ok(getSpeciesAttitudeMarketMultiplier('beastfolk_welcoming', kitsune) < 1.0);

  // Corruption choices appear when corruption >= 3
  const corruptState = { ...base(), corruption: { level: 4, churchNotoriety: 1, scars: [] } };
  const corruptChoices = fallbackActionChoices(corruptState, 'A sealed corridor hums ahead.');
  assert.equal(corruptChoices.length, 3);

  // Zone Chemistry: oil + fire -> explosion + fire surface + smoke cloud, decays over turns
  let chem = createZoneChemistryState();
  chem = applyZoneChemistry(chem, 'near', 'oil').state;
  const react = applyZoneChemistry(chem, 'near', 'fire');
  assert.equal(react.reaction?.id, 'ignite_volatile');
  assert.equal(react.state.near.surface, 'fire');
  assert.equal(react.state.near.cloud, 'smoke');
  assert.ok(summarizeZoneChemistry(react.state).includes('NEAR:'));
  const decayed = tickZoneChemistry(tickZoneChemistry(tickZoneChemistry(react.state)));
  assert.equal(decayed.near.surface, null);

  // Anatomy Graph: averaged multi-limb AC & deterministic booru tag compilation
  let graph = createAnatomyGraph({ race: 'Kitsune', coatDescription: 'russet fur' });
  graph = applyAnatomyMutation(graph, { id: 'ember_wings', addPart: { id: 'wings', slot: 'back', label: 'ember wings' }, tags: ['fiery wings'], acBonus: 1, scar: 'silver cheek scar' });
  const limbAc = computeAveragedLimbAc(graph, { chest: { armorBase: 14, identified: true } }, 2);
  assert.ok(limbAc >= 14 && limbAc <= 19, `unexpected averaged limb AC: ${limbAc}`);
  const booru = compileAnatomyBooruTags(graph, { formTags: ['fox ears'] });
  assert.ok(booru.includes('fox') && booru.includes('fiery wings') && booru.includes('silver cheek scar'));

  // Formal Social Duel: Resolve wall + 3-exchange resolution + signature traits + Versu affordances
  let duel = createSocialDuel({
    opponent: 'Inquisitor Vance',
    practice: 'GuildHearing',
    highStakesDemand: true,
    activeForm: 'fox-eared adventurer',
  });
  assert.equal(duel.resolveWall, 8, 'high-stakes demand without revealed major intimacy must raise +8 Resolve wall');
  assert.ok(duel.parasites.some(p => p.id === 'playful_mischief'));
  duel = resolveSocialExchange(duel, 'instill', { playerBonus: 5, random: () => 0.7 });
  assert.equal(duel.resolveWall, 0, 'instilling an intimacy should crack the Resolve wall');
  duel = resolveSocialExchange(duel, 'feint', { playerBonus: 6, random: () => 0.8 });
  if (duel.active) duel = resolveSocialExchange(duel, 'press_point', { playerBonus: 6, random: () => 0.8 });
  assert.equal(duel.active, false);
  assert.ok(duel.outcome?.winner && duel.outcome?.compromise);
  assert.equal(getSignatureTraits({ merciful_ruthless: 17, honest_cunning: 3 }).length, 2);
  assert.ok(getPracticeAffordances('GuildHearing', { has_evidence: true }).length === 3);
});

test('theplan §2A: transactional turn drafts discard cleanly on cancel and commit atomically once', () => {
  const start = {
    ...base(),
    character: { ...base().character, class: 'Mage', stats: { str: 8, dex: 14, con: 12, int: 18, wis: 12, cha: 10 } },
    resources: { gold: 80, rations: 4, torches: 2 },
    spellSlots: { level1: { used: 0, max: 2 } },
    knownSpells: [{ name: 'Magic Missile', level: 1, prepared: true }],
    inventory: [{ id: 'pot_1', name: 'Healing Potion', type: 'consumable', stats: { healing: 8 }, identified: true }],
  };
  const snapshotBefore = JSON.stringify(start);

  // 1. Travel to Helios-9 held strictly in draft -> discarding leaves committedState untouched
  const travelPrep = prepareTurnDraft({ committedState: start, command: 'travel to Helios-9 Arcology' });
  assert.equal(travelPrep.ok, true);
  assert.equal(travelPrep.draft.draftState.currentLocation, 'Helios-9 Arcology');
  assert.ok(travelPrep.draft.draftState.resources.gold < 80, 'draft should compute charter toll');
  assert.equal(JSON.stringify(start), snapshotBefore, 'cancelled travel draft must NOT mutate committedState');

  // 2. Spell cast held strictly in draft -> discarding preserves spell slots
  const spellBuilt = buildSpellPreEvents(start, 'Magic Missile', 1, { castSpell, canCastSpell });
  assert.equal(spellBuilt.ok, true);
  const spellPrep = prepareTurnDraft({ committedState: start, command: 'cast Magic Missile', options: { preEvents: spellBuilt.preEvents, skipChecks: true, skipTravel: true } });
  assert.equal(spellPrep.draft.draftState.spellSlots.level1.used, 1);
  assert.equal(start.spellSlots.level1.used, 0, 'cancelled spell draft must NOT spend slots');

  // 3. Retry with same draft preserves exact dice roll & commits ONCE
  const checkPrep = prepareTurnDraft({ committedState: start, command: 'inspect the runes', options: { fixedNatural: 14 } });
  assert.equal(checkPrep.draft.check.natural, 14);
  const localReply = buildLocalFallbackReply(checkPrep.draft);
  const committed = commitTurnDraft({ draft: checkPrep.draft, rawReply: localReply });
  assert.equal(committed.committedState.turn, 1);
  assert.equal(committed.committedState.undoStack.length, 1);
  assert.equal(committed.committedState.patchTimeline.length, 1);
  assert.ok(committed.committedState.sessionRecap.includes('Aurelia Crossing'));
});

test('A turn preserves art that arrived mid-stream and handles declared finds once locally', () => {
  const start = { ...base(), inventory: [], guidedMode: false };
  const prep = prepareTurnDraft({ committedState: start, command: 'inspect the table', options: { skipDirector: true } });
  const reply = 'You find a brass key.\n' + STATE_DELIMITER + '\n{"items":["brass key","a brass key"]}';
  const turn = commitTurnDraft({ draft: prep.draft, rawReply: reply });
  const painted = reducer(start, { type: 'ADD_SCENE_ILLUSTRATION', payload: { id: 'one', url: '/comfy/view', turn: 0 } });
  const next = reducer(painted, { type: 'COMMIT_TURN_STATE', payload: { state: turn.committedState } });
  assert.equal(next.sceneIllustrations.at(-1).id, 'one');
  assert.equal(next.inventory.filter(i => i.name.toLowerCase() === 'brass key').length, 1);
  assert.equal(next.turn, start.turn + 1);
});

test('theplan §2B: unified ActionSpecs preserve exact skill/modifier/DC and intent parser handles multi-step, free, and stale actions', () => {
  const mage = {
    ...base(),
    turn: 0,
    proficiencyBonus: 2,
    skillProficiencies: ['arcana', 'investigation'],
    character: { ...base().character, class: 'Mage', stats: { str: 8, dex: 12, con: 12, int: 18, wis: 12, cha: 14 } },
  };
  const choices = buildActionChoices([
    { label: 'Inspect the warded cylinder', command: 'examine the humming chrome cylinder for rift energy', check: 'arcana', dc: 20 },
    { label: 'Question the courier', command: 'question the fox-eared courier about the cylinder', check: 'persuasion', dc: 14 },
    { label: 'Slip past the watch', command: 'slip down the alley behind the wharf', check: 'stealth', dc: 13 },
  ], mage, 'A courier drops a humming cylinder.');
  mage.actionChoices = choices;

  const cylSpec = choices[0];
  assert.equal(cylSpec.skill, 'arcana');
  assert.equal(cylSpec.modifier, 6);
  assert.ok(cylSpec.oddsLabel.includes('Arcana +6'));

  // Clicking cylinder choice by actionId with fixed d20=15 vs DC 20 MUST roll Arcana +6 = 21 (Success), NEVER Investigation +4
  const prepCyl = prepareTurnDraft({
    committedState: mage,
    command: cylSpec.command,
    options: { actionId: cylSpec.id, fixedNatural: 15 },
  });
  assert.equal(prepCyl.ok, true);
  assert.equal(prepCyl.draft.check.skill, 'arcana');
  assert.equal(prepCyl.draft.check.modifier, 6);
  assert.equal(prepCyl.draft.check.total, 21);
  assert.equal(prepCyl.draft.check.success, true);

  // Stale actionId rejected after turn advances
  const stale = prepareTurnDraft({
    committedState: { ...mage, turn: 1 },
    command: cylSpec.command,
    options: { actionId: cylSpec.id, actionSpec: cylSpec },
  });
  assert.equal(stale.ok, false);
  assert.equal(stale.stale, true);

  // Free-text intent accuracy
  const contact = interpretFreeTextIntent('track down a contact from the Silver Concord', mage);
  assert.equal(contact.skill, 'persuasion', `expected persuasion for contact, got ${contact.skill}`);

  const drawStrike = interpretFreeTextIntent('Draw my sword and attack', mage);
  assert.equal(drawStrike.checkKind, 'attack');
  assert.equal(drawStrike.followUpIntents.length, 0);

  const chain = interpretFreeTextIntent('Pick the lock, empty the chest and flee', mage);
  assert.equal(chain.skill, 'sleight_of_hand');
  assert.equal(chain.followUpIntents.length, 2);

  const gesture = interpretFreeTextIntent('smile and nod', mage);
  assert.equal(gesture.checkKind, 'free');
  assert.equal(gesture.modifier, null);
});

test('theplan §2C: closed reward, combat XP, defeated-foe, peaceful damage, and quoted-gold loopholes', () => {
  const s0 = { ...base(), resources: { gold: 10, rations: 3, torches: 2 } };

  // Empty scene refuses unrestricted loot minting
  const emptyClaim = claimEligibleReward(s0);
  assert.equal(emptyClaim.ok, false);
  assert.equal(s0.resources.gold, 10);

  // Eligible reward claims ONCE and refuses second claim
  const withCache = reducer(s0, {
    type: 'REGISTER_REWARD',
    payload: { id: 'dock_crate_1', label: 'Berth 4 Lockbox', location: 'Aurelia Crossing', gold: 25, items: [] },
  });
  const firstClaim = claimEligibleReward(withCache);
  assert.equal(firstClaim.ok, true);
  assert.equal(firstClaim.state.resources.gold, 35);
  const secondClaim = claimEligibleReward(firstClaim.state);
  assert.equal(secondClaim.ok, false);

  // Combat victory pays XP ONCE even if model emits xp: 500, and slain foe cannot strike back
  const combatState = {
    ...s0,
    xp: 0,
    character: { ...s0.character, hp: 30, maxHp: 30, stats: { str: 18, dex: 14, con: 14, int: 10, wis: 12, cha: 10 } },
    equipment: { mainhand: { id: 'sw1', name: 'Longsword', damageDie: '1d8', stats: { damage: 4 }, identified: true } },
    combat: {
      id: 'cmb_single_xp',
      active: true,
      round: 1,
      escalation: 0,
      enemies: [{ id: 'e1', name: 'Dock Cutthroat', hp: 4, maxHp: 12, ac: 10, cr: 1, attackBonus: 12, damage: '2d8+4', defeated: false }],
      nextIntent: { icon: '⚔', label: 'Strike 10 dmg' },
    },
  };
  const attackPrep = prepareTurnDraft({
    committedState: combatState,
    command: 'strike the cutthroat with my sword',
    options: { fixedNatural: 18, skipDirector: true },
  });
  assert.equal(attackPrep.draft.preResolvedPlayerHit?.defeated, true, 'player strike should defeat 4 HP foe');
  assert.equal(attackPrep.draft.resolvedEnemyTurn, null, 'defeated foe must NOT strike back');
  const victoryRes = commitTurnDraft({
    draft: attackPrep.draft,
    rawReply: 'The cutthroat drops at your feet.\n```json\n{"xp":500,"combatEnd":true}\n```',
  });
  assert.equal(victoryRes.committedState.xp, 35, 'combat victory must pay 35 XP once, ignoring model xp:500');
  assert.equal(victoryRes.committedState.character.hp, 30, 'slain foe must deal 0 damage');

  // Peaceful scene blocks unverified playerDamage and nearDeath HP slashes
  const peacePrep = prepareTurnDraft({ committedState: s0, command: 'smile and nod', options: { skipDirector: true } });
  const peaceRes = commitTurnDraft({
    draft: peacePrep.draft,
    rawReply: 'The merchant chuckles.\n```json\n{"playerDamage":12,"nearDeath":"a sudden sneeze"}\n```',
  });
  assert.equal(peaceRes.committedState.character.hp, 30, 'peaceful scene must reject unverified playerDamage and nearDeath damage');

  // Quoted, hypothetical, and NPC-to-NPC gold mentions never mint gold
  assert.equal(detectAcquiredGold('"I will pay you 20 gold if you bring the box," Halden says.'), 0);
  assert.equal(detectAcquiredGold('The clerk promised 50 gold pieces once the ship arrives.'), 0);
  assert.equal(detectAcquiredGold('The merchant paid the guard 15 gold for a pass.'), 0);
  assert.equal(detectAcquiredGold('The steel dagger costs 40 gp on the counter.'), 0);
  assert.equal(detectAcquiredGold('You pocket 18 gold coins from the pouch.'), 18);
});

test('theplan §2D: unified dawn event (DAY_BREAK, night->morning, buildDawnEvents) & v8 save migration', () => {
  const duskState = {
    ...base(),
    day: 1,
    timeOfDay: 'night',
    character: { ...base().character, hp: 14, maxHp: 30 },
    resources: { gold: 50, rations: 3, torches: 2 },
  };
  const dawnPrep = prepareTurnDraft({ committedState: duskState, command: 'watch the eastern sky brighten', options: { skipDirector: true, skipChecks: true } });
  const implicitDawn = commitTurnDraft({
    draft: dawnPrep.draft,
    rawReply: 'Dawn breaks over Aurelia Crossing.\n```json\n{"timeOfDay":"morning"}\n```',
  });
  assert.equal(implicitDawn.committedState.day, 2);
  assert.equal(implicitDawn.committedState.resources.rations, 2, 'night->morning dawn must consume daily rations');
  assert.equal(implicitDawn.committedState.character.hp, 14, 'dawn must NOT grant free Long Rest HP');
  assert.equal(implicitDawn.committedState.flags.factions_ticked_day, 2);

  // buildDawnEvents idempotently produces day & world ticks
  const { events: dawnEvs } = buildDawnEvents(duskState, { includeWorldTick: true });
  assert.ok(dawnEvs.some(e => e.type === 'INCREMENT_DAY'));
  assert.ok(dawnEvs.some(e => e.type === 'CONSUME_RESOURCES'));

  // Pre-plan v8 save missing new fields migrates cleanly and idempotently
  const legacyV8 = Store._pack(duskState);
  delete legacyV8.claimedRewards;
  delete legacyV8.availableRewards;
  delete legacyV8.npcRefusals;
  delete legacyV8.bodyAnatomy;
  delete legacyV8.campaignId;
  delete legacyV8.guidedMode;
  const restoredA = Store.restore(Store.migrate(legacyV8), []);
  const restoredB = Store.restore(Store.migrate(Store._pack(restoredA)), []);
  assert.deepEqual(restoredA.claimedRewards, {});
  assert.deepEqual(restoredA.npcRefusals, {});
  assert.equal(stableStateHash({ ...restoredA, undoStack: [], patchTimeline: [] }), stableStateHash({ ...restoredB, undoStack: [], patchTimeline: [] }));
});

test('Continue keeps the full chronicle in IndexedDB and bounds the browser fallback', async () => {
  const campaign = base();
  campaign.history = Array.from({ length: 427 }, (_, turn) => ({ type: 'narration', text: `Turn ${turn}` }));
  await Store.saveAsync('Long chronicle', 'auto', campaign);
  const copy = Store.load('Long chronicle', 'auto');
  assert.equal(copy.history.length, 300);
  assert.equal(copy.archivedHistoryCount, 127);
  const saved = await Store.loadAsync('Long chronicle', 'auto');
  assert.deepEqual(saved.history, campaign.history);
  assert.equal(saved.archivedHistoryCount, 0);
  assert.ok((await Store.adventures()).some(item => item.owner === 'Long chronicle' && item.name === 'Talia'));
});

function startGuided() {
  const state = { ...base(), guidedMode: true };
  const draft = { committedState: state, draftState: state, command: '', preEvents: [], check: null, skipStateUpdates: false };
  return commitTurnDraft({ draft, rawReply: buildDockClerkOpeningReply(state.character), options: { isOpening: true } }).committedState;
}

function guidedMove(state, move, fixedNatural = 18) {
  const choice = typeof move === 'number' ? state.actionChoices[move] : null;
  const command = choice?.command || move;
  const prep = prepareTurnDraft({ committedState: state, command, options: { fixedNatural, actionId: choice?.id } });
  assert.equal(prep.ok, true, `${command}: ${prep.reason}`);
  assert.equal(prep.draft.directorEvent, null);
  if (choice?.dc) assert.equal(prep.draft.check?.dc, choice.dc);
  const rawReply = resolveDockClerkGuidedTurn(prep.draft);
  const result = commitTurnDraft({ draft: prep.draft, rawReply });
  assert.equal(result.committedState.actionChoices.length, 3);
  return result.committedState;
}

test('Guided choices require proof, preserve alternate routes and never turn clues into items', () => {
  const start = startGuided();
  const early = guidedMove(guidedMove(start, 'spare Rusk'), 'bounty');
  assert.equal(early.resources.gold, start.resources.gold);
  assert.ok(!early.flags.rusk_spared && !early.claimedRewards[DOCK_CLERK_BOUNTY_ID]);
  const partial = guidedMove(early, 0, 1);
  assert.equal(partial.flags.cylinder_clue_found, 'berth_stamp');
  assert.equal(partial.inventory.length, start.inventory.length);
  const locked = guidedMove(partial, 'ask Guard Halden');
  assert.ok(!locked.flags.manifest_access_granted);
  const yard = guidedMove(locked, 1);
  assert.ok(yard.flags.met_rusk && !yard.flags.manifest_access_granted);
  const spared = guidedMove(yard, 1);
  assert.ok(spared.flags.rusk_spared);
  const paid = guidedMove(spared, 0);
  assert.equal(paid.resources.gold, start.resources.gold + 35);
  assert.equal(guidedMove(paid, 'bounty').resources.gold, paid.resources.gold);
  const port = guidedMove(paid, 0);
  assert.equal(port.currentLocation, 'Vespera Port');
  assert.ok(guidedMove(port, 0).flags.maren_safe);
});

test('Rift uses displayed DCs, restores mid-run, pays only once at floors 2, 4 and 6', () => {
  const crypt = guidedMove(startGuided(), 'travel to Hollowbone Crypts');
  assert.equal(crypt.currentLocation, 'Hollowbone Crypts');
  const first = guidedMove(crypt, 0);
  assert.equal(first.flags.rift_step, 1);
  assert.equal(first.actionChoices[0].dc, 10);
  assert.equal(first.actionChoices[1].dc, 14);
  const noExit = guidedMove(first, 'extract');
  assert.equal(noExit.flags.rift_step, 1);
  let current = guidedMove(first, 1, 20);
  assert.equal(current.flags.rift_shards, 5);
  const failed = guidedMove(current, 0, 1);
  assert.equal(failed.flags.rift_rope, 2);
  const slip = guidedMove(guidedMove(failed, 1), 0, 1);
  const rescued = guidedMove(slip, 0, 1);
  assert.ok(rescued.flags.rift_closed);
  assert.equal(rescued.resources.gold, first.resources.gold + 6);
  assert.deepEqual(rescued.equipment, first.equipment);
  for (const floor of [2, 4, 6]) {
    const saved = Store.restore(Store._pack(current), []);
    current = guidedMove(saved, 1, 20);
    assert.equal(current.flags.rift_step, 2 * floor);
    const paid = guidedMove(current, 0);
    assert.ok(paid.flags.rift_closed);
    assert.equal(paid.resources.gold, first.resources.gold + 15 * floor);
    assert.equal(guidedMove(paid, 'extract').resources.gold, paid.resources.gold);
    if (floor < 6) current = guidedMove(guidedMove(current, 1), 1, 20);
  }
});

test('Structured choices preserve checks, difficulty and stakes through execution', () => {
  const state = base();
  state.actionChoices = buildActionChoices([
    { command: 'Cross the talus', check: 'athletics', dc: 19, effect: 'limited', position: 'desperate', advantage: 'advantage' },
    { command: 'Investigate the wheel ruts', check: 'investigation', dc: 10 },
    { command: 'Ask the wheelwright', check: 'persuasion' },
  ], state);
  const spec = state.actionChoices[0];
  assert.equal(spec.dc, 19);
  assert.equal(spec.position, 'desperate');
  assert.equal(spec.effect, 'limited');
  assert.equal(spec.advantage, 'advantage');
  const { draft } = prepareTurnDraft({ committedState: state, command: spec.command, options: { actionId: spec.id } });
  assert.equal(draft.check.dc, 19);
});

test('theplan §4: Missing Dock Clerk proof adventure (class clues, Halden refusal, hex resist/accept, spare Rusk, single bounty, reload)', () => {
  assert.equal(getClassCylinderClue('Mage').choice.check, 'arcana');
  assert.equal(getClassCylinderClue('Rogue').choice.check, 'sleight_of_hand');
  assert.equal(getClassCylinderClue('Ranger').choice.check, 'survival');
  assert.equal(getClassCylinderClue('Warrior').choice.check, 'investigation');

  // Guided opening as Mage
  let s = {
    ...base(),
    guidedMode: true,
    proficiencyBonus: 2,
    skillProficiencies: ['arcana', 'persuasion'],
    character: { ...base().character, name: 'Mira', class: 'Mage', race: 'Human', stats: { str: 8, dex: 14, con: 12, int: 18, wis: 12, cha: 14 } },
    resources: { gold: 20, rations: 4, torches: 2 },
  };
  const openDraft = { committedState: s, draftState: s, command: '', preEvents: [], check: null, skipStateUpdates: false };
  s = commitTurnDraft({ draft: openDraft, rawReply: buildDockClerkOpeningReply(s.character), options: { isOpening: true } }).committedState;
  assert.equal(s.actionChoices[0].skill, 'arcana');

  const runGuided = (stateIn, command, fixedNatural = 16) => {
    const prep = prepareTurnDraft({ committedState: stateIn, command, options: { fixedNatural, skipDirector: true } });
    assert.equal(prep.ok, true);
    const reply = resolveDockClerkGuidedTurn(prep.draft);
    return commitTurnDraft({ draft: prep.draft, rawReply: reply }).committedState;
  };

  // Pressing Guard Halden twice without leverage stays refused!
  s = runGuided(s, 'ask Guard Halden for the manifest', 18);
  assert.equal(s.npcRefusals['guard halden::manifest']?.count, 1);
  s = runGuided(s, 'press Guard Halden for the manifest again', 19);
  assert.equal(s.npcRefusals['guard halden::manifest']?.count, 2);
  assert.ok(!s.flags.manifest_access_granted);

  // Question Vix -> gains lead -> Halden grants access & clears refusal
  s = runGuided(s, 'question Vix the Courier about Maren Voss', 16);
  assert.ok(s.flags.cylinder_clue_found);
  s = runGuided(s, 'present the courier lead to Guard Halden for the manifest', 16);
  assert.equal(s.flags.manifest_access_granted, true);
  assert.equal(s.npcRefusals['guard halden::manifest'], undefined);

  // Open cylinder -> exposes hex; test Branch A (resist -> human portrait signature unchanged) vs Branch B (embrace -> anatomy & portrait update)
  const exposed = runGuided(s, 'open the sealed brass cylinder carefully', 16);
  assert.equal(exposed.flags.cylinder_hex_exposed, true);
  const sigBefore = characterPortraitSignature(exposed.character, exposed.bodyAnatomy);

  const resisted = runGuided(exposed, 'resist and disrupt the amber fox-fire rune', 18);
  assert.equal(resisted.character.form, '');
  assert.equal(characterPortraitSignature(resisted.character, resisted.bodyAnatomy), sigBefore);

  let embraced = runGuided(exposed, 'embrace the warm amber hex and let your senses sharpen', 16);
  assert.equal(embraced.character.form, 'fox-eared adventurer');
  assert.notEqual(characterPortraitSignature(embraced.character, embraced.bodyAnatomy), sigBefore);
  assert.ok(embraced.corruption.level >= 1);

  // Spare Rusk -> reveals Vespera Port & logs NPC memory
  embraced = runGuided(embraced, 'disarm and spare Rusk at Berth 4', 17);
  assert.equal(embraced.flags.rusk_spared, true);
  assert.ok(embraced.npcMemory?.Rusk);

  // Claim Vanguard bounty ONCE -> +35 gp; claiming again pays 0 gp
  const goldBeforeBounty = embraced.resources.gold;
  embraced = runGuided(embraced, 'turn in the Berth 4 ledger at the Vanguard Guild Board for the bounty', 16);
  assert.equal(embraced.resources.gold, goldBeforeBounty + 35);
  assert.ok(embraced.claimedRewards[DOCK_CLERK_BOUNTY_ID]);
  embraced = runGuided(embraced, 'turn in the Berth 4 ledger at the Vanguard Guild Board for the bounty', 16);
  assert.equal(embraced.resources.gold, goldBeforeBounty + 35, 'bounty must pay exactly once');

  // Save/reload round-trip + recap consistency
  const reloaded = Store.restore(Store.migrate(Store._pack(embraced)), []);
  assert.equal(reloaded.claimedRewards[DOCK_CLERK_BOUNTY_ID]?.gold, 35);
  assert.equal(reloaded.flags.rusk_spared, true);
  const recap = buildStructuredRecap(reloaded);
  assert.ok(recap.includes('Aurelia Crossing') && recap.includes('Rusk'));
});

test('theplan §5: stable atlas projection, anatomy->portrait bridge, private vs public corruption, and zoneChemistry cleanup', () => {
  // 1. Discovering/revealing new nodes NEVER shifts Aurelia Crossing screen coordinates
  const g1 = clone(buildOpenWorld(555).worldGraph);
  const p1 = projectGraphToViewport(g1, 420, 640, { focusLocation: 'Aurelia Crossing' });
  const hub1 = p1.nodes.find(n => n.name === 'Aurelia Crossing');
  g1.nodes['Far Frontier'] = { name: 'Far Frontier', x: 240, y: -190, status: 'charted', environment: 'world', summary: 'Far away' };
  const p2 = projectGraphToViewport(g1, 420, 640, { focusLocation: 'Aurelia Crossing' });
  const hub2 = p2.nodes.find(n => n.name === 'Aurelia Crossing');
  assert.equal(hub1.x, hub2.x, 'Aurelia Crossing X shifted after discovering distant node');
  assert.equal(hub1.y, hub2.y, 'Aurelia Crossing Y shifted after discovering distant node');

  // 2. bodyAnatomy drives characterPortraitSignature and generateCharacterPortraitPrompt
  const hero = { name: 'Kael', race: 'Human', class: 'Ranger', form: '', formTags: [] };
  const anat0 = createAnatomyGraph(hero);
  const anat1 = applyAnatomyMutation(anat0, { id: 'fox_ears', label: 'russet fox ears', tags: ['fox ears', 'fluffy fox tail'] });
  assert.notEqual(characterPortraitSignature(hero, anat0), characterPortraitSignature(hero, anat1));
  const prompt1 = generateCharacterPortraitPrompt(hero, 'anime', anat1);
  assert.ok(prompt1.toLowerCase().includes('fox ears'));

  // 3. SET_LOCATION clears zoneChemistry
  let s = { ...base(), zoneChemistry: applyZoneChemistry(createZoneChemistryState(), 'near', 'oil').state };
  assert.ok(s.zoneChemistry);
  s = reducer(s, { type: 'SET_LOCATION', payload: { name: 'Whispering Timberline', environment: 'world' } });
  assert.equal(s.zoneChemistry, null, 'leaving location must clear stale zoneChemistry');

  // 4. Private wilderness shift raises corruption.level ONLY (churchNotoriety stays 0); populated town raises BOTH
  const wildShiftPrep = prepareTurnDraft({ committedState: s, command: 'embrace the forest hex', options: { skipDirector: true, skipChecks: true } });
  const wildRes = commitTurnDraft({
    draft: wildShiftPrep.draft,
    rawReply: 'Fox ears bloom in the empty forest.\n```json\n{"characterForm":"fox-eared adventurer"}\n```',
  });
  assert.equal(wildRes.committedState.corruption.level, 1);
  assert.equal(wildRes.committedState.corruption.churchNotoriety, 0, 'unwitnessed wilderness shift must NOT raise Church Watch');

  const townState = { ...base(), currentLocation: 'Aurelia Crossing', locationEnvironment: 'town' };
  const townShiftPrep = prepareTurnDraft({ committedState: townState, command: 'embrace the plaza hex', options: { skipDirector: true, skipChecks: true } });
  const townRes = commitTurnDraft({
    draft: townShiftPrep.draft,
    rawReply: 'Fox ears bloom in full view of Aurelia plaza.\n```json\n{"characterForm":"fox-eared adventurer"}\n```',
  });
  assert.equal(townRes.committedState.level >= 0, true);
  assert.equal(townRes.committedState.corruption.level, 1);
  assert.equal(townRes.committedState.corruption.churchNotoriety, 1, 'witnessed town shift must raise Church Watch');
});

test('Wave 2.5 audit fixes: prompt tail budget <1050 tok, transactional contract preEvents, real companion gambits, vows, and choice DC preservation', () => {
  // 1. Prompt tail stays <= 1050 tokens even at Turn 40 with active combat & quests, and never duplicates World Clocks
  const busy = {
    ...base(),
    turn: 40,
    quests: { active: [{ title: 'The Missing Dock Clerk', objectives: [{ text: 'Check Berth 4', done: false }] }], completed: [], failed: [] },
    inventory: [{ id: 'sw1', name: 'Apprentice Staff', identified: true }, { id: 'p1', name: 'Healing Potion', identified: true }],
    equipment: { mainhand: { id: 'sw1', name: 'Apprentice Staff', identified: true } },
    combat: { active: true, round: 2, escalation: 1, enemies: [{ id: 'e1', name: 'Smuggler Rusk', hp: 12, maxHp: 20, ac: 12, cr: 1 }] },
    sessionRecap: 'Day 2 at Aurelia Crossing.',
  };
  const prompt = buildTurnPrompt(busy, 'check the Berth 4 manifest');
  const tail = prompt.messages[prompt.messages.length - 1].content;
  assert.ok(estimateTokenCount(tail) <= 1050, `Volatile tail bloated to ${estimateTokenCount(tail)} tokens`);
  assert.equal((tail.match(/The Wild Hex Spreads/g) || []).length, 1, 'World clock duplicated inside volatile tail');

  // 2. Transactional contract preEvents hold quest & Guild Points inside draft until committed
  const contractStart = { ...base(), guildPoints: 0, quests: { active: [], completed: [], failed: [] } };
  const contractPrep = prepareTurnDraft({
    committedState: contractStart,
    command: 'accept guild contract',
    options: {
      skipDirector: true,
      preEvents: [
        { type: 'ADD_QUEST', payload: { title: 'Track Fox-Hex Outbreak', status: 'active', objectives: [] } },
        { type: 'ADD_GUILD_POINTS', payload: 5 },
      ],
    },
  });
  assert.equal(contractStart.guildPoints, 0, 'cancelled contract draft must not commit guildPoints');
  assert.equal(contractStart.quests.active.length, 0, 'cancelled contract draft must not commit quest');
  assert.equal(contractPrep.draft.draftState.guildPoints, 5);
  assert.equal(contractPrep.draft.draftState.quests.active.length, 1);

  // 3. Real mechanical Companion Gambits heal injured hero and damage enemies
  const injured = {
    ...base(),
    character: { ...base().character, hp: 8, maxHp: 30 },
    companions: [{ name: 'Lyra', preset: 'healer' }],
    combat: { active: true, round: 1, enemies: [{ id: 'e1', name: 'Raider', hp: 14, maxHp: 14, ac: 12, cr: 1 }] },
  };
  const healAct = executeCompanionGambit(injured.companions[0], injured, () => 0.5);
  assert.equal(healAct.kind, 'heal');
  assert.ok(healAct.heal >= 3 && healAct.heal <= 8);

  const striker = {
    ...injured,
    character: { ...base().character, hp: 28, maxHp: 30 },
    companions: [{ name: 'Bram', preset: 'vanguard' }],
  };
  const guardAct = executeCompanionGambit(striker.companions[0], striker, () => 0.5);
  assert.equal(guardAct.kind, 'guard_strike');
  assert.equal(guardAct.acBonus, 2);
  assert.ok(guardAct.damage >= 1);

  // 4. sanitizeChoice preserves explicit DC/position/effect & VOW/NPC_REFUSAL parse and commit cleanly
  const delta = sanitizeStateDelta({
    choices: [{ label: 'Study ward', command: 'study ward', check: 'arcana', dc: 19, position: 'desperate', effect: 'great' }],
    vow: { id: 'vow_maren', title: 'Find Maren Voss', boxes: 2 },
    npcRefusal: { npc: 'Guard Halden', topic: 'manifest', reason: 'No warrant', requiredLeverage: 'ledger proof' },
  });
  assert.equal(delta.choices[0].dc, 19);
  assert.equal(delta.choices[0].position, 'desperate');
  const vowPrep = prepareTurnDraft({ committedState: base(), command: 'swear to find Maren', options: { skipDirector: true, skipChecks: true } });
  const vowCommitted = commitTurnDraft({
    draft: vowPrep.draft,
    rawReply: 'You swear a solemn vow.\n```json\n' + JSON.stringify(delta) + '\n```',
  }).committedState;
  assert.equal(vowCommitted.vows.length, 1);
  assert.equal(vowCommitted.vows[0].progress, 2);
  assert.ok(vowCommitted.npcRefusals['guard halden::manifest']);
});

let passed = 0;
for (const [name, fn] of tests) {
  try {
    await fn();
    console.log(`PASS ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`FAIL ${name}\n  ${err.message}`);
  }
}
console.log(`\n${passed}/${tests.length} deep checks passed`);
await server.close();
if (passed !== tests.length) process.exitCode = 1;
