export async function runSimulation({
  test, buildOpenWorld, resolveWorldClockClimax, assert, reducer,
  clone, initialState, SHOP_TYPES, generateShop, base,
  isSafeHaven, getRestOptions, speakNarration, createSeededRng, stableStateHash,
  sanitizeChoice, sanitizeStateDelta, computeStatePatch, applyStatePatch, buildZipArchive,
  buildFrozenSystemPrefix, isVisibilityAllowed, filterVisibleSecrets, buildChronicleMemory, retrieveRelevantMemories,
  scanProseSlop, buildSlopFeedback, getProviderCapabilities, STATE_DELIMITER, splitDelimitedReply,
  parseStateBlock, findTransformationStage, getActiveTransformationSummary, getNextStageInTree, derivePositionAndEffect,
  getEnemyNextIntent, getBossVillainAction, resolveStrainFallout, pickQbnStorylet, runFourInSixFactionTurns,
  spendFactionFavor, getPointcrawlRoutes, rollOverloadedHazardDie, maxGambitSlotsForRank, GUILD_RANKS,
  evaluateCompanionGambit, advanceSimAdventurers, salvageShardYield, ASPIRATIONAL_SINKS, forgeAffixOnItem,
  getZoneMarketMultiplier, goldToCredits, creditsToGold,
}) {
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

  const caps = getProviderCapabilities('openuncensored');
  assert.equal(caps.supportsKvSlotSave, false);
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

}
