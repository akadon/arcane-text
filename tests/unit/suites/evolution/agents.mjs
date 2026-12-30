export async function runAgents({
  test, assert, base, reducer, AGENT_ROUTES, AGENT_IDS, COUNCIL_PRESETS, buildTurnPrompt,
  resetAgentCircuitBreaker, runPreTurnCouncil, runPostTurnCouncil,
  buildContinuityPatch, buildRelationshipPatch, buildBodyIdentityPatch,
  buildCartographerPatch, buildLootAuditPatch, voiceHintToKokoroVoice,
  setWorldPulse, getWorldPulse, setLastQualityCue, getLastQualityCue,
  setLastFactCheck, getLastFactCheck,
  runLoreOracleAgent, runShopkeeperAgent, runHintStrategistAgent,
  runCharacterArchitectAgent, runDuelOpponentAgent,
  runNpcPersonaAgents, runFactCheckerAgent, buildFactionDiplomatPatch,
  buildQuestDetectivePatch, buildAtmospherePatch, buildCompanionPatch,
  buildPersonaAgendaPatch, buildExtractionVerifierPatch,
  shouldRunMysteryWeaver, shouldRunExtractionVerifier,
  detectAcquiredItems, detectLocationChange, detectCharacterForm, detectAcquiredGold, parseLooseJson,
  advanceWeatherMarkov, getLocationAtmosphere, computeMarketSnapshot,
  queryEvidenceForSubject, findUnlinkedClueCluster, getWitnessScopedEvents, evaluateEnvironmentAffordances,
  runPooledTasks, markProviderCooldown, isProviderCoolingDown, resetProviderCooldowns,
  runGmCoachAgent,
  runArtDirector, runChroniclerAgent,
  clearAgentTraces, getAgentTraces, getAgentMetrics, setAgentCouncilPrefs,
}) {
  test('AGENT_ROUTES starts with Command Code then OpenUncensored Flash', () => {
    assert.equal(AGENT_ROUTES[0].provider, 'commandcode');
    assert.equal(AGENT_ROUTES[0].model, 'deepseek/deepseek-v4-flash');
    assert.equal(AGENT_ROUTES[1].provider, 'openuncensored');
    assert.equal(AGENT_ROUTES[1].model, 'glm-5.3-flash-uncensored');
    assert.equal(AGENT_ROUTES[2].provider, 'openuncensored');
    assert.equal(AGENT_ROUTES[2].model, 'deepseek-v4.1-flash-1214-uncensored');
  });

  test('Pre-turn council fans out Intent, NPC Minds, and Pacing in parallel and keeps frozen system stable', async () => {
    clearAgentTraces();
    resetAgentCircuitBreaker();
    setAgentCouncilPrefs({ preset: 'full' });
    const state = base();
    state.codex = { npcs: [{ name: 'Ottilie', description: 'Shrine keeper' }] };
    state.history = [{ type: 'narration', text: 'Ottilie watches the lantern by the eastern stair.' }];
    const calledAgents = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (_url, opts) => {
      const body = JSON.parse(opts.body);
      calledAgents.push(body.agentId);
      const replyMap = {
        intent: {
          speechAct: 'inquiry',
          resolvedIntent: 'Ask Ottilie about the stair',
          pureInfoQuestion: true,
          shouldAdvanceTime: false,
          emotionalTone: 'curious',
          brief: 'Answer directly without advancing time.',
        },
        npc_minds: {
          presentNpcs: [{ name: 'Ottilie', mood: 'guarded', agenda: 'protect the shrine', knows: 'the stair is old', doesNotKnow: 'hero secrets' }],
          brief: 'Keep Ottilie grounded and polite.',
        },
        world_pacing: {
          paceMode: 'calm',
          avoidMotifs: ['humming crate'],
          concreteShift: 'Ottilie answers plainly.',
          brief: 'Stay unhurried.',
        },
      };
      return Response.json({
        agentId: body.agentId,
        provider: 'commandcode',
        model: body.model,
        content: JSON.stringify(replyMap[body.agentId] || {}),
        tokens: 42,
      });
    };
    try {
      const council = await runPreTurnCouncil(state, 'Why is the eastern stair closed?');
      assert.equal(council.enabled, true);
      assert.ok(calledAgents.includes('intent'));
      assert.ok(calledAgents.includes('npc_minds'));
      assert.ok(calledAgents.includes('world_pacing'));
      assert.match(council.briefsText, /INTENT DETECTOR/);
      assert.match(council.briefsText, /NPC MINDS/);
      assert.match(council.briefsText, /PACING DIRECTOR/);

      const withoutBriefs = buildTurnPrompt(state, 'Why is the eastern stair closed?');
      const withBriefs = buildTurnPrompt(state, 'Why is the eastern stair closed?', { agentBriefs: council });
      assert.equal(withBriefs.messages[0].content, withoutBriefs.messages[0].content, 'frozen system prefix must remain byte-stable');
      assert.match(withBriefs.messages.at(-1).content, /INFO QUESTION/);
      assert.ok(getAgentTraces().length >= 3);
      assert.equal(getAgentMetrics().intent.ok, 1);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  test('Post-turn Art Director enforces feral mode and Continuity Auditor only rejects current-turn scenery', async () => {
    clearAgentTraces();
    resetAgentCircuitBreaker();
    const state = base();
    state.character = { ...state.character, form: 'feral ember fox', formDescription: 'four-legged ember fox', bodyPreference: 'feral', formTags: ['feral', 'quadruped'] };
    state.codex = { npcs: [{ name: 'Hask', description: 'Gate guard' }, { name: 'Stone Lantern', description: 'scenery' }] };
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (_url, opts) => {
      const body = JSON.parse(opts.body);
      if (body.agentId === 'art_director') {
        return Response.json({
          agentId: 'art_director',
          provider: 'commandcode',
          model: body.model,
          content: JSON.stringify({
            shouldIllustrate: true,
            visualDeltaScore: 0.9,
            imageMode: 'default', // deliberately wrong — must be overridden to feral!
            imageTags: 'fox, night, lantern',
          }),
          tokens: 30,
        });
      }
      if (body.agentId === 'chronicler') {
        return Response.json({
          agentId: 'chronicler',
          provider: 'commandcode',
          model: body.model,
          content: JSON.stringify({
            recap: 'Hero met Hask while carrying hidden curse of ash.',
            openThreads: ['Eastern stair'],
          }),
          tokens: 35,
        });
      }
      return Response.json({ agentId: body.agentId, provider: 'commandcode', model: body.model, content: '{}', tokens: 10 });
    };
    try {
      const art = await runArtDirector(state, { prose: 'The ember fox trots past the lantern.', locationChanged: true });
      assert.equal(art.data.imageMode, 'feral');

      const patch = buildContinuityPatch(state, {
        sceneryRejects: ['Stone Lantern', 'Hask'],
        offers: [{ id: 'salt_job', title: 'Unload salt', status: 'offered', npc: 'Hask' }],
        witnessFacts: [{ npc: 'Hask', fact: 'Saw the fox near the quay', agenda: 'finish shift' }],
        canonRule: { key: 'shrine_bell', rule: 'Rings only at dusk' },
      }, { turnNpcNamesAdded: ['Stone Lantern'] });
      assert.deepEqual(patch.sceneryRejects, ['Stone Lantern'], 'must NEVER reject established NPCs');
      const next = reducer(state, { type: 'APPLY_AGENT_ENRICHMENT', payload: patch });
      assert.equal(next.codex.npcs.some(n => n.name === 'Stone Lantern'), false);
      assert.equal(next.codex.npcs.some(n => n.name === 'Hask'), true);
      assert.equal(next.resources.gold, state.resources.gold, 'continuity enrichment must not mutate gold');
      assert.equal(next.character.hp, state.character.hp, 'continuity enrichment must not mutate hp');
      assert.equal(next.npcMemory.Hask.agenda, 'finish shift');
      assert.equal(next.establishedRules.shrine_bell.rule, 'Rings only at dusk');

      state.curses = [{ id: 'c1', name: 'curse of ash', revealed: false }];
      const chron = await runChroniclerAgent(state);
      assert.doesNotMatch(chron.data.recap, /curse of ash/i, 'chronicler must strip hidden curses');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  test('Wave 2: 50-agent registry, enrichment safety, Kokoro voices, world pulse & lore oracle', async () => {
    assert.equal(AGENT_IDS.length, 50);
    assert.ok(COUNCIL_PRESETS.full && COUNCIL_PRESETS.balanced && COUNCIL_PRESETS.light && COUNCIL_PRESETS.classic);

    const state = base();
    state.inventory = [
      { id: 'old_sword', name: 'Spellbook', type: 'misc', identified: true, equipped: false },
      { id: 'new_fake', name: 'Your Breath', type: 'misc', identified: false, equipped: false },
    ];
    state.character = { ...state.character, form: 'human', bodyPreference: 'auto', formDescription: '' };

    const relPatch = buildRelationshipPatch(state, {
      deltas: [{ npc: 'Ottilie', delta: 9 }],
      refusals: [{ npc: 'Ottilie', topic: 'vault key', reason: 'no trust' }],
      voices: [{ npc: 'Ottilie', tone: 'warm' }],
    });
    assert.equal(relPatch.relationshipDeltas[0].delta, 2, 'must clamp relationship shift to +2 max');
    let next = reducer(state, { type: 'APPLY_AGENT_ENRICHMENT', payload: relPatch });
    assert.equal(next.npcMemory.Ottilie.relationship, 2);
    assert.equal(next.npcVoices.Ottilie.tone, 'warm');

    const bodyPatch = buildBodyIdentityPatch({ storyBody: 'feral', visualCue: 'amber eyes' });
    next = reducer(next, { type: 'APPLY_AGENT_ENRICHMENT', payload: bodyPatch });
    assert.equal(next.character.storyBody, 'feral');
    assert.equal(next.character.form, 'human', 'body detector must never force character.form');

    const cartPatch = buildCartographerPatch({
      currentSummary: 'Lantern-lit crossroads.',
      rumoredLocations: [
        { name: 'Silver Quay', environment: 'town', summary: 'Salt docks' },
        { name: 'sits a wooden crate', environment: 'town', summary: 'bad fragment' },
      ],
    });
    next = reducer(next, { type: 'APPLY_AGENT_ENRICHMENT', payload: cartPatch });
    assert.ok(next.worldGraph.nodes['Silver Quay']);
    assert.equal(next.worldGraph.nodes['sits a wooden crate'], undefined);

    const lootPatch = buildLootAuditPatch(next, {
      spuriousItemNames: ['Spellbook', 'Your Breath'],
      consumedItemNames: [],
    }, { turnItemsAdded: [{ id: 'new_fake', name: 'Your Breath' }] });
    next = reducer(next, { type: 'APPLY_AGENT_ENRICHMENT', payload: lootPatch });
    assert.equal(next.inventory.some(i => i.id === 'old_sword'), true, 'must NEVER remove pre-existing items');
    assert.equal(next.inventory.some(i => i.id === 'new_fake'), false, 'should remove spurious current-turn item');

    assert.equal(voiceHintToKokoroVoice('gruff_male'), 'am_adam');
    assert.equal(voiceHintToKokoroVoice('warm_female'), 'af_sarah');

    setWorldPulse({ rumor: 'Harbor bell rang twice.', brief: 'Harbor bell rang twice.' });
    setLastQualityCue({ score: 6, note: 'Vary sentence openings.' });
    assert.equal(getWorldPulse().rumor, 'Harbor bell rang twice.');
    assert.equal(getLastQualityCue().score, 6);
    setWorldPulse(null);
    setLastQualityCue(null);

    next.curses = [{ id: 'c2', name: 'whispering rot', revealed: false }];
    resetAgentCircuitBreaker();
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (_url, opts) => {
      const body = JSON.parse(opts.body);
      if (body.agentId === 'lore_oracle') {
        return Response.json({ agentId: 'lore_oracle', provider: 'commandcode', content: JSON.stringify({ answer: 'The sign hides whispering rot.' }), tokens: 20 });
      }
      return Response.json({ agentId: 'gm_coach', provider: 'commandcode', content: JSON.stringify({ suggestedCheck: 'insight', suggestedDc: 12, brief: 'Let the guard hesitate.' }), tokens: 20 });
    };
    try {
      const oracle = await runLoreOracleAgent(next, { question: 'What is on the sign?', mode: 'info' });
      assert.doesNotMatch(oracle.data.answer, /whispering rot/i);
      const coach = await runGmCoachAgent(next, { aiPlayerAction: 'I inspect the gate.', aiPlayerIntent: 'look' });
      assert.equal(coach.data.suggestedCheck, 'insight');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  test('Wave 3: isolated per-NPC persona privacy, quest/atmosphere patches, shopkeeper & hint strategist', async () => {
    resetAgentCircuitBreaker();
    const state = base();
    state.codex = { npcs: [{ name: 'Ottilie', description: 'Shrine keeper' }, { name: 'Hask', description: 'Gate guard' }] };
    state.npcMemory = {
      Ottilie: { location: state.currentLocation, relationship: 1, knowledgeAbout: ['shrine seal is cracked'] },
      Hask: { location: state.currentLocation, relationship: 0, knowledgeAbout: ['gate ledger was stolen'] },
    };
    state.curses = [{ id: 'c3', name: 'shadow blight', revealed: false }];
    const personaPrompts = {};
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (_url, opts) => {
      const body = JSON.parse(opts.body);
      if (body.agentId === 'npc_persona') {
        const sys = body.messages[0].content;
        const usr = body.messages[1].content;
        const npc = /You are Ottilie/.test(sys) ? 'Ottilie' : 'Hask';
        personaPrompts[npc] = usr;
        return Response.json({ agentId: 'npc_persona', provider: 'commandcode', content: JSON.stringify({ npc, willingness: 'guarded', immediateReaction: 'watches quietly' }), tokens: 25 });
      }
      if (body.agentId === 'shopkeeper_agent') {
        return Response.json({ agentId: 'shopkeeper_agent', provider: 'commandcode', content: JSON.stringify({ reply: 'Fine, take a small break.', haggleBonusMod: 9 }), tokens: 20 });
      }
      return Response.json({ agentId: 'hint_strategist', provider: 'commandcode', content: JSON.stringify({ gentle: 'Watch for shadow blight clues.', clearer: 'Check the stair.', bold: 'Ask Ottilie.', peacefulAlternative: 'Wait till dusk.' }), tokens: 25 });
    };
    try {
      const personas = await runNpcPersonaAgents(state, 'I greet Ottilie and Hask.');
      assert.equal(personas.length, 2);
      assert.match(personaPrompts.Ottilie, /shrine seal/);
      assert.doesNotMatch(personaPrompts.Ottilie, /gate ledger/, 'Ottilie must NEVER see Hask private facts');
      assert.match(personaPrompts.Hask, /gate ledger/);
      assert.doesNotMatch(personaPrompts.Hask, /shrine seal/, 'Hask must NEVER see Ottilie private facts');

      const qPatch = buildQuestDetectivePatch(state, { completedObjectives: [], newClue: { text: 'Bronze seal stamped Helios-9', speaker: 'Ottilie' } });
      const withClue = reducer(state, { type: 'APPLY_AGENT_ENRICHMENT', payload: qPatch });
      assert.equal(withClue.pinnedClues.length, 1);

      const aPatch = buildAtmospherePatch({ weatherHint: 'rain' });
      const withRain = reducer(withClue, { type: 'APPLY_AGENT_ENRICHMENT', payload: aPatch });
      assert.equal(withRain.weather, 'rain');

      const cPatch = buildCompanionPatch({ companion: 'Briar', bondDelta: 5, reactionHint: 'nods' });
      assert.equal(cPatch.companionUpdate.bondDelta, 1);

      const shopRes = await runShopkeeperAgent(state, { shop: { shopkeeper: { name: 'Venn', personality: 'shrewd' }, typeName: 'General Store' }, playerMessage: 'Nice wares!' });
      assert.equal(shopRes.data.haggleBonusMod, 3, 'haggleBonusMod must clamp to +3');

      const hintRes = await runHintStrategistAgent(state);
      assert.doesNotMatch(hintRes.data.gentle, /shadow blight/i, 'hint strategist must scrub hidden curses');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  test('Wave 4: 2-stage scene director synthesis, morph/arcana, fact-checker, faction diplomat, character & duel agents', async () => {
    resetAgentCircuitBreaker();
    setAgentCouncilPrefs({ preset: 'full' });
    const state = base();
    state.character = { ...state.character, name: 'Ember', formerNames: ['Ron'], form: 'red fox', formDescription: 'four-legged', bodyPreference: 'feral' };
    state.factions = [{ id: 'f1', name: 'Silver Concord', standing: 2 }];
    state.socialDuel = { active: true, opponent: 'Halden', practice: 'GuildHearing', exchange: 1, maxExchanges: 5, playerResolve: 10, npcResolve: 10, opponentStatement: 'Prove your claim.' };

    const seenAgents = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (_url, opts) => {
      const body = JSON.parse(opts.body);
      seenAgents.push(body.agentId);
      const map = {
        intent: { speechAct: 'action', resolvedIntent: 'Cast foxfire spark', brief: 'Cast foxfire.' },
        npc_minds: { presentNpcs: [], brief: 'Stay grounded.' },
        world_pacing: { paceMode: 'steady', brief: 'Advance cleanly.' },
        rules_adjudicator: { rollNeeded: false, brief: 'Allow creative cantrip.' },
        morph_director: { practicalLimit: 'no hands', physicalCue: 'brush-tail flicks', brief: 'Honor quadruped physics.' },
        arcana_director: { resonanceCue: 'amber sparks hum', brief: 'Show arcane warmth.' },
        scene_director: { unifiedBrief: 'Stage-2 unified: Ember channels foxfire on all fours without hands.' },
        fact_checker: { passed: false, severity: 'major', violations: [{ kind: 'name', detail: 'Used old name Ron', fixHint: 'Use current name Ember.' }] },
        character_architect: { appearance: 'Sleek ember-furred kitsune.', tale: 'Raised by lantern-makers.', portraitIdentity: 'red fox, amber eyes' },
        duel_opponent: { spokenCounter: 'Show me a signed manifest, then.', tell: 'taps inkwell', nextWeakness: 'bureaucracy' },
      };
      return Response.json({ agentId: body.agentId, provider: 'commandcode', content: JSON.stringify(map[body.agentId] || {}), tokens: 24 });
    };
    try {
      const council = await runPreTurnCouncil(state, 'I cast foxfire spark carefully');
      assert.ok(seenAgents.includes('morph_director'));
      assert.ok(seenAgents.includes('arcana_director'));
      assert.ok(seenAgents.includes('scene_director'));
      assert.match(council.briefsText, /UNIFIED SCENE DIRECTION/);

      const fc = await runFactCheckerAgent(state, { command: 'look', prose: 'Ron reaches out with his hands.' });
      assert.equal(fc.data.severity, 'major');
      assert.equal(getLastFactCheck().severity, 'major');
      assert.match(getLastQualityCue().note, /Ember/);

      const facPatch = buildFactionDiplomatPatch(state, { standingDeltas: [{ faction: 'Silver Concord', delta: 5, reason: 'helped' }] });
      const afterFac = reducer(state, { type: 'APPLY_AGENT_ENRICHMENT', payload: facPatch });
      assert.equal(afterFac.factions[0].standing, 3, 'faction delta must clamp to +1');

      const crafted = await runCharacterArchitectAgent({ name: 'Ember', race: 'Kitsune', class: 'Mage' });
      assert.equal(crafted.data.portraitIdentity, 'red fox, amber eyes');

      const duel = await runDuelOpponentAgent(state, { moveLabel: 'Press Point', outcomeSummary: 'Hit' });
      assert.match(duel.data.spokenCounter, /manifest/);
    } finally {
      globalThis.fetch = origFetch;
      setLastFactCheck(null);
      setLastQualityCue(null);
    }
  });

  test('Wave 5: concurrency pool cap, provider 429 cooldown & persona agenda persistence', async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    const fns = Array.from({ length: 10 }, (_, idx) => async () => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise(r => setTimeout(r, 8));
      inFlight -= 1;
      return idx;
    });
    const settled = await runPooledTasks(fns, { concurrency: 3 });
    assert.ok(maxInFlight <= 3, `pool exceeded concurrency cap: ${maxInFlight}`);
    assert.deepEqual(settled.map(s => s.value), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);

    resetProviderCooldowns();
    assert.equal(isProviderCoolingDown('commandcode'), false);
    markProviderCooldown('commandcode', 5000);
    assert.equal(isProviderCoolingDown('commandcode'), true);
    resetProviderCooldowns();
    assert.equal(isProviderCoolingDown('commandcode'), false);

    const state = base();
    const pPatch = buildPersonaAgendaPatch([{ npc: 'Ottilie', updatedAgenda: 'Guard the eastern stair until dawn' }]);
    const next = reducer(state, { type: 'APPLY_AGENT_ENRICHMENT', payload: pPatch });
    assert.equal(next.npcMemory.Ottilie.agenda, 'Guard the eastern stair until dawn');
  });

  test('Specialist council degrades deterministically when offline without throwing', async () => {
    resetAgentCircuitBreaker();
    const state = base();
    const origFetch = globalThis.fetch;
    globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
    try {
      const pre = await runPreTurnCouncil(state, 'I decline the offer and sit quietly.');
      assert.equal(pre.enabled, true);
      assert.equal(pre.results.intent.speechAct, 'refusal');
      assert.equal(pre.results.pacing.paceMode, 'calm');
      let artCalled = false;
      await runPostTurnCouncil(state, { prose: 'Quiet rain.', locationChanged: true }, {
        onArtReady: () => { artCalled = true; },
      });
      assert.equal(artCalled, true);
    } finally {
      globalThis.fetch = origFetch;
      resetAgentCircuitBreaker();
    }
  });

  test('v2 deterministic world systems, quote-masked live parser, healed JSON & conditional agents', async () => {
    // 1. Quote-masked live narrative-parser + self-healing JSON
    assert.deepEqual(detectAcquiredItems('Ottilie laughs, "You find a ruby dagger in the vault!"'), []);
    assert.equal(detectLocationChange('Hask warns, "Tomorrow you arrive at Silverkeep."'), null);
    assert.equal(detectCharacterForm('"A curse could turn you into a red fox," she jokes.', 'human'), null);
    assert.equal(detectAcquiredGold('"I will pay you 50 gold tomorrow!"'), 0);
    assert.deepEqual(parseLooseJson('```json\n{“location”: “Helios-9”, “xp”: 10,\n```'), { location: 'Helios-9', xp: 10 });

    // 2. Five deterministic world systems (zero LLM)
    assert.equal(advanceWeatherMarkov('rain', 'scifi', 'winter', () => 0.1), 'clear');
    const eco = getLocationAtmosphere({ locationEnvironment: 'cave', timeOfDay: 'night', weather: 'clear' });
    assert.equal(eco.lightLevel, 'dark');
    assert.equal(eco.visibilityPenalty, -3);

    const state = base();
    state.zoneStates = { 'Aurelia Crossing': 'besieged' };
    const mkt = computeMarketSnapshot(state, 'Aurelia Crossing');
    assert.ok(mkt.priceMultiplier > 1.0 && mkt.scarcityTags.includes('besieged'));

    state.pinnedClues = [
      { id: 'c1', text: 'Cracked obsidian seal by east quay' },
      { id: 'c2', text: 'Missing bronze lantern oil shipment' },
      { id: 'c3', text: 'Silver ink ledger stamped third bell' },
    ];
    assert.equal(findUnlinkedClueCluster(state).needsPayoff, true);
    assert.equal(shouldRunMysteryWeaver(state), true);
    assert.ok(queryEvidenceForSubject(state, 'obsidian').length >= 1);

    state.day = 2;
    state.worldGraph = { edges: [{ from: 'Aurelia Crossing', to: 'Rust Quay' }] };
    state.npcMemory = { Ottilie: { location: 'Aurelia Crossing' } };
    state.causalEvents = [
      { id: 'e1', location: 'Aurelia Crossing', day: 2, summary: 'local bell' },
      { id: 'e2', location: 'Rust Quay', day: 1, summary: 'adjacent yesterday' },
      { id: 'e3', location: 'Rust Quay', day: 2, summary: 'adjacent today too soon' },
      { id: 'e4', location: 'Helios-9', day: 1, summary: 'distant secret' },
    ];
    const scoped = getWitnessScopedEvents(state, 'Ottilie').map(e => e.id);
    assert.deepEqual(scoped, ['e1', 'e2']);

    const surv = evaluateEnvironmentAffordances({
      locationEnvironment: 'cave', timeOfDay: 'night', resources: { torches: 0, rations: 1 },
      character: { form: 'red fox', bodyPreference: 'feral' },
    });
    assert.equal(surv.needsLight, true);
    assert.ok(surv.formPerks.length > 0);

    // 3. Conditional extraction_verifier & mystery_weaver gating
    assert.equal(shouldRunExtractionVerifier({ lowConfidenceSpans: [] }), false);
    assert.equal(shouldRunExtractionVerifier({ lowConfidenceSpans: [{ kind: 'npc', text: 'Ash Pillar' }] }), true);
    const vPatch = buildExtractionVerifierPatch(state, {
      verifiedNpcs: [{ name: 'Maren Voss', description: 'Dock clerk' }],
      rejectNames: ['Ash Pillar'],
    }, { turnNpcNamesAdded: ['Ash Pillar'] });
    assert.equal(vPatch.verifiedNpcs[0].name, 'Maren Voss');
    assert.deepEqual(vPatch.sceneryRejects, ['Ash Pillar']);

    resetAgentCircuitBreaker();
    setAgentCouncilPrefs({ preset: 'full' });
    const fired = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (_url, opts) => {
      const body = JSON.parse(opts.body);
      fired.push(body.agentId);
      const map = {
        mystery_weaver: { brief: 'Connect the obsidian seal to the bronze lantern ledger.' },
        extraction_verifier: { verifiedNpcs: [{ name: 'Vela', description: 'Archivist' }], rejectNames: [] },
      };
      return Response.json({ agentId: body.agentId, provider: 'commandcode', content: JSON.stringify(map[body.agentId] || {}), tokens: 18 });
    };
    try {
      const pre = await runPreTurnCouncil(state, 'I compare my notes quietly.');
      assert.ok(fired.includes('mystery_weaver'));
      assert.match(pre.briefsText, /MYSTERY PAYOFF|UNIFIED SCENE DIRECTION/);

      let verifiedResult = null;
      await runPostTurnCouncil(state, {
        prose: 'Vela checks the register.',
        lowConfidenceSpans: [{ kind: 'npc', text: 'Vela', reason: 'ambiguous' }],
      }, { onExtractionVerifyReady: (v) => { verifiedResult = v; } });
      assert.ok(fired.includes('extraction_verifier'));
      assert.equal(verifiedResult?.verifiedNpcs?.[0]?.name, 'Vela');
    } finally {
      globalThis.fetch = origFetch;
    }
  });
}
