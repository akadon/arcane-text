export async function runCombatV3({
  test, assert, base,
  createBattlefieldZones, moveEntityZone, shoveEntityZone,
  applyWeaponMasteryInCombat, generateTelegraphedIntent, checkIntentDisruption,
  applyMookOverflowDamage, tickCombatObjective, resolveCleanFlee, rollStuntDeed,
  classifyThreeBandOutcome, rollReaction2d6, resolveEnemyTurn,
  resolveFlashback, computeZoneClaimBonuses,
  mergePreTurnBriefs, buildSharedScenePrefix, buildLocalSamplerConfig, validateLocalQuantization,
  recordBiTemporalFact, invalidateBiTemporalFact, queryEvidenceAtTurn, queryWitnessBelief,
  rankNodesWithPPR, queryAssociativeMemories, runSleepConsolidation,
}) {
  test('v3 Combat: 4-Zone Theatre-of-the-Mind & Push-into-zone-chemistry hazard', () => {
    const zones = createBattlefieldZones('Berth 4 Dock', { near: { surface: 'fire' } });
    assert.equal(zones.engaged.label, 'Dock Apron');
    assert.equal(zones.near.surface, 'fire');
    const shoved = shoveEntityZone({ id: 'e1', name: 'Raider', hp: 12, zone: 'engaged' }, zones, 1);
    assert.equal(shoved.to, 'near');
    assert.equal(shoved.hazardDamage, 5);
    assert.equal(shoved.entity.hp, 7);
    const blocked = moveEntityZone({ id: 'e1', zone: 'near', slowed: true }, 'closer');
    assert.equal(blocked.moved, false);
  });

  test('v3 Combat: all 8 D&D 2024 Weapon Masteries execute mechanically', () => {
    const zones = createBattlefieldZones('Dock', { near: { surface: 'fire' } });
    const baseTarget = {
      id: 'e1', name: 'Bandit', hp: 20, maxHp: 20, cr: 1, zone: 'engaged',
      telegraphedIntent: generateTelegraphedIntent({ name: 'Bandit' }, 1, zones),
    };
    const ally = { id: 'e2', name: 'Scout', hp: 10, maxHp: 10, cr: 1, zone: 'engaged' };

    // 1. Graze on miss
    const graze = applyWeaponMasteryInCombat({ weapon: { name: 'Greatsword', type: 'weapon' }, hit: false, abilityMod: 3, target: baseTarget, enemies: [baseTarget], zones });
    assert.equal(graze.extraDamage, 3);
    assert.equal(graze.enemies[0].hp, 17);

    // 2. Push shoves into fire & disrupts Heavy Overhead Cleave
    const push = applyWeaponMasteryInCombat({ weapon: { name: 'Warhammer', type: 'weapon' }, hit: true, abilityMod: 3, target: baseTarget, enemies: [baseTarget], zones });
    assert.equal(push.enemies[0].zone, 'near');
    assert.equal(push.enemies[0].intentDisrupted, true);
    assert.equal(push.extraDamage, 5);

    // 3. Sap sets sapped=true (disadvantage on enemy next attack)
    const sap = applyWeaponMasteryInCombat({ weapon: { name: 'Longsword', type: 'weapon' }, hit: true, target: baseTarget, enemies: [baseTarget], zones });
    assert.equal(sap.enemies[0].sapped, true);

    // 4. Vex sets vexedTargetId
    const vex = applyWeaponMasteryInCombat({ weapon: { name: 'Rapier', type: 'weapon' }, hit: true, target: baseTarget, enemies: [baseTarget], zones });
    assert.equal(vex.combatPatch.vexedTargetId, 'e1');

    // 5. Slow sets slowed=true
    const slow = applyWeaponMasteryInCombat({ weapon: { name: 'Longbow', type: 'weapon' }, hit: true, target: baseTarget, enemies: [baseTarget], zones });
    assert.equal(slow.enemies[0].slowed, true);

    // 6. Topple knocks prone & disrupts channeling on failed CON save
    const caster = { ...baseTarget, telegraphedIntent: { kind: 'channel_hex', label: 'Channel Hex' } };
    const topple = applyWeaponMasteryInCombat({ weapon: { name: 'Quarterstaff', type: 'weapon' }, hit: true, abilityMod: 3, profBonus: 2, target: caster, enemies: [caster], zones, random: () => 0.05 });
    assert.equal(topple.enemies[0].prone, true);
    assert.equal(topple.enemies[0].intentDisrupted, true);

    // 7. Cleave splashes second foe in same zone
    const cleave = applyWeaponMasteryInCombat({ weapon: { name: 'Greataxe', type: 'weapon', damageDie: '1d12' }, hit: true, target: baseTarget, enemies: [baseTarget, ally], combat: {}, zones, random: () => 0.5 });
    assert.ok(cleave.enemies[1].hp < 10);
    assert.equal(cleave.combatPatch.cleaveUsedThisTurn, true);

    // 8. Nick triggers automatic off-hand strike
    const nick = applyWeaponMasteryInCombat({ weapon: { name: 'Dagger', type: 'weapon' }, offhandWeapon: { damageDie: '1d4' }, hit: true, target: baseTarget, enemies: [baseTarget], zones, random: () => 0.5 });
    assert.ok(nick.extraDamage >= 1);
    assert.ok(nick.enemies[0].hp < 20);
  });

  test('v3 Combat: Mook overflow kills, Clean Flee Campaign Loss, Stunt Die, 3-Band Rolls & Disrupted Enemy Turn', () => {
    const mooks = [
      { id: 'm1', name: 'Rat 1', hp: 5, maxHp: 5, mookSquadId: 'rats', defeated: false },
      { id: 'm2', name: 'Rat 2', hp: 5, maxHp: 5, mookSquadId: 'rats', defeated: false },
      { id: 'm3', name: 'Rat 3', hp: 5, maxHp: 5, mookSquadId: 'rats', defeated: false },
    ];
    const over = applyMookOverflowDamage(mooks, 'm1', 12);
    assert.deepEqual(over.defeatedIds, ['m1', 'm2']);
    assert.equal(over.enemies[2].hp, 3);

    const obj = tickCombatObjective({ name: 'Stop Ritual', progress: 3, max: 4 }, 1);
    assert.equal(obj.completed, true);

    const flee = resolveCleanFlee({ worldClocks: [{ id: 'clk1', name: 'Harbor Watch', progress: 1, max: 6 }] });
    assert.equal(flee.escaped, true);
    assert.equal(flee.tickedClockId, 'clk1');

    const stunt = rollStuntDeed('I kick the oil crate into his knees', 4, () => 0.9);
    assert.equal(stunt.succeeded, true);
    assert.equal(stunt.effect, 'zone_hazard');

    assert.equal(classifyThreeBandOutcome(15, 14), 'clean_hit');
    assert.equal(classifyThreeBandOutcome(12, 14), 'costly_hit');
    assert.equal(classifyThreeBandOutcome(8, 14), 'complication');

    const react = rollReaction2d6(() => 0.95);
    assert.equal(react.attitude, 'friendly_curious');

    // Disrupted enemy skips strike damage cleanly
    const enemyTurn = resolveEnemyTurn({
      armorClass: 12,
      combat: { active: true, enemies: [{ id: 'e1', name: 'Brute', hp: 10, maxHp: 10, intentDisrupted: true }] },
    }, { label: 'Strike 7 dmg' });
    assert.equal(enemyTurn.totalDamage, 0);
    assert.equal(enemyTurn.hits[0].disrupted, true);
  });

  test('v3 Non-Combat, 4-Batch Council, Local Adapters & Bi-Temporal HippoRAG 2 PPR', () => {
    const fb = resolveFlashback({ strain: { mind: 1 } }, 'Bribed the gatekeeper at dawn', { cost: 'strain' });
    assert.equal(fb.ok, true);
    assert.equal(fb.patch.strainDelta, 1);
    const claims = computeZoneClaimBonuses({ safehouse: { owned: true, upgrades: ['forge'] }, factions: [{ standing: 4 }] });
    assert.equal(claims.travelDiscountPct, 15);
    assert.equal(claims.salvageBonus, 1);

    // Deterministic brief merger suppresses telegraphs on calm beats
    const merged = mergePreTurnBriefs({ staging: 'Quiet inn', telegraph: 'Ambush looming', calmBeat: true }, { playerTone: 'warm' }, {});
    assert.ok(merged.conflicts.includes('suppressed_telegraph_on_calm_beat'));
    assert.ok(buildSharedScenePrefix(base(), 'look around').includes('[SCENE SNAPSHOT]'));

    // Local adapter enforces non-zero DRY range on narrator and disables XTC on council JSON
    const navCfg = buildLocalSamplerConfig({ backend: 'llama_server', lane: 'narrator', dryRange: 0 });
    assert.ok(navCfg.dry_penalty_last_n >= 128);
    assert.deepEqual(navCfg.samplers, ['dry', 'min_p', 'temperature', 'xtc']);
    const jsonCfg = buildLocalSamplerConfig({ backend: 'llama_server', lane: 'council' });
    assert.equal(jsonCfg.xtc_probability, 0);
    assert.equal(validateLocalQuantization('model-Q2_K.gguf').ok, false);
    assert.equal(validateLocalQuantization('model-Q6_K.gguf').ok, true);

    // Bi-temporal memory + HippoRAG 2 PPR + Sleep Consolidation
    let facts = recordBiTemporalFact([], { id: 'f1', subject: 'Maren', predicate: 'status', object: 'missing at Berth 4', turn: 4, witnesses: ['Lysa'], sourceQuote: 'Maren vanished.' });
    facts = invalidateBiTemporalFact(facts, 'f1', 18, 'Found at Vespera Port');
    facts = recordBiTemporalFact(facts, { id: 'f2', subject: 'Maren', predicate: 'status', object: 'safe at Vespera Port', turn: 18, witnesses: ['Hero'] });
    const atTurn4 = queryEvidenceAtTurn({ biTemporalFacts: facts }, 4);
    const atTurn20 = queryEvidenceAtTurn({ biTemporalFacts: facts }, 20);
    assert.equal(atTurn4.length, 1);
    assert.equal(atTurn4[0].id, 'f1');
    assert.equal(atTurn20.length, 1);
    assert.equal(atTurn20[0].id, 'f2');
    const lysaBelief = queryWitnessBelief({ biTemporalFacts: facts }, 'Lysa', 'Maren');
    assert.equal(lysaBelief[0].mistakenBelief, true);

    const pprState = {
      pinnedClues: [
        { id: 'c1', text: 'Crimson wax seal links Maren ledger to Berth 4' },
        { id: 'c2', text: 'Rusk smuggles crates at Berth 4' },
      ],
      codex: { npcs: [{ name: 'Maren', description: 'Missing clerk from Berth 4' }] },
      quests: { active: [{ title: 'Berth 4 Ledger', description: 'Find Maren and Rusk' }] },
    };
    const ranked = queryAssociativeMemories(pprState, 'crimson wax', 4);
    assert.ok(ranked.length >= 2);
    assert.ok(rankNodesWithPPR({ nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], edges: [{ from: 'a', to: 'b', weight: 2 }] }, ['a'])[0].id === 'a');

    const sleep = runSleepConsolidation({ turn: 20, day: 2, currentLocation: 'Aurelia Crossing', history: [{ type: 'narration', text: 'Lanterns glow.' }], biTemporalFacts: facts });
    assert.equal(sleep.preservedAllFacts, true);
    assert.ok(sleep.appendChapterNote.includes('Day 2'));
  });
}
