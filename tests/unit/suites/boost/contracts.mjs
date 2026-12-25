export async function runContracts({
  check, buildChatBody, assert, initialState, buildFrozenSystemPrefix,
  buildSystemPrompt, pickCampfireVignette, createSeededRng, getRestOptions, parseStateBlock,
  sanitizeStateDelta, goldToCredits, creditsToGold, getBuyPrice, getSellPrice,
  inferCheck, curseForCheck, retrieveRelevantMemories, checkServerStatus, Store,
  exportCampaignBundle, importCampaignBundle, reducer, validateModPack, saveModPacks,
  applyActiveModPacks, generateItem, computeStatePatch, applyStatePatch, computeRiftExchangeRate,
  quoteRiftExchange, getChaPricePct, generateShop, hagglePrice, generateLoot,
  rollSkillCheck, rollExpression, Oracle, Dice, getWildSurge,
  getProactiveReaction, rollLoot, getRandomEncounter, generateHints, generateTrapForArea,
  rollInitiative, simulatePriceFluctuation, simulateFactionTurn, buildEncounter, harvestMonster,
  getRandomPlace, getRandomCurse, rollD20,
}) {
// 9. KV Prefix Cache & Prompt Non-Duplication
await check('Hosted chat payload omits local controls and the frozen prefix stays byte-stable', () => {
  const body = buildChatBody({ provider: 'openuncensored', model: 'flash' }, { messages: [{ role: 'user', content: 'hi' }] });
  assert.equal(body.cache_prompt, undefined);
  assert.equal(body.id_slot, undefined);
  assert.equal(body.messages[0].content, 'hi');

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
await check('Text status distinguishes missing key, configured tips, and unavailable gateway', async () => {
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url, opts) => {
      assert.equal(url, '/api/text/status');
      assert.equal(opts.headers.Authorization, undefined);
      return Response.json({ openuncensored: false, light: true, utility: 'commandcode' });
    };
    assert.deepEqual(await checkServerStatus(), { connected: true, configured: true, light: true, utility: 'commandcode' });
    globalThis.fetch = async () => new Response('offline', { status: 503 });
    assert.deepEqual(await checkServerStatus(), { connected: false, configured: false, light: false, utility: null });
  } finally { globalThis.fetch = realFetch; }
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

}
