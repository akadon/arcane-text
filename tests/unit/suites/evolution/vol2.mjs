/**
 * Volume 2 Deep Evolution Suite (Frontiers 1 through 6).
 */
export async function runVolume2(ctx) {
  const {
    test, assert,
    createIntensityDirectorState, advanceIntensityFsm, computeThreatPointBudget, selectDramaticBeat,
    createAffordanceWorld, executeAffordanceAction, listLegalAffordances, generateDungeonGrid, computeShadowcastFov,
    evaluateRuleElements, applyBattleFormRules, detectDecisiveModifiers,
    selectStorylet, selectNextTopic, buildSkeinHeatmap, createInkBridge,
    simulateWorldLegends, promoteNemesis, retrieveRelevantMemories, base,
    buildControlVectorArgs, buildSpeculativeConfig, buildSafeLoraSlotRequest, healPromptBoundary,
    isModelAllowedForLane, selectProviderForLane, scoreRlvrRollout, computeGroupAdvantages,
    computeExpectedAttackEv, resolveRecallKnowledge,
    resolveMythrasDifferential, createPostureState, applyPostureDamage,
    resolveCairnAutoHit, applyDeprivationFatigue,
    createReactorState, applyReactorHeat, triggerOvercharge,
    computeMaxStaminaTurns, resolveBlindDuelScript,
    resolveSpontaneousSpell, rollBrindlewoodTheorize,
    createFactionEntity, runFactionAssetTurn, updateRegionalCommodityPrice,
    evaluateUtilityCurve, rankUtilityActions, planGoapActions,
    createFloorState, selectNextNpcSpeaker, resolveStanceModifier,
    selectConsistencyAdapter, buildDmd2FastSampler, selectLocalTtsBackend, planVramBudget,
    computeHrtfCoordinates, computeAdaptiveAudioMix, createVadGate, stepVadGate, estimateVoiceTurnaroundMs,
    validateCartridgeManifest, auditCartridgeScript,
  } = ctx;

  test('Vol2 F1: Intensity Director 4-state FSM, RimWorld <=25% decor cap & Facade beats', () => {
    let d = createIntensityDirectorState();
    d = advanceIntensityFsm(d, { activeThreats: 2, intensity: 0.8 });
    assert.equal(d.phase, 'sustain_peak');
    d = advanceIntensityFsm(d, { activeThreats: 0, intensity: 0.3 });
    assert.equal(d.phase, 'peak_fade');
    d = advanceIntensityFsm(d, { activeThreats: 0, intensity: 0.2, isCalmAction: true });
    assert.equal(d.phase, 'relax');
    assert.equal(d.allowRandomEncounter, false);

    const budget = computeThreatPointBudget({ combatGearValue: 500, safehouseDecorValue: 2000, decorWeight: 0.9 });
    assert.equal(budget.decorWeight, 0.25);

    const beat = selectDramaticBeat([
      { id: 'b1', requires: ['met_clerk'], tension: 0.6 },
      { id: 'b2', requires: [], tension: 0.2 },
    ], { flags: { met_clerk: true }, targetTension: 0.65 });
    assert.equal(beat.selected.id, 'b1');
  });

  test('Vol2 F1: Inform-7 Affordances, epistemic examine & Shadowcast FOV', () => {
    const w = createAffordanceWorld(
      { dock: { name: 'Dock' } },
      {
        chest: { id: 'chest', location: 'dock', container: true, open: false, locked: true, keyId: 'key1', epistemicTopics: ['sealed_chest'] },
        key1: { id: 'key1', location: 'dock', portable: true },
        note: { id: 'note', location: 'chest', portable: true },
      },
      'dock'
    );
    assert.equal(executeAffordanceAction(w, 'take', 'note').ok, false);
    const ex = executeAffordanceAction(w, 'examine', 'chest');
    assert.equal(ex.ok, true);
    assert.deepEqual(ex.unlockedTopics, ['sealed_chest']);
    const tookKey = executeAffordanceAction(ex.state, 'take', 'key1');
    const unlocked = executeAffordanceAction(tookKey.state, 'unlock', 'chest', 'key1');
    const opened = executeAffordanceAction(unlocked.state, 'open', 'chest');
    assert.equal(executeAffordanceAction(opened.state, 'take', 'note').ok, true);
    assert.ok(listLegalAffordances(opened.state).length >= 2);

    const dungeon = generateDungeonGrid(17, 13, 77, 3);
    const r0 = dungeon.rooms[0];
    const fov = computeShadowcastFov(dungeon.grid, r0.cx, r0.cy, 5);
    assert.ok(fov.has(`${r0.cx},${r0.cy}`));
  });

  test('Vol2 F1: PF2e Rule Elements, BattleForm, Storylets, Legends, Nemesis & HypaMemory serendipity', () => {
    const rules = [
      { key: 'RollOption', option: 'target:unholy' },
      { key: 'FlatModifier', selector: 'attack-roll', type: 'status', value: 1, label: 'Bless' },
      { key: 'FlatModifier', selector: 'attack-roll', type: 'status', value: 2, label: 'Heroism' },
      { key: 'FlatModifier', selector: 'attack-roll', type: 'circumstance', value: 2, label: 'Flank', predicate: ['target:unholy'] },
    ];
    const res = evaluateRuleElements(rules, 'attack-roll', {});
    assert.equal(res.totalModifier, 4); // status non-stacking (2) + circumstance (2)
    assert.ok(detectDecisiveModifiers(18, 22, res.applied).length > 0);

    const feral = applyBattleFormRules({ name: 'Ron' }, {
      key: 'BattleForm',
      formName: 'Cinder Kitsune',
      overrides: { size: 'small', hasHands: false, canSpeak: false, senses: ['imprecise scent 30 ft'] },
    });
    assert.equal(feral.capabilities.hasHands, false);

    const st = selectStorylet([{ id: 's1', predicate: ['flag_a'], tension: 0.5 }], { options: ['flag_a'], turn: 1 });
    assert.equal(st.selected.id, 's1');
    const topic = selectNextTopic({ intro: ['rumor', 'contract'] }, 'intro', ['contract'], { 'intro->rumor': 2 });
    assert.equal(topic.to, 'contract');
    assert.equal(buildSkeinHeatmap([{ id: 's1' }, { id: 's2' }], [['s1']]).unreachable[0], 's2');
    const bridge = createInkBridge({ gold: 10 }, { roll: () => 18 });
    assert.equal(bridge.callExternal('roll'), 18);
    assert.equal(bridge.parseTags(['# mood: tense'])[0].value, 'tense');

    const legends = simulateWorldLegends({ seed: 9, ticks: 20 });
    assert.equal(legends.events.length, 20);
    assert.equal(legends.sultans.length, 3);
    const nem = promoteNemesis({ name: 'Krag', rank: 'grunt', grudgeTier: 'resentful' }, { survivedEncounter: true, damageType: 'fire' });
    assert.equal(nem.rank, 'captain');
    assert.ok(nem.resistances.includes('fire'));

    const s = base();
    s.turn = 25;
    s.causalEvents = Array.from({ length: 10 }, (_, idx) => ({
      id: `ev_${idx}`,
      turn: idx < 5 ? 2 : 24,
      location: 'Pier',
      subject: `Actor${idx}`,
      verb: 'observed',
      object: idx === 0 ? 'ancient relic' : 'rain',
    }));
    const mems = retrieveRelevantMemories(s, 'rain', { limit: 6, includeSerendipity: true });
    assert.equal(mems.length, 6);
    assert.ok(mems.some((m) => m.serendipity));
  });

  test('Vol2 F2: Local control vectors, workload-split speculation, LoRA slot isolation, dLLM guard & RLVR', () => {
    assert.equal(buildControlVectorArgs({ architecture: 'moe', vectors: [{ path: 'v.gguf', scale: 0.5 }] }).supported, false);
    const cv = buildControlVectorArgs({ architecture: 'dense', layerStart: 4, vectors: [{ path: 'noir.gguf', scale: 2.5 }] });
    assert.equal(cv.applied[0].scale, 0.8);
    assert.equal(cv.layerRange[0], 11);

    assert.equal(buildSpeculativeConfig({ lane: 'narrator', temperature: 0.85 }).enabled, false);
    assert.equal(buildSpeculativeConfig({ lane: 'council', temperature: 0.15 }).enabled, true);

    const loraReq = buildSafeLoraSlotRequest({ backend: 'llama-server', lane: 'council', loraId: 1 });
    assert.equal(loraReq.id_slot, 1);
    assert.equal(healPromptBoundary('He said: "', { isAssistantPrefill: true }), 'He said\n');

    assert.equal(isModelAllowedForLane('open/llada-8b', 'council').allowed, false);
    assert.ok(selectProviderForLane({ lane: 'council', deployment: 'hosted' }).model.id);

    const clean = scoreRlvrRollout({ parseOk: true, jsonRepairCount: 0, clampedFieldCount: 0, prose: 'Rain hits iron.' });
    const bad = scoreRlvrRollout({ parseOk: false, clampedFieldCount: 2, hiddenSecrets: ['cult'], prose: 'A shiver down your spine about the cult. What do you do next?' });
    assert.ok(clean.reward > bad.reward);
    assert.equal(computeGroupAdvantages([clean, bad]).length, 2);
  });

  test('Vol2 F3: PF2e +17.2% EV, Mythras/Sekiro, Cairn, Helios-9, Stamina/BW, Magic/Mystery, Factions & GOAP', () => {
    const naked = computeExpectedAttackEv({ attackBonus: 14, targetAc: 22, avgDamage: 14, strikes: 3, acPenalty: 0 });
    const setup = computeExpectedAttackEv({ attackBonus: 14, targetAc: 22, avgDamage: 14, strikes: 2, acPenalty: 3 });
    assert.equal(naked, 20.3);
    assert.equal(setup, 23.8);
    assert.equal(resolveRecallKnowledge({ d20Roll: 1, modifier: 2, dc: 20 }).reliable, false);

    assert.equal(resolveMythrasDifferential(3, 1, { preferredEffect: 'disarm' }).chosenEffect, 'disarm');
    let pos = createPostureState(100, 100);
    pos = applyPostureDamage(pos, 70, { deflected: true });
    assert.equal(pos.deathblowAvailable, true);

    const scarHit = resolveCairnAutoHit({ hp: 4, str: 10, armor: 1 }, 5, { scarRoll: 1 });
    assert.ok(scarHit.scar);
    assert.equal(applyDeprivationFatigue([], 2, 3).encumbered, true);

    const grunt = applyReactorHeat(createReactorState({ heatCap: 4, maxStress: 1, stress: 1, isGrunt: true }), 5);
    assert.equal(grunt.exposed, true);
    assert.equal(grunt.meltdownPending, false);
    assert.ok(triggerOvercharge(createReactorState()).heatAdded >= 1);

    assert.equal(computeMaxStaminaTurns(10), 25);
    assert.ok(resolveBlindDuelScript().winner);
    assert.equal(resolveSpontaneousSpell({ technique: 'creo', form: 'ignem', techniqueScore: 6, formScore: 6, dieRoll: 4, targetLevel: 6 }).succeeded, true);
    assert.equal(rollBrindlewoodTheorize({ die1: 5, die2: 5, matchedClues: 4, mysteryComplexity: 4 }).theoryBecomesTruth, true);

    const turnRes = runFactionAssetTurn(createFactionEntity({ id: 'a', force: 4 }), createFactionEntity({ id: 'b', cunning: 2 }));
    assert.equal(turnRes.winner, 'a');
    assert.ok(updateRegionalCommodityPrice({ basePrice: 100, oldPrice: 100, supply: 20, demand: 80 }).price > 100);

    assert.equal(evaluateUtilityCurve(0.5, 'quadratic'), 0.25);
    assert.equal(rankUtilityActions([{ id: 'a', considerations: [0.9] }, { id: 'b', considerations: [0.2] }])[0].id, 'a');
    const goap = planGoapActions(
      { hasKey: false, doorOpen: false },
      { doorOpen: true },
      [
        { name: 'grab_key', preconditions: { hasKey: false }, effects: { hasKey: true }, cost: 1 },
        { name: 'open_door', preconditions: { hasKey: true }, effects: { doorOpen: true }, cost: 1 },
      ]
    );
    assert.deepEqual(goap.plan, ['grab_key', 'open_door']);
  });

  test('Vol2 F4-F6: Floor Control, Stances, Comfy Consistency, TTS/HRTF/STT & Cartridge Sandbox', () => {
    const floor = selectNextNpcSpeaker(createFloorState(['a', 'b']), [
      { id: 'a', name: 'Ottilie', urgency: 0.2 },
      { id: 'b', name: 'Hask', urgency: 0.9 },
    ], { addressedNpc: 'a' });
    assert.equal(floor.winner.npcId, 'a');
    assert.equal(resolveStanceModifier('vulnerable', { skill: 'persuasion', npcTrait: 'empathetic' }).modifier, 4);

    assert.equal(selectConsistencyAdapter('cinder kitsune feral fox').adapter, 'ip_adapter_plus_clip');
    assert.equal(buildDmd2FastSampler().steps, 4);
    assert.equal(selectLocalTtsBackend({ freeVramGb: 3.0 }).id, 'orpheus_3b_q4');
    assert.equal(planVramBudget(24).ttsBackend, 'orpheus_3b_q4');
    assert.equal(computeHrtfCoordinates('engaged', 0, 0).z, -1);
    assert.ok(computeAdaptiveAudioMix({ phase: 'sustain_peak', speechActive: true }).duckGain < 0.4);

    let vad = createVadGate({ endpointSilenceMs: 64 });
    vad = stepVadGate(vad, { speechProb: 0.8, rms: 0.05, frameMs: 32 }).state;
    const end = stepVadGate(stepVadGate(vad, { speechProb: 0.1, rms: 0.001, frameMs: 32 }).state, { speechProb: 0.1, rms: 0.001, frameMs: 32 });
    assert.equal(end.endpointReached, true);
    assert.equal(estimateVoiceTurnaroundMs().withinSubSecondTarget, true);

    assert.equal(validateCartridgeManifest({ id: 'harbor_pack', title: 'Harbor Pack', engineVersion: '3.0.0' }).valid, true);
    assert.equal(auditCartridgeScript('fetch("https://evil.test")').safe, false);
    assert.equal(auditCartridgeScript('return readState().turn + 1;').runtimeConfig.interruptTimeoutMs, 15);
  });
}
