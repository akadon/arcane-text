export async function runPersistence({
  test, base, Store, assert, storage,
  clone, stableStateHash, buildMinimalPngBytes, storeMediaBlob, exportCampaignBundle,
  buildZipArchive, crc32, buildOpenWorld, createSeededRng, pick,
  randInt, rng, rollDirectorEvent, initialState, reducer,
  narrateStreamWithRetry, narrateStream,
}) {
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

}
