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
const { derivePositionAndEffect, getEnemyNextIntent, getBossVillainAction, resolveStrainFallout } = await server.ssrLoadModule('/src/services/tactical-open.js');
const { TRANSFORMATION_TREES, findTransformationStage, getActiveTransformationSummary, getNextStageInTree } = await server.ssrLoadModule('/src/services/transformations.js');
const { runFourInSixFactionTurns } = await server.ssrLoadModule('/src/services/factions.js');
const { getPointcrawlRoutes, rollOverloadedHazardDie } = await server.ssrLoadModule('/src/services/world-graph.js');
const { salvageShardYield, forgeAffixOnItem, FORGE_AFFIXES, goldToCredits, creditsToGold } = await server.ssrLoadModule('/src/services/salvage-forge.js');
const { maxGambitSlotsForRank, evaluateCompanionGambit, advanceSimAdventurers } = await server.ssrLoadModule('/src/services/companions.js');
const { buildPrintableChronicleHtml } = await server.ssrLoadModule('/src/services/chronicle-export.js');
const { buildMinimalPngBytes, buildCharacterCardV3Payload, writeCharacterCardPng, readCharacterCardPng, cardToSimAdventurer } = await server.ssrLoadModule('/src/services/card-interop.js');
const { validateModPack, applyJsonPatchPack } = await server.ssrLoadModule('/src/services/mod-loader.js');
const { scanProseSlop, buildSlopFeedback, TIER1_SLOP_PHRASES } = await server.ssrLoadModule('/src/services/slop-guard.js');
const { retrieveRelevantMemories, buildMemoryDocuments } = await server.ssrLoadModule('/src/services/rag-index.js');
const { resolveAutoAmbient } = await server.ssrLoadModule('/src/services/ambient.js');
const { getRestOptions } = await server.ssrLoadModule('/src/services/rest-rules.js');
const { rollDirectorEvent } = await server.ssrLoadModule('/src/engine/director.js');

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
