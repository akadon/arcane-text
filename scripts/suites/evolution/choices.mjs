export async function runChoices({
  test, PASSIVE_LEGACY, assert, isStallingChoice, base,
  pick, rng, fallbackActionChoices, isNearDuplicateChoice, buildActionChoices,
  sanitizeStateDelta, randInt, parseStateBlock, stripNarrativeArtifacts, STATE_DELIMITER,
  splitDelimitedReply, buildSystemPrompt, buildMinimalPrompt, buildChronicleMemory, compressWorldState,
  filterVisibleSecrets, buildFrozenSystemPrefix, estimateTokenCount,
}) {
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

}
