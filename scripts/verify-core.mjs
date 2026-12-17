import assert from 'node:assert/strict';
import { createServer } from 'vite';

// Vite's SSR loader lets us exercise the real ES modules without booting React.
const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => storage.has(key) ? storage.get(key) : null,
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
const { buildEncounter } = await server.ssrLoadModule('/src/services/encounters.js');
const { BESTIARY } = await server.ssrLoadModule('/src/services/systems.js');
const { Store } = await server.ssrLoadModule('/src/services/storage.js');
const { generateShop, getBuyPrice, getSellPrice, hagglePrice, SHOP_TYPES } = await server.ssrLoadModule('/src/services/economy.js');
const { rollStoryMutation } = await server.ssrLoadModule('/src/services/story-mutations.js');
const { getImageSettings, generateCharacterPortraitPrompt, generateSceneImagePrompt, setComfySettings, proseToBooruTags, randomSpeciesCoat, speakNarration } = await server.ssrLoadModule('/src/services/media.js');
const { buildNovaFurryWorkflow, buildNovaFurryNegativePrompt } = await server.ssrLoadModule('/src/services/comfyui.js');
const { setQwenTuning, buildChatBody } = await server.ssrLoadModule('/src/services/ai-config.js');
const { getRaces } = await server.ssrLoadModule('/src/data/gameData.js');
const { getRestOptions, isSafeHaven } = await server.ssrLoadModule('/src/services/rest-rules.js');
const { buildSystemPrompt } = await server.ssrLoadModule('/src/services/ai-prompt.js');
const { buildActionChoices, fallbackActionChoices, analyzeStoryMomentum, isNearDuplicateChoice, isStallingChoice, getChoiceOddsLabel } = await server.ssrLoadModule('/src/services/action-choices.js');
const { parseStateBlock, stripNarrativeArtifacts } = await server.ssrLoadModule('/src/services/ai-parser.js');
const { detectLocationChange, detectCharacterForm } = await server.ssrLoadModule('/src/services/narrative-parser.js');
const { emptyWorldGraph, recordLocationVisit, revealAtlasNode, getConnectedLocations, projectGraphToViewport, inferEnvironment } = await server.ssrLoadModule('/src/services/world-graph.js');
const { buildChronicleMemory, extractEntityContext } = await server.ssrLoadModule('/src/services/chronicle-memory.js');
const { buildOpenWorld, DEFAULT_HUB_LOCATION } = await server.ssrLoadModule('/src/engine/world-genesis.js');
const { rollDirectorEvent, advanceThreatStage, resolveWorldClockClimax } = await server.ssrLoadModule('/src/engine/director.js');
const { CREATIVE_THREATS, hydrateTemplate, pickQbnStorylet } = await server.ssrLoadModule('/src/engine/story-deck.js');
const { createSeededRng, stableStateHash } = await server.ssrLoadModule('/src/services/prng.js');
const { sanitizeStateDelta, sanitizeChoice } = await server.ssrLoadModule('/src/services/schema-gate.js');
const { computeStatePatch, applyStatePatch } = await server.ssrLoadModule('/src/services/patch-undo.js');
const { buildZipArchive } = await server.ssrLoadModule('/src/services/db.js');
const { retrieveRelevantMemories } = await server.ssrLoadModule('/src/services/rag-index.js');
const { scanProseSlop, buildSlopFeedback } = await server.ssrLoadModule('/src/services/slop-guard.js');
const { getProviderCapabilities, STATE_DELIMITER, splitDelimitedReply } = await server.ssrLoadModule('/src/services/ai-adapters.js');
const { filterVisibleSecrets, isVisibilityAllowed } = await server.ssrLoadModule('/src/services/chronicle-memory.js');
const { buildFrozenSystemPrefix } = await server.ssrLoadModule('/src/services/ai-prompt.js');
const { findTransformationStage, getActiveTransformationSummary, getNextStageInTree } = await server.ssrLoadModule('/src/services/transformations.js');
const { derivePositionAndEffect, getEnemyNextIntent, getBossVillainAction, resolveStrainFallout } = await server.ssrLoadModule('/src/services/tactical-open.js');
const { runFourInSixFactionTurns, spendFactionFavor } = await server.ssrLoadModule('/src/services/factions.js');
const { getPointcrawlRoutes, rollOverloadedHazardDie } = await server.ssrLoadModule('/src/services/world-graph.js');
const { GUILD_RANKS, maxGambitSlotsForRank, evaluateCompanionGambit, advanceSimAdventurers } = await server.ssrLoadModule('/src/services/companions.js');
const { salvageShardYield, forgeAffixOnItem, getZoneMarketMultiplier, goldToCredits, creditsToGold, ASPIRATIONAL_SINKS } = await server.ssrLoadModule('/src/services/salvage-forge.js');
const { buildMinimalPngBytes, buildCharacterCardV3Payload, writeCharacterCardPng, readCharacterCardPng, cardToSimAdventurer } = await server.ssrLoadModule('/src/services/card-interop.js');
const { validateModPack, applyJsonPatchPack } = await server.ssrLoadModule('/src/services/mod-loader.js');
const { buildPrintableChronicleHtml } = await server.ssrLoadModule('/src/services/chronicle-export.js');
const { resolveAutoAmbient } = await server.ssrLoadModule('/src/services/ambient.js');

const clone = (value) => JSON.parse(JSON.stringify(value));
const base = () => {
  const state = clone(initialState);
  state.character = { ...state.character, class: 'Warrior', hp: 30, maxHp: 30, stats: { str: 14, dex: 16, con: 12, int: 10, wis: 10, cha: 10 } };
  state.inventory = [];
  state.equipment = {};
  state.attunedItems = [];
  state.buffs = [];
  state.curses = [];
  state.armorClass = 10;
  return state;
};

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('heavy armor sets base AC and caps DEX', () => {
  let s = base();
  const plate = { id: 'plate', name: 'Plate Armor', type: 'armor', slot: 'chest', armorType: 'heavy', stats: { armor: 18 }, identified: true };
  s = { ...s, inventory: [plate] };
  s = reducer(s, { type: 'EQUIP_ITEM', payload: { slot: 'chest', itemId: 'plate' } });
  assert.equal(s.armorClass, 18);
});

test('shield adds +2, not its legacy stat', () => {
  let s = base();
  const shield = { id: 'shield', name: 'Wooden Shield', type: 'armor', slot: 'offhand', stats: { armor: 5 }, identified: true };
  s = { ...s, inventory: [shield] };
  s = reducer(s, { type: 'EQUIP_ITEM', payload: { slot: 'offhand', itemId: 'shield' } });
  assert.equal(s.armorClass, 15);
});

test('equipping preserves Mage Armor set-base buff', () => {
  let s = base();
  s = reducer(s, { type: 'ADD_BUFF', payload: { id: 'mage', name: 'Mage Armor', ac: 0, acMode: 'set', base: 13, rounds: 10 } });
  assert.equal(s.armorClass, 16);
  const shield = { id: 'shield', name: 'Shield', type: 'armor', slot: 'offhand', stats: { armor: 2 }, identified: true };
  s = { ...s, inventory: [shield] };
  s = reducer(s, { type: 'EQUIP_ITEM', payload: { slot: 'offhand', itemId: 'shield' } });
  assert.equal(s.armorClass, 18);
});

test('unidentified armor contributes nothing', () => {
  let s = base();
  const plate = { id: 'plate', name: 'Plate Armor', type: 'armor', slot: 'chest', armorType: 'heavy', stats: { armor: 18 }, identified: false };
  s = { ...s, inventory: [plate] };
  s = reducer(s, { type: 'EQUIP_ITEM', payload: { slot: 'chest', itemId: 'plate' } });
  assert.equal(s.armorClass, 13);
});

test('remove item clears equipment and attunement', () => {
  let s = base();
  s = { ...s, equipment: { chest: { id: 'plate', name: 'Plate', armorType: 'heavy', stats: { armor: 18 }, identified: true, requiresAttunement: true } }, attunedItems: ['plate'] };
  s = reducer(s, { type: 'REMOVE_ITEM', payload: 'plate' });
  assert.deepEqual(s.equipment, {});
  assert.deepEqual(s.attunedItems, []);
});

test('XP uses class hit die, proficiency and hit dice', () => {
  let s = base();
  s = { ...s, character: { ...s.character, class: 'Mage', maxHp: 100, hp: 100, stats: { ...s.character.stats, con: 10 } }, level: 1, xp: 0, proficiencyBonus: 2, hitDiceMax: 1, hitDiceCurrent: 1 };
  s = reducer(s, { type: 'ADD_XP', payload: 250 });
  assert.equal(s.level, 2);
  assert.equal(s.xp, 150);
  assert.equal(s.hitDiceMax, 2);
  assert.equal(s.character.maxHp, 104);
  s = reducer(s, { type: 'ADD_XP', payload: 1000 });
  assert.equal(s.level, 5);
  assert.equal(s.proficiencyBonus, 3);
  assert.equal(s.hitDiceMax, 5);
  assert.equal(s.character.hp, s.character.maxHp);
});

test('death saves clear when healed; damage to 0 destabilizes', () => {
  let s = base();
  s = { ...s, character: { ...s.character, hp: 5 }, deathSaves: { successes: 0, failures: 0, stable: true } };
  s = reducer(s, { type: 'DAMAGE_CHARACTER', payload: { amount: 9 } });
  assert.equal(s.character.hp, 0);
  assert.equal(s.deathSaves.stable, false);
  s = reducer(s, { type: 'UPDATE_CHARACTER', payload: { hp: 5 } });
  assert.deepEqual(s.deathSaves, { successes: 0, failures: 0, stable: false });
});

test('day and calendar each advance once', () => {
  let s = base();
  s = reducer(s, { type: 'INCREMENT_DAY' });
  assert.equal(s.day, 2);
  assert.equal(s.calendar.day, 1);
  s = reducer(s, { type: 'ADVANCE_CALENDAR', payload: 1 });
  assert.equal(s.calendar.day, 2);
});

test('progress tracks auto-create and update', () => {
  let s = base();
  s = reducer(s, { type: 'ADD_PROGRESS_TRACK', payload: { id: 'ritual', name: 'Ritual', max: 4 } });
  s = reducer(s, { type: 'UPDATE_PROGRESS_TRACK', payload: { id: 'ritual', progress: 2 } });
  assert.equal(s.progressTracks[0].progress, 2);
});

test('lore text persists and completes', () => {
  let s = base();
  s = reducer(s, { type: 'ADD_LORE_FRAGMENT', payload: { id: 'x', theme: 'test', pieces: 2, text: 'first' } });
  s = reducer(s, { type: 'REVEAL_LORE_PIECE', payload: { id: 'x', text: 'first' } });
  assert.equal(s.loreFragments[0].text, 'first');
  s = reducer(s, { type: 'REVEAL_LORE_PIECE', payload: { id: 'x', text: 'second' } });
  assert.equal(s.loreFragments[0].discovered, true);
});

test('encounters use real bestiary attack stats', () => {
  let checked = 0;
  for (let i = 0; i < 40; i++) {
    for (const enemy of buildEncounter(5, 'forest').enemies) {
      const baseMonster = Object.values(BESTIARY).find(b => b.name === enemy.name);
      if (!baseMonster?.attacks?.[0]) continue;
      assert.equal(enemy.attackBonus, baseMonster.attacks[0].hit, `${enemy.name} attack`);
      assert.equal(enemy.damage, baseMonster.attacks[0].damage, `${enemy.name} damage`);
      checked++;
    }
  }
  assert.ok(checked > 0);
});

test('corrupt save bucket is never overwritten', () => {
  const key = Store.key('CorruptTest');
  localStorage.setItem(key, '{not valid json');
  assert.throws(() => Store.save('CorruptTest', 'auto', initialState));
  assert.equal(localStorage.getItem(key), '{not valid json');
});

test('save packs mood, currency and recap', () => {
  const state = { ...clone(initialState), username: 'PackTest', history: [{ type: 'narration', text: 'x' }], narrativeMood: 'mysterious', currencyName: 'crowns', sessionRecap: 'recap' };
  Store.save('PackTest', 'auto', state);
  const loaded = Store.load('PackTest', 'auto');
  assert.equal(loaded.narrativeMood, 'mysterious');
  assert.equal(loaded.currencyName, 'crowns');
  assert.equal(loaded.sessionRecap, 'recap');
});

test('automatic illustrations are on by default and portrait prompts include the character', () => {
  localStorage.removeItem('at_auto_illustrate');
  assert.equal(getImageSettings().autoIllustrate, true);
  localStorage.setItem('at_auto_illustrate', '0');
  assert.equal(getImageSettings().autoIllustrate, false);
  localStorage.removeItem('at_auto_illustrate');
  const prompt = generateCharacterPortraitPrompt({ name: 'Mira', race: 'Elf', class: 'Mage', sex: 'Female' });
  assert.match(prompt, /full body character portrait/i);
  assert.match(prompt, /Mira/);
  assert.match(prompt, /Elf Mage/i);
});

test('system prompt allows consensual adult content and forbids abuse', () => {
  const prompt = buildSystemPrompt(
    { title: 'Test', startPrompt: 'A test chronicle.' },
    { name: 'Mira', race: 'Elf', class: 'Mage', sex: 'Female', stats: {} },
    { ...base(), storyShift: { kind: 'pivot', text: 'The page turns.' } },
  );
  assert.match(prompt, /ADULT CONTENT — 18\+/);
  assert.match(prompt, /Explicit consensual sexual content is allowed/);
  assert.match(prompt, /Never depict minors/);
  assert.match(prompt, /UNPREDICTABLE CHRONICLE/);
  assert.match(prompt, /chronicle has shifted: The page turns/);
});

test('mid-story pivots, setbacks and twists roll independently', () => {
  const state = {
    ...base(),
    story: { id: 'a', title: 'A', startPrompt: 'A' },
    sceneType: 'exploration',
    quests: { active: [{ id: 'q1', title: 'Find the reliquary' }], completed: [], failed: [] },
    resources: { gold: 40, rations: 3 },
  };
  const pivot = rollStoryMutation(state, () => 0.01);
  assert.equal(pivot.kind, 'pivot');
  assert.ok(pivot.story);
  const setback = rollStoryMutation(state, () => 0.1);
  assert.equal(setback.kind, 'setback');
  assert.equal(setback.failedQuest.title, 'Find the reliquary');
  assert.ok(setback.goldLoss > 0);
  assert.ok(setback.hpLoss > 0);
  const twist = rollStoryMutation(state, () => 0.2);
  assert.equal(twist.kind, 'twist');
  assert.equal(rollStoryMutation(state, () => 0.9), null);
});

test('shop pricing and haggling are coherent', () => {
  const shop = generateShop('Thornwall Market', 'blacksmith');
  const item = shop.items.find(i => i.damage) || shop.items[0];
  const buy = getBuyPrice(item.key, shop, 2);
  const sell = getSellPrice(item.key);
  assert.ok(buy > 0);
  assert.ok(sell > 0);
  const realRandom = Math.random;
  Math.random = () => 0.99;
  const haggled = hagglePrice(100, 0);
  Math.random = realRandom;
  assert.equal(haggled.success, true);
  assert.ok(haggled.finalPrice < 100);
});

test('action choices reject stalling, near-duplicates, and multi-turn loops', () => {
  assert.equal(isStallingChoice('Look around closely'), true);
  assert.equal(isStallingChoice('Wait and reconsider'), true);
  assert.equal(isStallingChoice('Study the signs around Blackwater Pier'), true);
  assert.equal(isStallingChoice('Move carefully through the market'), true);
  assert.equal(isStallingChoice('Read the nearest person’s intent'), true);
  assert.equal(isStallingChoice('Ask a direct question about what is happening'), true);
  assert.equal(isStallingChoice('Search for something out of place'), true);
  assert.equal(isStallingChoice('Search the reeds for the missing oar'), false);
  assert.equal(isStallingChoice('Breach the gate and press onward'), false);
  assert.equal(
    isNearDuplicateChoice('Ask the ferryman about the drowned bell', 'Question the ferryman regarding the drowned bell'),
    true,
  );
  assert.equal(
    isNearDuplicateChoice('Ask the ferryman about the drowned bell', 'Search the reeds for the missing oar'),
    false,
  );

  const state = {
    ...base(),
    currentLocation: 'Blackwater Pier',
    history: [
      { type: 'action', text: 'question the ferryman about the bell [d20: 14]' },
      { type: 'narration', text: 'The ferryman spits into the river and points toward the reed bank.' },
    ],
    actionChoices: [
      { label: 'Slip onto the moored boat', command: 'slip onto the moored boat without being seen', check: 'stealth' },
    ],
    recentChoiceHistory: [
      { label: 'Inspect the cracked lantern', command: 'inspect the cracked lantern on the post' },
    ],
    quests: { active: [{ title: 'Find the Drowned Bell' }], completed: [], failed: [] },
  };

  const built = buildActionChoices([
    { label: 'Look around', command: 'look around', check: 'perception' },
    { label: 'Ask the ferryman about the bell', command: 'ask the ferryman about the bell', check: 'insight' },
    { label: 'Inspect the cracked lantern', command: 'inspect the cracked lantern', check: 'investigation' },
  ], state, 'Rain lashes Blackwater Pier.');

  assert.equal(built.length, 3);
  const checks = new Set(built.map(c => c.check));
  assert.equal(checks.size, 3);
  for (const choice of built) {
    assert.equal(isStallingChoice(choice.command), false);
    assert.equal(isNearDuplicateChoice(choice.command, 'question the ferryman about the bell'), false);
    assert.equal(isNearDuplicateChoice(choice.command, 'inspect the cracked lantern on the post'), false);
  }

  const rejected = buildActionChoices([
    { label: 'Look more closely at the scene', command: 'look more closely at the scene', check: 'perception' },
    { label: 'Study the signs around Blackwater Pier', command: 'study the signs around Blackwater Pier', check: 'investigation' },
    { label: 'Move carefully through Blackwater Pier', command: 'move carefully through Blackwater Pier', check: 'stealth' },
    { label: 'Reconsider what you were told', command: 'reconsider what you were told', check: 'insight' },
  ], state, 'Rain lashes Blackwater Pier.');
  assert.equal(rejected.length, 3);
  assert.equal(new Set(rejected.map(choice => choice.check)).size, 3);
  for (const choice of rejected) {
    assert.equal(isStallingChoice(choice.label), false);
    assert.equal(isStallingChoice(choice.command), false);
  }

  let previous = built;
  for (let turn = 0; turn < 3; turn += 1) {
    const next = fallbackActionChoices({ ...state, turn: state.turn + turn + 1 }, 'Rain lashes Blackwater Pier.', previous);
    assert.equal(next.length, 3);
    assert.equal(new Set(next.map(choice => choice.check)).size, 3);
    for (const choice of next) {
      assert.equal(isStallingChoice(choice.command), false);
      for (const old of previous) {
        assert.equal(isNearDuplicateChoice(choice.command, old.command), false);
      }
    }
    previous = next;
  }
});

test('story momentum detects stagnation and prompt forbids repeats', () => {
  const stalledState = {
    ...base(),
    turn: 5,
    act: 1,
    currentLocation: 'Foggy Pier',
    history: [
      { type: 'action', text: 'search the pier' },
      { type: 'narration', text: 'Nothing changes.' },
      { type: 'action', text: 'search the pier again' },
      { type: 'narration', text: 'Still foggy.' },
      { type: 'action', text: 'look at the pier' },
      { type: 'narration', text: 'Only mist.' },
    ],
    recentChoiceHistory: [{ label: 'Walk along the pier', command: 'walk along the pier' }],
  };
  const momentum = analyzeStoryMomentum(stalledState);
  assert.equal(momentum.stalled, true);
  assert.equal(momentum.missingMainQuest, true);
  const prompt = buildSystemPrompt(
    { title: 'Bell', startPrompt: 'Seed', seed: { villain: 'Pale Curate', faction: 'Order of the Bell', artifact: 'Drowned Bell', secret: 'the chapel breathes' } },
    { name: 'Mira', race: 'Elf', class: 'Mage', stats: {} },
    stalledState,
  );
  assert.match(prompt, /CRITICAL STAGNATION ALERT/);
  assert.match(prompt, /FORBIDDEN REPEATS/);
  assert.match(prompt, /Pale Curate/);
  const fallbacks = fallbackActionChoices(stalledState, 'Mist hangs over the pier.');
  assert.equal(fallbacks.length, 3);
  fallbacks.forEach(c => assert.equal(isStallingChoice(c.command), false));
});

test('START_GAME seeds story threads, saves recentChoiceHistory, and parses act updates', () => {
  let s = reducer(clone(initialState), {
    type: 'START_GAME',
    payload: {
      story: {
        id: 'test_seed',
        title: 'Test Seed',
        startLocation: 'Bellmire',
        startPrompt: 'Start',
        seed: { villain: 'Pale Curate', faction: 'Bell Order', artifact: 'Drowned Bell', secret: 'hidden' },
      },
      character: { name: 'Mira', class: 'Mage', race: 'Elf', stats: { str: 8, dex: 12, con: 10, int: 16, wis: 12, cha: 10 } },
      startingItems: [],
      difficulty: 'Medium',
    },
  });
  assert.equal(s.campaignArc.antagonistName, 'Pale Curate');
  assert.equal(s.factions[0].name, 'Bell Order');
  assert.equal(s.loreFragments[0].theme, 'Drowned Bell');

  s = reducer(s, {
    type: 'SET_ACTION_CHOICES',
    payload: [
      { label: 'Follow the bell toll', command: 'follow the bell toll', check: 'survival' },
      { label: 'Challenge the curate', command: 'challenge the curate', check: 'intimidation' },
      { label: 'Decode the shrine seal', command: 'decode the shrine seal', check: 'arcana' },
    ],
  });
  assert.equal(s.recentChoiceHistory.length, 3);
  Store.save('MomentumSave', 'auto', s);
  const restored = Store.restore(Store.load('MomentumSave', 'auto'), [{ id: 'test_seed', title: 'Test Seed', startPrompt: 'Start' }]);
  assert.equal(restored.recentChoiceHistory.length, 3);

  const parsed = parseStateBlock('The bell tolls.\n```json\n{"act":2,"location":"Sunken Chapel"}\n```');
  assert.ok(parsed.updates.some(u => u.type === 'ACT' && u.value === 2));
  assert.equal(detectLocationChange('You step into the shadows with a heavy sigh.'), null);
  assert.equal(detectLocationChange('You arrive at the Sunken Chapel.'), 'Sunken Chapel');
});

test('world graph records connected locations, projects cleanly, and persists', () => {
  let g = emptyWorldGraph('Thornwall Market', 'town');
  g = recordLocationVisit(g, 'Thornwall Market', 'Drowned Chapel', { turn: 3, summary: 'A flooded stone nave.' });
  g = recordLocationVisit(g, 'Drowned Chapel', 'Ashen Keep', { turn: 6, summary: 'Ruined citadel on the ridge.' });
  assert.deepEqual(getConnectedLocations(g, 'Drowned Chapel'), ['Thornwall Market', 'Ashen Keep']);
  const proj = projectGraphToViewport(g, 420, 640, { focusLocation: 'Drowned Chapel' });
  assert.equal(proj.nodes.length, 3);
  assert.equal(proj.edges.length, 2);

  let s = reducer(clone(initialState), { type: 'SET_LOCATION', payload: { name: 'Bellmire', summary: 'Misty lakeside village.' } });
  s = reducer(s, { type: 'SET_LOCATION', payload: { name: 'Echo Cavern', summary: 'Damp cavern beneath the bluff.' } });
  assert.equal(s.worldGraph.edges.length, 1);
  Store.save('GraphSave', 'auto', { ...s, history: [{ type: 'narration', text: 'x' }] });
  const restored = Store.restore(Store.load('GraphSave', 'auto'), [{ id: 'x', title: 'X', startPrompt: 'X' }]);
  assert.equal(restored.worldGraph.edges.length, 1);
  assert.equal(restored.worldGraph.nodes['Echo Cavern'].summary, 'Damp cavern beneath the bluff.');
});

test('chronicle memory grounds NPCs, routes, and gear in prompt', () => {
  const s = {
    ...base(),
    act: 2,
    turn: 9,
    currentLocation: 'Drowned Chapel',
    worldGraph: recordLocationVisit(emptyWorldGraph('Thornwall Market'), 'Thornwall Market', 'Drowned Chapel', { turn: 5 }),
    npcMemory: { Ferryman: { relationship: 3, location: 'Thornwall Market', lastMet: 4, knowledgeAbout: ['Hides a silver key'] } },
    campaignArc: { antagonistName: 'Pale Curate', tension: 5, milestones: [] },
    inventory: [{ name: 'Lantern', identified: true }],
  };
  const mem = buildChronicleMemory(s);
  assert.match(mem, /Pale Curate/);
  assert.match(mem, /Thornwall Market/);
  assert.match(mem, /Ferryman/);
  assert.match(mem, /Lantern/);
  assert.match(extractEntityContext('Rain falls. Elara tends the forge behind the bell.', 'Elara'), /Elara tends the forge/);
  const prompt = buildSystemPrompt({ title: 'Bell', startPrompt: 'Seed' }, { name: 'Mira', race: 'Elf', class: 'Mage', stats: {} }, s);
  assert.match(prompt, /\[CANON & MEMORY\]/);
});

test('open-world genesis builds Aurelia Crossing hub, Helios-9 sci-fi city, factions, and world clocks', () => {
  const world = buildOpenWorld(4242);
  assert.equal(world.startLocation, DEFAULT_HUB_LOCATION);
  assert.equal(world.startLocation, 'Aurelia Crossing');
  assert.equal(world.worldGraph.nodes['Aurelia Crossing'].status, 'charted');
  assert.equal(world.worldGraph.nodes['Aurelia Crossing'].regionStyle, 'isekai_hub');
  assert.equal(world.worldGraph.nodes['Helios-9 Arcology'].environment, 'scifi');
  assert.equal(world.worldGraph.nodes['Helios-9 Arcology'].status, 'rumored');
  assert.equal(inferEnvironment('Helios-9 Arcology'), 'scifi');
  assert.equal(world.factions.length, 4);
  assert.equal(world.worldClocks.length, 3);
  assert.ok(Object.keys(world.worldGraph.nodes).length >= 9);

  // START_GAME with story: null auto-generates the open world
  const started = reducer(clone(initialState), {
    type: 'START_GAME',
    payload: {
      story: null,
      openWorldSeed: 4242,
      character: { name: 'Mira', class: 'Mage', race: 'Human', stats: { str: 8, dex: 12, con: 10, int: 16, wis: 12, cha: 12 } },
      startingItems: [],
      difficulty: 'Medium',
    },
  });
  assert.equal(started.currentLocation, 'Aurelia Crossing');
  assert.equal(started.worldGraph.nodes['Helios-9 Arcology'].environment, 'scifi');
  assert.equal(started.worldClocks.length, 3);
  assert.equal(started.factions.length, 4);
});

test('director engine rolls rumors, clocks, stagnation breaks, and progressive transformation encounters', () => {
  const world = buildOpenWorld(777);
  const s = {
    ...base(),
    turn: 4,
    level: 2,
    currentLocation: 'Whispering Timberline',
    locationEnvironment: 'world',
    worldGraph: world.worldGraph,
    worldClocks: world.worldClocks,
    factions: world.factions,
  };

  // Rumor event reveals an unseen atlas node
  const seq = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };
  // Sequence order: event roll, chaos roll (0.9 = no chaos), sub-roll, entity pick.
  const rumorEvt = rollDirectorEvent(s, 'explore the cedar paths', seq([0.1, 0.9, 0.1, 0.0]));
  assert.equal(rumorEvt.kind, 'rumor');
  assert.ok(rumorEvt.revealNode);
  const revealedGraph = revealAtlasNode(s.worldGraph, rumorEvt.revealNode);
  assert.equal(revealedGraph.nodes[rumorEvt.revealNode].status, 'rumored');

  // Clock tick advances a living world clock
  const clockEvt = rollDirectorEvent(s, 'inspect the border', seq([0.1, 0.9, 0.35, 0.0]));
  assert.equal(clockEvt.kind, 'clock_tick');
  assert.ok(clockEvt.clockId);

  // Creative encounter spawns non-blocking open combat with a threat trait
  const combatEvt = rollDirectorEvent(s, 'travel to Whispering Timberline', seq([0.1, 0.9, 0.6, 0.0]));
  assert.equal(combatEvt.kind, 'creative_encounter');
  assert.equal(combatEvt.spawnCombat.active, true);
  assert.equal(combatEvt.spawnCombat.openCreative, true);
  assert.ok(combatEvt.spawnCombat.threatTrait?.stages?.length >= 2);

  // Progressive transformation advances step-by-step and stops cleanly at max stage
  const foxTrait = CREATIVE_THREATS.find(t => t.id === 'feral_fox_hex');
  assert.ok(foxTrait);
  let combat = { active: true, threatTrait: foxTrait, threatStage: 0, enemies: [] };
  const totalStages = foxTrait.stages.length;
  assert.ok(totalStages >= 3);
  for (let expectedStage = 1; expectedStage <= totalStages; expectedStage += 1) {
    const stage = advanceThreatStage(combat);
    assert.equal(stage.nextStage, expectedStage);
    assert.ok(stage.form);
    assert.ok(stage.appearance.length > 10);
    combat = { ...combat, threatStage: stage.nextStage };
  }
  assert.equal(advanceThreatStage(combat), null);

  assert.equal(hydrateTemplate('Agent of {faction} near {place}', { faction: 'Helios', place: 'Aurelia' }), 'Agent of Helios near Aurelia');
});

test('reducer handles atlas reveal, world clocks, and open combat lifecycle', () => {
  let s = reducer(clone(initialState), {
    type: 'START_GAME',
    payload: { story: null, openWorldSeed: 99, character: { name: 'Kael', class: 'Rogue', race: 'Elf', stats: {} }, startingItems: [] },
  });
  s = reducer(s, { type: 'REVEAL_ATLAS_NODE', payload: { name: 'Moonthorn Glade' } });
  assert.equal(s.worldGraph.nodes['Moonthorn Glade'].status, 'rumored');
  const clockBefore = s.worldClocks[0].progress;
  s = reducer(s, { type: 'ADVANCE_WORLD_CLOCK', payload: { id: s.worldClocks[0].id, delta: 2 } });
  assert.equal(s.worldClocks[0].progress, clockBefore + 2);
  s = reducer(s, { type: 'SET_COMBAT', payload: { active: true, round: 1, threatStage: 0, enemies: [{ id: 'e1', name: 'Kitsune Trickster', hp: 20, maxHp: 20 }] } });
  assert.equal(s.combat.active, true);
  s = reducer(s, { type: 'UPDATE_COMBAT', payload: { threatStage: 1, round: 2 } });
  assert.equal(s.combat.threatStage, 1);
  s = reducer(s, { type: 'END_COMBAT' });
  assert.equal(s.combat, null);
});

test('v6 saves migrate cleanly into v8 open-world atlas, clocks, factions, and evolution state', () => {
  const legacyV6 = {
    version: 6,
    storyId: 'legacy_tale',
    storyTitle: 'Old Tale',
    character: { name: 'Rowan', race: 'Elf', class: 'Ranger', hp: 22, maxHp: 24, stats: { str: 10, dex: 16, con: 12, int: 10, wis: 14, cha: 10 } },
    history: [{ type: 'narration', text: 'You stand by the mossy crossroads.' }],
    turn: 8,
    currentLocation: 'Mossy Crossroads',
    codex: { npcs: [], locations: [{ name: 'Mossy Crossroads', description: 'An old stone marker.' }], factions: [], terms: [] },
    factions: [],
    curses: [],
    attunedItems: [],
    diceHistory: [],
    buffs: [],
  };
  const migrated = Store.migrate(clone(legacyV6));
  assert.equal(migrated.version, 8);
  assert.equal(migrated.rngSeed, 1337);
  assert.deepEqual(migrated.fate, { spark: 1, dread: 0 });
  assert.equal(migrated.restsSinceLong, 0);
  assert.equal(migrated.currentLocation, 'Mossy Crossroads');
  assert.ok(migrated.worldGraph.nodes['Aurelia Crossing']);
  assert.ok(migrated.worldGraph.nodes['Helios-9 Arcology']);
  assert.ok(migrated.worldGraph.nodes['Mossy Crossroads']);
  assert.equal(migrated.worldClocks.length, 3);
  assert.equal(migrated.factions.length, 4);
  const restored = Store.restore(clone(legacyV6), []);
  assert.equal(restored.character.name, 'Rowan');
  assert.equal(restored.history.length, 1);
  assert.equal(restored.worldClocks.length, 3);
});

test('choice odds label and open-world JSON parser fields work accurately', () => {
  const s = {
    ...base(),
    proficiencyBonus: 2,
    skillProficiencies: ['stealth'],
    curses: [{ id: 'c1', name: 'Bell Hex', effect: { kind: 'disadvantage', check: 'stealth' }, removed: false }],
  };
  const odds = getChoiceOddsLabel({ check: 'stealth' }, s);
  assert.match(odds, /stealth \+5/i);
  assert.match(odds, /Disadv/i);

  const parsed = parseStateBlock(
    'The trickster laughs and flicks her tail.\n```json\n{"enemyDamage":7,"threatStage":true,"combatEnd":false,"rumors":[{"name":"Starlight Spire","summary":"A floating observatory.","environment":"scifi"}],"clock":{"id":"clock_beast_moon","delta":1}}\n```',
  );
  assert.ok(parsed.updates.some(u => u.type === 'ENEMY_DAMAGE' && u.amount === 7));
  assert.ok(parsed.updates.some(u => u.type === 'THREAT_STAGE'));
  assert.ok(parsed.updates.some(u => u.type === 'RUMOR' && u.name === 'Starlight Spire' && u.environment === 'scifi'));
  assert.ok(parsed.updates.some(u => u.type === 'CLOCK_TICK' && u.id === 'clock_beast_moon' && u.delta === 1));
  const ended = parseStateBlock('She bows and vanishes.\n```json\n{"combatEnd":true}\n```');
  assert.ok(ended.updates.some(u => u.type === 'COMBAT_END'));
});

test('clock climax evolves finished clocks, undo restores open-world state, and Helios-9 stocks tech shop', () => {
  const world = buildOpenWorld(500);
  const climax = resolveWorldClockClimax(world.worldClocks[1]);
  assert.match(climax.climaxText, /Helios-9 Arcology/i);
  assert.equal(climax.revealNode, 'Crystal Rift Caverns');
  assert.ok(climax.nextClock.id);

  let s = reducer(clone(initialState), {
    type: 'START_GAME',
    payload: {
      story: null,
      openWorldSeed: 500,
      character: { name: 'Lyra', class: 'Warrior', race: 'Human', stats: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 10 } },
      startingItems: [{ name: 'Wooden Shield', type: 'armor', slot: 'offhand', stats: { armor: 2 }, identified: true }],
    },
  });
  // AC uses base 10 + dexMod (+1) + shield (+2) = 13 automatically on START_GAME
  assert.equal(s.armorClass, 13);

  s = reducer(s, { type: 'PUSH_UNDO_STATE', payload: { state: s } });
  s = reducer(s, { type: 'SET_LOCATION', payload: { name: 'Helios-9 Arcology', environment: 'scifi' } });
  s = reducer(s, { type: 'SET_COMBAT', payload: { active: true, round: 1, enemies: [{ id: 'x', name: 'Drone', hp: 10, maxHp: 10 }] } });
  s = reducer(s, { type: 'REPLACE_WORLD_CLOCK', payload: { id: s.worldClocks[1].id, nextClock: climax.nextClock } });
  assert.equal(s.currentLocation, 'Helios-9 Arcology');
  assert.equal(s.combat.active, true);

  s = reducer(s, { type: 'POP_UNDO_STATE' });
  assert.equal(s.currentLocation, 'Aurelia Crossing');
  assert.equal(s.combat, null);
  assert.equal(s.worldGraph.current, 'Aurelia Crossing');

  assert.equal(SHOP_TYPES.cyber_clinic.scifiOnly, true);
  const techShop = generateShop('Helios-9 Arcology', 'cyber_clinic');
  assert.ok(techShop.items.length >= 6);
});

test('Safe Haven resting gates long rests, caps short rests at two, and reports block reasons', () => {
  const town = {
    ...base(),
    currentLocation: 'Aurelia Crossing',
    locationEnvironment: 'town',
    hitDiceCurrent: 1,
    restsSinceLong: 0,
    difficulty: 'Medium',
  };
  assert.equal(isSafeHaven(town), true);
  let options = getRestOptions(town);
  assert.equal(options.safeHaven, true);
  assert.equal(options.canLongRest, true);
  assert.equal(options.canShortRest, true);
  assert.equal(options.maxShortRests, 2);

  const wilds = { ...town, currentLocation: 'Whispering Timberline', locationEnvironment: 'world' };
  assert.equal(isSafeHaven(wilds), false);
  options = getRestOptions(wilds);
  assert.equal(options.canLongRest, false);
  assert.match(options.longRestBlockedReason, /Safe Haven|Safehouse/i);
  assert.equal(options.canShortRest, true);

  options = getRestOptions({ ...town, restsSinceLong: 2 });
  assert.equal(options.canShortRest, false);
  assert.match(options.shortRestBlockedReason, /Two short rests/i);

  options = getRestOptions({ ...town, hitDiceCurrent: 0 });
  assert.equal(options.canShortRest, false);
  assert.match(options.shortRestBlockedReason, /no hit dice/i);

  options = getRestOptions({ ...wilds, difficulty: 'Easy', restsSinceLong: 5 });
  assert.equal(options.canLongRest, true);
  assert.equal(options.canShortRest, true);
});

test('browser TTS fallback accepts callback options and finishes cleanly', () => {
  const oldWindow = globalThis.window;
  const oldUtterance = globalThis.SpeechSynthesisUtterance;
  let spoken = null;
  let ended = false;
  globalThis.window = {
    location: { href: 'http://localhost:5173/' },
    speechSynthesis: {
      cancel() {},
      getVoices() { return [{ name: 'Mock Voice' }]; },
      speak(utterance) { spoken = utterance; utterance.onend?.(); },
    },
  };
  globalThis.SpeechSynthesisUtterance = function MockUtterance(text) {
    this.text = text;
  };
  try {
    const result = speakNarration('The lantern gutters.', { onEnd: () => { ended = true; } });
    assert.equal(result, true);
    assert.equal(spoken.text, 'The lantern gutters.');
    assert.equal(ended, true);
  } finally {
    globalThis.window = oldWindow;
    globalThis.SpeechSynthesisUtterance = oldUtterance;
  }
});

test('mulberry32 PRNG and buildOpenWorld produce byte-identical deterministic hashes', () => {
  const r1 = createSeededRng(777);
  const r2 = createSeededRng(777);
  const seq1 = Array.from({ length: 8 }, () => Math.floor(r1() * 1000));
  const seq2 = Array.from({ length: 8 }, () => Math.floor(r2() * 1000));
  assert.deepEqual(seq1, seq2);

  const w1 = buildOpenWorld(4242);
  const w2 = buildOpenWorld(4242);
  assert.equal(stableStateHash(w1), stableStateHash(w2));
  assert.ok(w1.simAdventurers.length >= 6);
});

test('schema-gate sanitizes hostile AI deltas and malformed choices', () => {
  const cleanChoice = sanitizeChoice({ label: 'Sneak <script>bad</script>', command: 'sneak past', check: 'STEALTH' });
  assert.equal(cleanChoice.check, 'stealth');
  assert.ok(!cleanChoice.label.includes('<script>'));

  const clamped = sanitizeStateDelta({
    hp: 999999,
    gold: -999999,
    strain: { track: 'bogus', delta: 99 },
    sparkDelta: 50,
    dreadDelta: -40,
  });
  assert.equal(clamped.hp, 500);
  assert.equal(clamped.gold, -500);
  assert.equal(clamped.strain, undefined);
  assert.equal(clamped.sparkDelta, 3);
  assert.equal(clamped.dreadDelta, -5);
});

test('JSON patch undo/redo and timeline branching restore exact pre-turn state', () => {
  let s = reducer(clone(initialState), {
    type: 'START_GAME',
    payload: {
      openWorldSeed: 101,
      character: { name: 'Kael', class: 'Rogue', race: 'Human', stats: { str: 10, dex: 16, con: 12, int: 12, wis: 10, cha: 12 } },
    },
  });
  const beforeT1 = clone(s);
  s = reducer(s, { type: 'ADD_ACTION', payload: { text: 'Inspect plaza' } });
  s = reducer(s, { type: 'ADJUST_RESOURCE', payload: { resource: 'gold', delta: -15 } });
  s = reducer(s, { type: 'COMMIT_TURN_PATCH', payload: { beforeState: beforeT1, label: 'Plaza inspect' } });
  assert.equal(s.patchTimeline.length, 1);
  assert.equal(s.resources.gold, beforeT1.resources.gold - 15);

  const patch = computeStatePatch(beforeT1, s);
  const reverted = applyStatePatch(s, patch.inverse);
  assert.equal(reverted.resources.gold, beforeT1.resources.gold);

  s = reducer(s, { type: 'FORK_TIMELINE', payload: { turn: 0, label: 'Alt Plaza' } });
  assert.ok(s.timelineBranches.length >= 2);
  assert.equal(s.resources.gold, beforeT1.resources.gold);
});

test('buildZipArchive builds a valid PKZip binary container with JSON + media blobs', () => {
  const zip = buildZipArchive([
    { name: 'campaign.json', data: new TextEncoder().encode(JSON.stringify({ ok: true })) },
    { name: 'readme.txt', data: new TextEncoder().encode('Arcane Text Export') },
  ]);
  assert.equal(zip[0], 0x50); // P
  assert.equal(zip[1], 0x4b); // K
  assert.ok(zip.length > 90);
});

test('frozen KV prompt prefix stays byte-identical across HP and location shifts', () => {
  const baseSys = { ...base(), character: { ...base().character, name: 'Iris' }, worldName: 'Aethelgard' };
  const p1 = buildFrozenSystemPrefix({ ...baseSys, character: { ...baseSys.character, hp: 30 }, turn: 1 });
  const p2 = buildFrozenSystemPrefix({ ...baseSys, character: { ...baseSys.character, hp: 4 }, turn: 19, currentLocation: 'Helios-9 Arcology' });
  assert.equal(p1, p2);
});

test('visibility-tagged memory strips unrevealed curses and engine_hidden NPC facts', () => {
  const s = {
    ...base(),
    curses: [{ id: 'c_sec', name: 'Shadowfang Hex', description: 'Drains charisma at dusk', revealed: false, removed: false }],
    visibilityTags: { npcs: { secret_assassin: 'engine_hidden', open_merchant: 'player_known' } },
  };
  assert.equal(isVisibilityAllowed('public'), true);
  assert.equal(isVisibilityAllowed('player_known'), true);
  assert.equal(isVisibilityAllowed('engine_hidden'), false);
  const blocked = filterVisibleSecrets(s);
  assert.ok(blocked.includes('Shadowfang Hex'));
  assert.ok(blocked.includes('secret_assassin'));
  const mem = buildChronicleMemory(s, 'Shadowfang secret_assassin');
  assert.ok(!mem.includes('Shadowfang Hex'));
  assert.ok(!mem.includes('secret_assassin'));
});

test('zero-VRAM hybrid RAG ranks relevant NPC/location memories in top results', () => {
  const s = {
    ...base(),
    codex: {
      npcs: [
        { name: 'Lyra Voss', description: 'Syndicate cipher broker in Vespera docks.' },
        { name: 'Elder Bram', description: 'Herbalist in Whispering Timberline.' },
      ],
      locations: [{ name: 'Helios-9 Arcology', description: 'Neon magitek sky-spire powered by Rift cells.' }],
      factions: [],
      terms: [],
    },
    causalEvents: [
      { subject: 'Hero', verb: 'traded', object: 'Rift telemetry core with Lyra Voss', turn: 6 },
    ],
  };
  const hits = retrieveRelevantMemories(s, 'Lyra Voss syndicate cipher', { limit: 3 });
  assert.ok(hits.length >= 1);
  assert.ok(hits[0].text.toLowerCase().includes('lyra voss'));
});

test('anti-slop scanner catches Tier-1 clichés and prose-first delimiter splits cleanly', () => {
  const dirty = scanProseSlop('Her eyes widened as her breath hitched inside the tapestry of shadows. It was not magic — it was destiny.');
  assert.equal(dirty.clean, false);
  assert.ok(dirty.hitCount >= 3);
  assert.ok(buildSlopFeedback({ lastIssues: dirty.issues }).includes('Prose refinement'));

  const caps = getProviderCapabilities('qwen');
  assert.equal(caps.supportsKvSlotSave, true);
  const delimitedReply = `Rain tapped the brass shutters.\n${STATE_DELIMITER}\n{"mood":"tense","sparkDelta":1}`;
  const split = splitDelimitedReply(delimitedReply);
  assert.equal(split.hasDelimiter, true);
  assert.equal(split.prose, 'Rain tapped the brass shutters.');
  assert.ok(split.deltaRaw.includes('"sparkDelta":1'));
  const parsedDelim = parseStateBlock(delimitedReply);
  assert.ok(parsedDelim.updates.some(u => u.type === 'SPARK_DELTA' && u.delta === 1));
});

test('4-stage transformation trees pair Boons with Flaws and feed img2img progression', () => {
  const stage2 = findTransformationStage('half-fox beastfolk');
  assert.equal(stage2.stage, 2);
  assert.equal(stage2.denoise, 0.55);
  const summary = getActiveTransformationSummary({ form: 'half-fox beastfolk' });
  assert.ok(summary.boon && summary.flaw);
  const nextStage = getNextStageInTree(summary.treeId, summary.stage);
  assert.equal(nextStage.stage, 3);
  assert.equal(nextStage.form, 'red fox');
});

test('tactical combat helpers compute Position/Effect, Intents, Boss Actions, and Strain Fallout', () => {
  const pe = derivePositionAndEffect('charge the chrome sentinel recklessly', { level: 2, character: { hp: 5, maxHp: 20 } });
  assert.equal(pe.position, 'desperate');
  assert.equal(pe.effect, 'great');

  const intent = getEnemyNextIntent({ cr: 2 }, 2, { id: 'feral_fox_hex', name: "Vixen's Wild Hex" });
  assert.ok(intent.label.includes('+1 Stage'));
  assert.ok(getBossVillainAction(1, { cr: 4, name: 'Rift Warden' }).includes('high ground'));

  const fallout = resolveStrainFallout('hex', 6, () => 0.1);
  assert.equal(fallout.tier, 'Severe');
  assert.equal(fallout.track, 'hex');
});

test('QBN storylets filter cleanly on prerequisites and weights', () => {
  const b = base();
  const s = { ...b, character: { ...b.character, formTags: ['fox'] }, locationEnvironment: 'forest', currentLocation: 'Whispering Timberline', turn: 5 };
  const picked = pickQbnStorylet(s, 'forest', {}, () => 0.25);
  assert.equal(picked.id, 'qbn_fox_shrine_welcome');
  assert.ok(picked.text.length > 20);
});

test('4-in-6 faction clock turns advance agendas, trigger zone states, and spend favor', () => {
  const world = buildOpenWorld(123);
  const seeded = createSeededRng(99);
  const res = runFourInSixFactionTurns(world.factions, () => seeded());
  assert.equal(res.factions.length, world.factions.length);
  const okPact = spendFactionFavor({ ...res.factions[0], standing: 4 }, 2, 'rumor');
  assert.equal(okPact.ok, true);
  assert.equal(okPact.nextStanding, 2);
  const failPact = spendFactionFavor({ ...res.factions[0], standing: 0 }, 2, 'rumor');
  assert.equal(failPact.ok, false);
});

test('pointcrawl incomparable routes and overloaded hazard die stay bounded', () => {
  const world = buildOpenWorld(2026);
  const routes = getPointcrawlRoutes(world.worldGraph, 'Aurelia Crossing', 'Helios-9 Arcology');
  assert.equal(routes.length, 2);
  assert.ok(routes[0].goldCost > 0 && routes[1].goldCost === 0);
  const hz = rollOverloadedHazardDie(() => 0.99);
  assert.equal(hz.roll, 6);
  assert.equal(hz.kind, 'discovery');
});

test('companion gambits scale from 2 to 5 slots with Guild Rank and SimAdventurers roam', () => {
  assert.equal(maxGambitSlotsForRank('Copper'), 2);
  assert.equal(maxGambitSlotsForRank('Gold'), 4);
  assert.equal(maxGambitSlotsForRank('Mithril'), 5);
  assert.equal(GUILD_RANKS.length, 6);

  const world = buildOpenWorld(321);
  const sim0 = world.simAdventurers[0];
  const simAction = evaluateCompanionGambit(
    { name: sim0.name, preset: 'healer' },
    { guildRank: 'Copper', character: { hp: 4, maxHp: 20 }, strain: { body: 0 }, combat: { round: 1 } },
  );
  assert.equal(simAction.rule.trigger, 'ally_low');
  const roamed = advanceSimAdventurers(world.simAdventurers, world.worldGraph, () => 0.1);
  assert.equal(roamed.length, world.simAdventurers.length);
});

test('salvage-to-shards strictly prevents infinite buy-craft-sell arbitrage and converts gp<->credits', () => {
  const item = { id: 'sw_1', name: 'Iron Shortsword', type: 'weapon', rarity: 'common', value: 20, stats: { damage: 6 } };
  const sy = salvageShardYield(item);
  assert.ok(sy.shardValueEstimate <= item.value * 0.45);
  assert.ok(ASPIRATIONAL_SINKS.some(k => k.cost === 600));

  const forged = forgeAffixOnItem(item, 'keen_iron', { iron: 3 }, 30);
  assert.equal(forged.ok, true);
  assert.ok(forged.updatedItem.name.startsWith('Tempered '));
  assert.equal(forged.updatedItem.stats.damage, 8);
  assert.equal(getZoneMarketMultiplier('blockaded'), 1.35);
  assert.equal(goldToCredits(10, 1.2), 12);
  assert.equal(creditsToGold(12, 1.2), 10);
});

test('SillyTavern CCv3/CCv2 PNG card interop round-trips character metadata cleanly', () => {
  const s = { ...base(), level: 4, currentLocation: 'Vespera Port', character: { ...base().character, name: 'Vexia', form: 'half-fox beastfolk' } };
  const pngBytes = writeCharacterCardPng(buildMinimalPngBytes(), buildCharacterCardV3Payload(s));
  const parsed = readCharacterCardPng(pngBytes);
  assert.equal(parsed.data.name, 'Vexia');
  assert.equal(parsed.data.extensions.arcaneText.form, 'half-fox beastfolk');
  const sim = cardToSimAdventurer(parsed);
  assert.equal(sim.name, 'Vexia');
  assert.equal(sim.fromCard, true);
});

test('declarative JSON Def Patch Packs validate cleanly and mutate world defs safely', () => {
  const rawPack = {
    id: 'skyline_mod',
    name: 'Skyline Expansion',
    version: '1.1',
    patches: [
      { op: 'add', target: 'places', patch: { id: 'cloud_pier', name: 'Cloud Pier', environment: 'scifi' } },
      { op: 'replace', target: 'races', id: 'human', patch: { bonus: '+1 Guild Rep' } },
    ],
  };
  const check = validateModPack(rawPack);
  assert.equal(check.ok, true);
  const patched = applyJsonPatchPack({ places: [], races: [{ id: 'human', name: 'Human', bonus: '' }] }, check.pack);
  assert.equal(patched.places.length, 1);
  assert.equal(patched.races[0].bonus, '+1 Guild Rep');
});

test('printable HTML chronicle export & biome-adaptive ambient soundscape resolve cleanly', () => {
  const html = buildPrintableChronicleHtml({
    character: { name: 'Aurelius', race: 'Elf', class: 'Mage', form: 'Human' },
    history: [{ type: 'action', text: 'Enter plaza' }, { type: 'narration', text: 'Lanterns glow.' }],
    vows: [{ title: 'Protect Aurelia', progress: 4, max: 10 }],
  });
  assert.ok(html.includes('Aurelius'));
  assert.ok(html.includes('Protect Aurelia'));
  assert.ok(html.includes('@media print'));
  assert.equal(resolveAutoAmbient('scifi', 'clear'), 'scifi');
  assert.equal(resolveAutoAmbient('port', 'clear'), 'harbor');
  assert.equal(resolveAutoAmbient('town', 'rainstorm'), 'rain');
});

test('Nova Furry XL Illustrious workflows, dynamic negative prompts, LoRA & img2img wire cleanly', () => {
  const foxPrompt = generateCharacterPortraitPrompt({ name: 'Kael', race: 'Kitsune', class: 'Rogue', sex: 'Male' });
  assert.ok(foxPrompt.includes('furry, anthro, fox'));
  assert.ok(foxPrompt.includes('full body character portrait'));
  const negFox = buildNovaFurryNegativePrompt(foxPrompt);
  assert.ok(negFox.includes('human'));
  assert.ok(!negFox.includes('multiple tails'));

  const scifiScene = generateSceneImagePrompt('Neon alleys shimmer.', 'Kael', 'Helios-9 Arcology', 'rain', undefined, 'horned drakkin');
  const negScifi = buildNovaFurryNegativePrompt(scifiScene);
  assert.ok(!negScifi.includes('modern, futuristic'));

  const wf = buildNovaFurryWorkflow(foxPrompt, {
    width: 832,
    height: 1216,
    steps: 28,
    cfg: 4.5,
    loraName: 'fur_fantasy_il.safetensors',
    loraStrength: 0.8,
    hiresFix: false,
    sourceImageFilename: 'base_kael.webp',
    denoise: 0.55,
  });
  assert.equal(wf[1].class_type, 'CheckpointLoaderSimple');
  assert.equal(wf[1].inputs.ckpt_name, 'novaFurryXL_ilV180A.safetensors');
  assert.equal(wf[3].class_type, 'LoraLoader');
  assert.equal(wf[6].class_type, 'LoadImage');
  assert.equal(wf[8].inputs.denoise, 0.55);
  assert.equal(wf[8].inputs.cfg, 4.5);

  const wfHires = buildNovaFurryWorkflow(foxPrompt, { width: 832, height: 1216, steps: 24, cfg: 4.5, hiresFix: true });
  assert.equal(wfHires[11].class_type, 'LatentUpscaleBy');
  assert.equal(wfHires[11].inputs.scale_by, 1.25);
  assert.equal(wfHires[12].class_type, 'KSampler');
  assert.equal(wfHires[12].inputs.denoise, 0.42);
  setComfySettings({ provider: 'nova_furry_xl' });
});

test('proseToBooruTags, randomSpeciesCoat, and mature/transformation fallback choices work accurately', () => {
  const booru = proseToBooruTags('Steam fills the bathhouse pool as Kael leans in for a kiss.', 'Aurelia Crossing', 'rain', 'kitsune');
  assert.ok(booru.includes('hot springs'));
  assert.ok(booru.includes('intimate pose'));
  assert.ok(booru.includes('rain'));

  const foxCoat = randomSpeciesCoat('Kitsune', () => 0.1);
  const dragonCoat = randomSpeciesCoat('Drakkin', () => 0.1);
  assert.ok(foxCoat.includes('fur'));
  assert.ok(dragonCoat.includes('scales'));

  const bathChoices = fallbackActionChoices(base(), 'Warm steam fills the velvet bathhouse pool as their tail brushes yours.');
  assert.equal(bathChoices.length, 3);
  assert.ok(bathChoices.some(c => c.check === 'persuasion' || c.check === 'performance'));

  const tfChoices = fallbackActionChoices(base(), 'A crimson hex causes sleek fur and claws to spread across your arms.');
  assert.equal(tfChoices.length, 3);
  assert.ok(tfChoices.some(c => c.command.includes('transformation')));
});

test('furry SimAdventurers, duo scene prompts, and prose form detection align seamlessly', () => {
  const world = buildOpenWorld(555);
  assert.ok(world.simAdventurers.every(s => s.species && s.coat));
  const sim = world.simAdventurers[0];
  const duoScene = generateSceneImagePrompt(
    `${sim.name} steps beside you by the tavern hearth.`,
    'Vael',
    'Aurelia Crossing',
    'clear',
    undefined,
    'Kitsune',
    '',
    'russet-copper fur',
    [sim],
  );
  assert.ok(duoScene.includes('duo, 2characters'));
  assert.ok(duoScene.includes(sim.name));

  const sysWithComp = buildSystemPrompt({ title: 'T', startPrompt: 'GM' }, base().character, { ...base(), companions: [sim] });
  assert.ok(sysWithComp.includes(sim.species));

  assert.equal(detectCharacterForm('Warm sleek fur coats your frame as claws click, shifting you into a velvet pantherid.'), 'velvet pantherid');
  assert.equal(detectCharacterForm('Molten scales unfurl across your shoulders as you transform into a horned drakkin.'), 'horned drakkin');
});

test('Qwen4-Heretic sampling presets, <think> stripping, and furry races/transformations align', () => {
  const deep = setQwenTuning({ mode: 'deep_campaign' });
  assert.equal(deep.thinking, true);
  const body = buildChatBody({ provider: 'qwen', model: 'Qwen4-35B-A3B', noThinking: true }, { messages: [] });
  assert.equal(body.reasoning_effort, 'low');
  assert.equal(body.chat_template_kwargs.enable_thinking, true);
  assert.ok(body.max_tokens >= 2200);
  setQwenTuning({ mode: 'furry_rp' });

  const stripped = stripNarrativeArtifacts('<think>planning furry ambush</think>\nMoonlight spills through cedar branches.');
  assert.equal(stripped, 'Moonlight spills through cedar branches.');
  const partialThink = stripNarrativeArtifacts('Partial intro\n<think>still thinking');
  assert.equal(partialThink, 'Partial intro');

  const parsedTags = parseStateBlock('Tail flicks.\n<<<ARCANE_STATE_DELTA>>>\n{"imageTags":"1girl, furry, kitsune, moonlight"}');
  assert.ok(parsedTags.updates.some(u => u.type === 'IMAGE_TAGS' && u.value.includes('kitsune')));

  const races = getRaces().map(r => r.name);
  for (const name of ['Kitsune', 'Wolfkin', 'Felinid', 'Drakkin', 'Stagkin', 'Aven']) {
    assert.ok(races.includes(name), `missing furry race ${name}`);
  }
  assert.ok(findTransformationStage('velvet pantherid'));
  assert.ok(findTransformationStage('horned drakkin'));
});

let passed = 0;
for (const [name, fn] of tests) {
  try {
    fn();
    console.log(`PASS ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL ${name}\n  ${err.message}`);
  }
}
console.log(`\n${passed}/${tests.length} checks passed`);
await server.close();
if (passed !== tests.length) process.exitCode = 1;
