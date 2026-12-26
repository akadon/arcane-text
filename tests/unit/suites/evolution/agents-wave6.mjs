export async function runAgentsWave6({
  test, assert, base, reducer, AGENT_IDS, ALLOWED_AGENT_IDS,
  resetAgentCircuitBreaker, setAgentCouncilPrefs, runPreTurnCouncil, runPostTurnCouncil,
  setHostilityWatch, getHostilityWatch, setVisualContinuity, getVisualContinuity,
  buildVowGoalPatch, buildClockTensionPatch, buildVisualContinuityPatch,
  buildCodexLorePatch, buildOffscreenAgendaPatch,
  runDreamCampfireWeaver, runContractBoardCurator, runItemAppraiserAgent, runCodexHistorianAgent,
  runSpecialistAgent, requestStory, resetProviderCooldowns, generateSceneImagePrompt,
}) {
  test('Wave 6: 50-agent gateway whitelist parity & pre-turn scene/ecology/gossip/telegraph fan-out', async () => {
    assert.equal(AGENT_IDS.length, 50);
    for (const id of AGENT_IDS) {
      assert.equal(ALLOWED_AGENT_IDS.has(id), true, `Gateway ALLOWED_AGENT_IDS missing ${id}`);
    }

    resetAgentCircuitBreaker();
    setAgentCouncilPrefs({ preset: 'full' });
    setHostilityWatch({ severity: 'mild', hostilityDrift: true, note: 'Keep dock guards polite unless provoked.' });

    const state = base();
    state.turn = 3;
    state.weather = 'rain';
    state.timeOfDay = 'night';
    state.locationEnvironment = 'town';
    state.fate = { spark: 1, dread: 3 };

    const seen = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (_url, opts) => {
      const body = JSON.parse(opts.body);
      seen.push(body.agentId);
      const map = {
        emotion_tone_detector: { playerTone: 'warm', subtext: 'seeking peace', brief: 'Mirror calm warmth.' },
        spatial_stage_director: { positions: 'by the rain-slick door', exits: 'harbor stair', brief: 'Keep lantern in hand.' },
        ecology_weather_director: { sensoryDetail: 'Rain beads along copper eaves.', brief: 'Wet cobblestones.' },
        rumor_gossip_scout: { overheardLine: 'Dockers whisper the tide bell ran late.', brief: 'Overheard dock chatter.' },
        threat_telegraph_director: { warningSign: 'Two watch lanterns pause near the pier.', peacefulExit: 'duck into the teahouse', brief: 'Show clear detour.' },
      };
      return Response.json({ agentId: body.agentId, provider: 'commandcode', content: JSON.stringify(map[body.agentId] || {}), tokens: 20 });
    };
    try {
      const council = await runPreTurnCouncil(state, 'I walk slowly down the wet quay.');
      assert.ok(seen.includes('emotion_tone_detector'));
      assert.ok(seen.includes('spatial_stage_director'));
      assert.ok(seen.includes('ecology_weather_director'));
      assert.ok(seen.includes('rumor_gossip_scout'));
      assert.ok(seen.includes('threat_telegraph_director'));
      assert.match(council.briefsText, /DE-ESCALATION GUARD/);
      assert.equal(council.results.emotion?.playerTone, 'warm');
      assert.equal(council.results.gossip?.overheardLine, 'Dockers whisper the tide bell ran late.');
    } finally {
      globalThis.fetch = origFetch;
      setHostilityWatch(null);
    }
  });

  test('Wave 6: post-turn vows, clocks (calm-safe), hostility guard, visual lock, codex lore & per-NPC offscreen sim', async () => {
    resetAgentCircuitBreaker();
    setAgentCouncilPrefs({ preset: 'full' });
    const state = base();
    state.turn = 4;
    state.vows = [{ id: 'v1', title: 'Find Maren Voss', progress: 2, max: 10, completed: false }];
    state.worldClocks = [{ id: 'clk1', name: 'Harbor Lock', location: 'Aurelia Crossing', progress: 3, max: 4 }];
    state.npcMemory = {
      Ottilie: { location: 'Aurelia Crossing', relationship: 2, lastMet: 3, agenda: 'tend shrine' },
      Hask: { location: 'East Gate', relationship: 0, lastMet: 2, agenda: 'audit manifests' },
    };

    // Calm beat must NOT push clock 3/4 -> climax 4/4
    const blockedCalmClock = buildClockTensionPatch(state, { clockDeltas: [{ id: 'clk1', delta: 1 }] }, { command: 'I sit quietly and rest.' });
    assert.equal(blockedCalmClock, null, 'calm beat must never climax a world clock');
    const validSlowClock = buildClockTensionPatch(state, { clockDeltas: [{ id: 'clk1', delta: -1 }] }, { command: 'I negotiate a delay.' });
    assert.equal(validSlowClock.clockDeltas[0].delta, -1);

    const seen = [];
    const offscreenTargets = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (_url, opts) => {
      const body = JSON.parse(opts.body);
      seen.push(body.agentId);
      if (body.agentId === 'npc_agenda_simulator') {
        const match = body.messages[0].content.match(/daily life for ([^.]+)\./);
        const npc = match ? match[1] : 'Hask';
        offscreenTargets.push(npc);
        return Response.json({
          agentId: 'npc_agenda_simulator',
          provider: 'commandcode',
          content: JSON.stringify({ npc, nextAgenda: 'check Berth 4 ledger', offscreenNote: 'Finished evening inventory.' }),
          tokens: 20,
        });
      }
      const map = {
        vow_goal_tracker: { vowAdvances: [{ id: 'v1', boxes: 5 }] },
        clock_tension_detector: { clockDeltas: [{ id: 'clk1', delta: -1 }] },
        hostility_safety_auditor: { hostilityDrift: true, severity: 'mild', correctionNote: 'Soften guard posture next turn.' },
        visual_continuity_auditor: { outfitTags: 'navy cloak, lantern', persistentDetails: 'rain-damp scarf', anatomyMismatch: false },
        codex_lore_curator: { entries: [{ name: 'Tide Bell', description: 'Rung at harbor curfew.' }] },
      };
      return Response.json({ agentId: body.agentId, provider: 'commandcode', content: JSON.stringify(map[body.agentId] || {}), tokens: 20 });
    };
    try {
      let next = state;
      await runPostTurnCouncil(state, {
        command: 'I talk with Ottilie at the stair.',
        prose: 'Ottilie hands you a copy of the Tide Bell schedule.',
        dayChanged: true,
      }, {
        onVowGoalReady: (d) => { const p = buildVowGoalPatch(next, d); if (p) next = reducer(next, { type: 'APPLY_AGENT_ENRICHMENT', payload: p }); },
        onClockTensionReady: (d) => { const p = buildClockTensionPatch(next, d, { command: 'negotiate' }); if (p) next = reducer(next, { type: 'APPLY_AGENT_ENRICHMENT', payload: p }); },
        onVisualContinuityReady: (d) => { const p = buildVisualContinuityPatch(d); if (p) next = reducer(next, { type: 'APPLY_AGENT_ENRICHMENT', payload: p }); },
        onCodexLoreReady: (d) => { const p = buildCodexLorePatch(next, d); if (p) next = reducer(next, { type: 'APPLY_AGENT_ENRICHMENT', payload: p }); },
        onNpcAgendaSimReady: (d) => { const p = buildOffscreenAgendaPatch(next, d); if (p) next = reducer(next, { type: 'APPLY_AGENT_ENRICHMENT', payload: p }); },
      });

      assert.ok(seen.includes('vow_goal_tracker'));
      assert.ok(seen.includes('clock_tension_detector'));
      assert.ok(seen.includes('hostility_safety_auditor'));
      assert.ok(seen.includes('visual_continuity_auditor'));
      assert.ok(seen.includes('codex_lore_curator'));
      assert.ok(seen.includes('npc_agenda_simulator'));

      assert.equal(next.vows[0].progress, 4, 'vow progress must clamp to +2 per turn');
      assert.equal(next.worldClocks[0].progress, 2, 'clock delta -1 applied cleanly');
      assert.match(next.character.visualNotes || '', /navy cloak/);
      assert.equal(next.codex.terms.some(t => t.name === 'Tide Bell'), true);
      assert.deepEqual(offscreenTargets, ['Hask'], 'must simulate ONLY offscreen NPCs (skip Ottilie who is in prose)');
      assert.equal(next.npcMemory.Hask.agenda, 'check Berth 4 ledger');
      assert.equal(next.npcMemory.Hask.offscreenNote, 'Finished evening inventory.');
      assert.equal(getHostilityWatch()?.severity, 'mild');
      assert.equal(getVisualContinuity()?.outfitTags, 'navy cloak, lantern');
    } finally {
      globalThis.fetch = origFetch;
      setHostilityWatch(null);
      setVisualContinuity(null);
    }
  });

  test('Wave 6: interactive modal agents (dreams, board curator, item appraiser & codex historian) scrub hidden curses', async () => {
    resetAgentCircuitBreaker();
    const state = base();
    state.curses = [{ id: 'c_hex', name: 'crimson rot', revealed: false }];
    state.npcMemory = { Ottilie: { relationship: 3, agenda: 'guard shrine', knowledgeAbout: ['keeps brass key'] } };

    const origFetch = globalThis.fetch;
    globalThis.fetch = async (_url, opts) => {
      const body = JSON.parse(opts.body);
      const map = {
        dream_campfire_weaver: { vignette: 'Warm embers crackle while crimson rot fades in memory.', mood: 'restful' },
        contract_board_curator: { contracts: [{ id: 'b1', title: 'Escort Salt Barge', rank: 'Copper', reward: '40 gp', cmd: 'accept salt barge escort' }] },
        item_appraiser_agent: { appraisal: 'Etched brass ring hiding crimson rot.', practicalTip: 'Identify carefully.' },
        codex_historian_agent: { dossier: 'Ottilie guards the shrine and avoids crimson rot.', openQuestion: 'Who forged the brass key?' },
      };
      return Response.json({ agentId: body.agentId, provider: 'commandcode', content: JSON.stringify(map[body.agentId] || {}), tokens: 22 });
    };
    try {
      const dream = await runDreamCampfireWeaver(state, { kind: 'long_rest' });
      assert.doesNotMatch(dream.data.vignette, /crimson rot/i);

      const board = await runContractBoardCurator(state);
      assert.equal(board.data.contracts.length, 1);
      assert.equal(board.data.contracts[0].title, 'Escort Salt Barge');

      const appr = await runItemAppraiserAgent(state, { id: 'i1', name: 'Cursed Ring', identified: false });
      assert.doesNotMatch(appr.data.appraisal, /crimson rot/i);

      const hist = await runCodexHistorianAgent(state, { category: 'npcs', entry: { name: 'Ottilie', description: 'Shrine keeper' } });
      assert.doesNotMatch(hist.data.dossier, /crimson rot/i);
      assert.match(hist.data.openQuestion, /brass key/i);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  test('Wave 6.5: 1-shot JSON micro-repair, shared 402 provider cooldown, and feral-safe visualNotes in ComfyUI prompts', async () => {
    resetAgentCircuitBreaker();
    let calls = 0;
    const repairFetch = async () => {
      calls += 1;
      if (calls === 1) {
        return Response.json({ agentId: 'lore_oracle', provider: 'commandcode', content: 'not valid json at all', tokens: 12 });
      }
      return Response.json({ agentId: 'lore_oracle', provider: 'commandcode', content: JSON.stringify({ answer: 'Repaired cleanly.' }), tokens: 14 });
    };
    const repaired = await runSpecialistAgent('lore_oracle', [{ role: 'user', content: 'test' }], { fetchImpl: repairFetch });
    assert.equal(repaired.ok, true);
    assert.equal(repaired.data.answer, 'Repaired cleanly.');
    assert.equal(calls, 2, 'should perform exactly 1 micro-repair call on same route');

    resetProviderCooldowns();
    const origFetch = globalThis.fetch;
    const hitModels = [];
    globalThis.fetch = async (_url, opts) => {
      const m = JSON.parse(opts.body).model;
      hitModels.push(m);
      if (m === 'deepseek/deepseek-v4-flash') {
        return Response.json({ error: 'insufficient_credits' }, { status: 402 });
      }
      return Response.json({ choices: [{ message: { content: 'Lanterns glow along the quay.' }, finish_reason: 'stop' }] });
    };
    try {
      await requestStory({ messages: [{ role: 'user', content: 'look' }], stream: false });
      await requestStory({ messages: [{ role: 'user', content: 'walk' }], stream: false });
      assert.equal(hitModels.filter(m => m === 'deepseek/deepseek-v4-flash').length, 1, '402 depleted provider should cool down for subsequent turn');
    } finally {
      globalThis.fetch = origFetch;
      resetProviderCooldowns();
    }

    const uprightPrompt = generateSceneImagePrompt('Rain falls.', 'Ron', 'Aurelia Crossing', 'rain', undefined, 'human', '', '', [], {
      visualNotes: 'navy cloak, brass lantern',
    });
    assert.match(uprightPrompt, /navy cloak/i);
    assert.match(uprightPrompt, /brass lantern/i);

    const feralPrompt = generateSceneImagePrompt('Rain falls.', 'Cinder', 'Forest', 'rain', undefined, 'feral red fox', '', '', [], {
      imageMode: 'feral',
      visualNotes: 'navy cloak, amber collar, rain-damp fur',
    });
    assert.doesNotMatch(feralPrompt, /\bcloak\b/i, 'feral mode must strip clothes from visualNotes');
    assert.match(feralPrompt, /rain-damp fur/i);
  });
}
