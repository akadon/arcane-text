export async function runTimeline({
  test, clone, randInt, computeStatePatch, assert,
  applyStatePatch, rng, pick, derivePositionAndEffect, getEnemyNextIntent,
  getBossVillainAction, resolveStrainFallout, TRANSFORMATION_TREES, findTransformationStage, getActiveTransformationSummary,
  getNextStageInTree, buildOpenWorld, runFourInSixFactionTurns, getPointcrawlRoutes, rollOverloadedHazardDie,
  maxGambitSlotsForRank, evaluateCompanionGambit, advanceSimAdventurers, salvageShardYield, FORGE_AFFIXES,
  forgeAffixOnItem, goldToCredits, creditsToGold, buildMinimalPngBytes, base,
  buildCharacterCardV3Payload, writeCharacterCardPng, readCharacterCardPng, cardToSimAdventurer, buildPrintableChronicleHtml,
  validateModPack, applyJsonPatchPack, TIER1_SLOP_PHRASES, scanProseSlop, buildSlopFeedback,
  retrieveRelevantMemories, buildMemoryDocuments, PROVIDER_CAPABILITIES, resolveAutoAmbient, getRestOptions,
  analyzeStoryMomentum, buildNovaFurryWorkflow, buildWorldMapWorkflow,
}) {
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
  assert.equal(duoWf[15]?.class_type, 'ConditioningSetAreaPercentage');
  assert.equal(duoWf[17]?.class_type, 'ConditioningSetAreaPercentage');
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

}
