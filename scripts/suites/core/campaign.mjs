export async function runCampaign({
  test, base, analyzeStoryMomentum, assert, buildSystemPrompt,
  fallbackActionChoices, isStallingChoice, reducer, clone, initialState,
  Store, parseStateBlock, detectLocationChange, detectNpcMentions, buildActionChoices,
  recoverPlace, prepareTurnDraft, buildTurnPrompt, emptyWorldGraph, recordLocationVisit,
  getConnectedLocations, projectGraphToViewport, buildChronicleMemory, extractEntityContext, buildOpenWorld,
  DEFAULT_HUB_LOCATION, inferEnvironment, rollDirectorEvent, revealAtlasNode, CREATIVE_THREATS,
  advanceThreatStage, hydrateTemplate, getChoiceOddsLabel,
}) {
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
  assert.match(prompt, /PACING NUDGE/);
  assert.doesNotMatch(prompt, /CRITICAL STAGNATION ALERT/);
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

test('scenery stays scenery and explicit speakers keep their names', () => {
  assert.equal(detectLocationChange('At its center sits a shallow clay dish.'), null);
  assert.equal(detectLocationChange('You reach for the rope.'), null);
  assert.equal(detectLocationChange('You enter the Sunken Chapel.'), 'Sunken Chapel');
  assert.deepEqual(detectNpcMentions('The grass whispers. The marsh is still.', [{name:'Ash'}, {name:'Grass'}]), []);
  assert.equal(detectNpcMentions('A man named Hask waits.')[0].name, 'Hask');
  const state = { ...base(), codex: { npcs: [{name:'grass'}, {name:'Ottilie'}] } };
  const choices = buildActionChoices([], state, 'Ottilie studied the cut rope. The grass whispers beside the stair.');
  assert.ok(choices.some(c => c.command.includes('Ottilie') && c.command.includes('rope')));
  assert.ok(choices.every(c => !c.command.includes('grass')));
});

test('legacy place recovery preserves prose and does not invent a new route', () => {
  const bad = 'Sits a shallow clay dish';
  const save = { currentLocation: bad, history: [{sceneMeta:{location:'Fox Hollow'}}, {sceneMeta:{location:bad}}],
    worldGraph: { current: bad, nodes: { [bad]: {name:bad}, 'Fox Hollow': {name:'Fox Hollow'} }, edges: [{from:bad,to:'Fox Hollow'}] } };
  const safe = recoverPlace(save);
  assert.equal(safe.currentLocation, 'Fox Hollow');
  assert.equal(safe.worldGraph.current, safe.currentLocation);
  assert.equal(safe.worldGraph.edges.length, 0);
  assert.equal(safe.history, save.history);
  assert.ok(save.worldGraph.nodes[bad]);
  assert.equal(recoverPlace(safe), safe);
  const old = { ...base(), ...save, combatStyle: 'story' };
  const prepared = prepareTurnDraft({ committedState: old, command: 'oki lets go' });
  assert.equal(prepared.draft.draftState.currentLocation, 'Fox Hollow');
  assert.equal(old.currentLocation, bad);
});

test('a late turn keeps the previous scene and separates intent from recent game logs', () => {
  const history = [
    { type:'narration', text:'The missing tally belonged to Ottilie.' },
    { type:'narration', text:'Rain. '.repeat(1300) },
    { type:'action', text:'watch the stair [d20: 8]' },
    { type:'narration', text:'Hask braced the post. The rope creaked.' },
    { type:'system', text:'internal roll notice'.repeat(30) },
    { type:'action', text:'oki lets go' },
  ];
  const state = { ...base(), history, turn:94 };
  const { messages } = buildTurnPrompt(state, 'oki lets go');
  assert.match(messages.at(-1).content, /set off together/);
  assert.match(messages.at(-2).content, /rope creaked/);
  assert.doesNotMatch(JSON.stringify(messages), /Begin the chronicle in Aurelia Crossing|internal roll notice/);
  assert.match(buildTurnPrompt(state, 'ask about the tally').messages.at(-1).content, /missing tally belonged to Ottilie/);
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
  assert.equal(world.factions.length, 5);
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
  assert.equal(started.factions.length, 5);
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
  assert.equal(migrated.factions.length, 5);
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

}
