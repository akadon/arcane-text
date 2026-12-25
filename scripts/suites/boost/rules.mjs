export async function runRules({
  check, getEngineHealthSnapshot, assert, sanitizeStateDelta, parseStateBlock,
  TRANSFORMATION_TREES, getTransformationModifiers, getActiveTransformationSummary, getTransformationAcBonus, getTransformationSkillBonus,
  getNextStageInTree, reducer, initialState, skillBonus, getChoiceOddsLabel,
  getEligibleForgeAffixes, forgeAffixOnItem, computeRiftExchangeRate, goldToCredits, creditsToGold,
  quoteRiftExchange, getCrossRealmTradeBonus, createSeededRng, rollDirectorEvent, runFourInSixFactionTurns,
  advanceSimAdventurers, rollOverloadedHazardDie, getFullNpcName, validateModPack, saveModPacks,
  getRaces, getClasses, buildOpenWorld, pickCreativeThreat, pickQbnStorylet,
  storeMediaBlob, exportCampaignBundle, importCampaignBundle, getMediaBlobRecord, parseZipArchive,
  Store,
}) {
// 1. Engine Health Snapshot Contract (TopBar pill <-> comfyui.js)
await check('getEngineHealthSnapshot exposes TopBar-compatible health fields (online + offline)', async () => {
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => {
      if (String(url).includes('/api/text/status')) {
        return new Response(JSON.stringify({ openuncensored: true, light: false }), { status: 200 });
      }
      if (String(url).includes('/comfy/queue')) {
        return new Response(JSON.stringify({ queue_running: ['a'], queue_pending: ['b', 'c'] }), { status: 200 });
      }
      throw new Error('unexpected url');
    };
    const snap = await getEngineHealthSnapshot();
    assert.equal(snap.connected, true);
    assert.equal(snap.configured, true);
    assert.equal(snap.provider, 'openuncensored');
    assert.equal(snap.light, false);
    assert.equal(snap.comfyOnline, true);
    assert.equal(snap.comfyQueue, 3);
    assert.equal(snap.apiKey, undefined);

    globalThis.fetch = async () => { throw new Error('ECONNREFUSED'); };
    const off = await getEngineHealthSnapshot();
    assert.equal(off.connected, false);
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

}
