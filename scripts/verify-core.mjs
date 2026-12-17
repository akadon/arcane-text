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
const { getImageSettings, generateCharacterPortraitPrompt } = await server.ssrLoadModule('/src/services/media.js');
const { buildSystemPrompt } = await server.ssrLoadModule('/src/services/ai-prompt.js');
const { buildActionChoices, fallbackActionChoices, analyzeStoryMomentum, isNearDuplicateChoice, isStallingChoice, getChoiceOddsLabel } = await server.ssrLoadModule('/src/services/action-choices.js');
const { parseStateBlock } = await server.ssrLoadModule('/src/services/ai-parser.js');
const { detectLocationChange } = await server.ssrLoadModule('/src/services/narrative-parser.js');
const { emptyWorldGraph, recordLocationVisit, revealAtlasNode, getConnectedLocations, projectGraphToViewport, inferEnvironment } = await server.ssrLoadModule('/src/services/world-graph.js');
const { buildChronicleMemory, extractEntityContext } = await server.ssrLoadModule('/src/services/chronicle-memory.js');
const { buildOpenWorld, DEFAULT_HUB_LOCATION } = await server.ssrLoadModule('/src/engine/world-genesis.js');
const { rollDirectorEvent, advanceThreatStage, resolveWorldClockClimax } = await server.ssrLoadModule('/src/engine/director.js');
const { CREATIVE_THREATS, hydrateTemplate } = await server.ssrLoadModule('/src/engine/story-deck.js');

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
  const rumorEvt = rollDirectorEvent(s, 'explore the cedar paths', seq([0.1, 0.1, 0.0]));
  assert.equal(rumorEvt.kind, 'rumor');
  assert.ok(rumorEvt.revealNode);
  const revealedGraph = revealAtlasNode(s.worldGraph, rumorEvt.revealNode);
  assert.equal(revealedGraph.nodes[rumorEvt.revealNode].status, 'rumored');

  // Clock tick advances a living world clock
  const clockEvt = rollDirectorEvent(s, 'inspect the border', seq([0.1, 0.35, 0.0]));
  assert.equal(clockEvt.kind, 'clock_tick');
  assert.ok(clockEvt.clockId);

  // Creative encounter spawns non-blocking open combat with a threat trait
  const combatEvt = rollDirectorEvent(s, 'travel to Whispering Timberline', seq([0.1, 0.6, 0.0]));
  assert.equal(combatEvt.kind, 'creative_encounter');
  assert.equal(combatEvt.spawnCombat.active, true);
  assert.equal(combatEvt.spawnCombat.openCreative, true);
  assert.ok(combatEvt.spawnCombat.threatTrait?.stages?.length >= 2);

  // Progressive transformation advances step-by-step and stops cleanly at max stage
  const foxTrait = CREATIVE_THREATS.find(t => t.id === 'feral_fox_hex');
  assert.ok(foxTrait);
  let combat = { active: true, threatTrait: foxTrait, threatStage: 0, enemies: [] };
  const stage1 = advanceThreatStage(combat);
  assert.equal(stage1.nextStage, 1);
  assert.match(stage1.form, /fox/i);
  assert.ok(stage1.appearance.length > 10);
  combat = { ...combat, threatStage: stage1.nextStage };
  const stage2 = advanceThreatStage(combat);
  assert.equal(stage2.nextStage, 2);
  combat = { ...combat, threatStage: stage2.nextStage };
  const stage3 = advanceThreatStage(combat);
  assert.equal(stage3.nextStage, 3);
  combat = { ...combat, threatStage: stage3.nextStage };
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

test('v6 saves migrate cleanly into v7 open-world atlas, clocks, and factions', () => {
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
  assert.equal(migrated.version, 7);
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
