export async function runIntegrity({
  test, assert, clone, initialState, reducer, Store, storage,
  prepareTurnDraft, commitTurnDraft, parseStateBlock, STATE_DELIMITER,
  evaluateTransformationDefense, requestStory, STORY_ROUTES,
  characterPortraitSignature, generateCharacterPortraitPrompt, generateSceneImagePrompt,
  beginAtMarket, resolveDockClerkGuidedTurn,
  upsertOffer, transitionOffer, summarizeOffersForPrompt,
  applyComfyPreset, resolveRenderProfile, proseToBooruTags, buildDynamicWorldMapPrompt,
  buildMemoryDocuments,
}) {
  const mkHero = () => {
    const s = clone(initialState);
    s.character = {
      ...s.character,
      name: 'Mira',
      race: 'Human',
      class: 'Mage',
      hp: 18,
      maxHp: 18,
      stats: { str: 10, dex: 12, con: 12, int: 16, wis: 12, cha: 14 },
    };
    s.story = { id: 'integrity', title: 'Integrity', startPrompt: 'Test world.' };
    s.currentLocation = 'Aurelia Crossing';
    s.locationEnvironment = 'town';
    s.resources = { gold: 30, rations: 5, torches: 2, ammo: 0, components: 0 };
    s.rngSeed = 4242;
    return s;
  };

  test('§4.1 compact storage undo/redo preserves exact history window across all 8 sizes', () => {
    const cases = [
      { count: 15, lean: false },
      { count: 298, lean: false },
      { count: 299, lean: false },
      { count: 300, lean: false },
      { count: 997, lean: false },
      { count: 77, lean: true },
      { count: 80, lean: true },
      { count: 998, lean: true },
    ];
    for (const { count, lean } of cases) {
      const s = mkHero();
      s.history = Array.from({ length: count }, (_, i) => ({ type: 'narration', text: `H${i}`, turn: 0 }));
      const prep = prepareTurnDraft({
        committedState: s,
        command: 'I accept the job',
        options: { fixedNatural: 15, skipDirector: true },
      });
      assert.equal(prep.ok, true);
      const rawReply = `The bell rings.\n${STATE_DELIMITER}\n{"gold":7}`;
      const committed = commitTurnDraft({ draft: prep.draft, rawReply }).committedState;
      assert.equal(committed.resources.gold, 37);

      const user = `compact_${count}_${lean ? 'lean' : 'std'}`;
      const origSet = globalThis.localStorage.setItem;
      let threwOnce = false;
      if (lean) {
        globalThis.localStorage.setItem = (k, v) => {
          if (!threwOnce) { threwOnce = true; const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; }
          return origSet(k, v);
        };
      }
      try {
        Store._saveLocal(user, '1', committed);
      } finally {
        globalThis.localStorage.setItem = origSet;
      }
      const loaded = Store.load(user, '1');
      const restored = Store.restore(loaded, []);
      restored.undoStack = [];
      const undone = reducer(restored, { type: 'POP_UNDO_STATE' });
      assert.equal(undone.resources.gold, 30, `gold after undo (${count}, lean=${lean})`);
      assert.equal(undone.turn, 0, `turn after undo (${count}, lean=${lean})`);
      assert.equal(undone.history.at(-1)?.text, `H${count - 1}`, `last entry after undo (${count}, lean=${lean})`);
      const redone = reducer(undone, { type: 'REDO_STATE' });
      const bellCopies = redone.history.filter(e => e.text === 'The bell rings.').length;
      assert.equal(bellCopies, 1, `bell line copies after redo (${count}, lean=${lean})`);
      assert.equal(redone.resources.gold, 37, `gold after redo (${count}, lean=${lean})`);
    }
    storage.clear();
  });

  test('§4.2 intent and reward authorization rejects questions, refusals, greetings, and double-pay', () => {
    const blockedInputs = [
      'Ask about the job',
      'What is the deal?',
      'I do not accept this job',
      'How much does it pay?',
      'I politely decline',
      'I ask if I can take this job',
    ];
    for (const command of blockedInputs) {
      const s = mkHero();
      const prep = prepareTurnDraft({ committedState: s, command, options: { fixedNatural: 15, skipDirector: true } });
      const rawReply = `The bell rings.\n${STATE_DELIMITER}\n{"quests":[{"title":"Red Seal","status":"active","detail":"Carry it"}],"gold":7}`;
      const after = commitTurnDraft({ draft: prep.draft, rawReply }).committedState;
      assert.equal(after.quests.active.length, 0, `unexpected quest on "${command}"`);
      assert.equal(after.resources.gold, 30, `unexpected gold on "${command}"`);
    }

    // Explicit acceptance works
    {
      const s = mkHero();
      const prep = prepareTurnDraft({ committedState: s, command: 'I accept the job', options: { fixedNatural: 15, skipDirector: true } });
      const rawReply = `The bell rings.\n${STATE_DELIMITER}\n{"quests":[{"title":"Red Seal","status":"active","detail":"Carry it"}],"gold":7}`;
      const after = commitTurnDraft({ draft: prep.draft, rawReply }).committedState;
      assert.equal(after.quests.active.length, 1);
      assert.equal(after.resources.gold, 37);
    }

    // Greeting cannot spend gold, teleport, complete unknown quests, or jump to night
    {
      const s = mkHero();
      const prep = prepareTurnDraft({ committedState: s, command: 'hello', options: { fixedNatural: 15, skipDirector: true } });
      const rawReply = `Quiet.\n${STATE_DELIMITER}\n{"gold":-7,"location":"Vespera Port","quests":[{"title":"Red Seal","status":"completed"}],"timeOfDay":"night"}`;
      const after = commitTurnDraft({ draft: prep.draft, rawReply }).committedState;
      assert.equal(after.resources.gold, 30);
      assert.equal(after.currentLocation, 'Aurelia Crossing');
      assert.equal(after.quests.completed.length, 0);
      assert.equal(after.timeOfDay, 'morning');
    }

    // Top-level gold + loot gold on same purse pays once (37, not 44)
    {
      const s = mkHero();
      const prep = prepareTurnDraft({ committedState: s, command: 'I collect the purse', options: { fixedNatural: 15, skipDirector: true } });
      const rawReply = `You pocket it.\n${STATE_DELIMITER}\n{"gold":7,"loot":{"rarity":"common","gold":7}}`;
      const after = commitTurnDraft({ draft: prep.draft, rawReply }).committedState;
      assert.equal(after.resources.gold, 37);
    }
  });

  test('§4.3 transformation defense & dawn arrival sceneMeta alignment', () => {
    for (const cmd of ['I use my lantern', 'I drink water']) {
      const s = mkHero();
      const prep = prepareTurnDraft({ committedState: s, command: cmd, options: { fixedNatural: 15, skipDirector: true } });
      const rawReply = `Nothing shifts.\n${STATE_DELIMITER}\n{"characterForm":"Fox"}`;
      const after = commitTurnDraft({ draft: prep.draft, rawReply }).committedState;
      assert.equal(after.character.form, '', `form changed unexpectedly on "${cmd}"`);
    }

    for (const cmd of ['I do not accept this curse', 'I accept the job', 'I drink water']) {
      const res = evaluateTransformationDefense(mkHero(), {
        nextForm: 'Fox',
        command: cmd,
        requireSave: true,
        random: () => 0.99,
      });
      assert.equal(res.resisted, true, `expected save resist on "${cmd}"`);
    }

    const nightState = { ...mkHero(), day: 3, timeOfDay: 'night' };
    const prep = prepareTurnDraft({ committedState: nightState, command: 'Wait until dawn', options: { fixedNatural: 15, skipDirector: true } });
    const rawReply = `First light spills over the quay.\n${STATE_DELIMITER}\n{"timeOfDay":"morning"}`;
    const after = commitTurnDraft({ draft: prep.draft, rawReply }).committedState;
    const lastNarr = after.history.findLast(e => e.type === 'narration');
    assert.equal(after.day, 4);
    assert.equal(lastNarr.sceneMeta.day, 4);
    assert.equal(lastNarr.sceneMeta.timeOfDay, 'morning');
    assert.equal(lastNarr.sceneMeta.fromDay, 3);
  });

  test('§4.4 canonical delta precedence & §4.6 typed transport retry bounds', async () => {
    const parsed = parseStateBlock(`Prose.\n\`\`\`json\n{"gold":9}\n\`\`\`\n${STATE_DELIMITER}\n{"gold":7}`);
    assert.equal(parsed.conflict, true);
    const goldUpdates = parsed.updates.filter(u => u.type === 'RESOURCE' && u.name === 'gold');
    assert.equal(goldUpdates.length, 1);
    assert.equal(goldUpdates[0].delta, 7);

    const savedFetch = globalThis.fetch;
    try {
      // HTTP 400 fails immediately after 1 attempt
      const calls400 = [];
      globalThis.fetch = async (_, opts) => {
        calls400.push(JSON.parse(opts.body).model);
        return new Response(JSON.stringify({ error: 'invalid_request' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
      };
      await assert.rejects(() => requestStory({ messages: [{ role: 'user', content: 'hi' }], stream: false }));
      assert.equal(calls400.length, 1);

      // 4 x 503 then 200 tries all 5 routes in exact fallback order, and resets next call
      const calls503 = [];
      globalThis.fetch = async (_, opts) => {
        calls503.push(JSON.parse(opts.body).model);
        if (calls503.length <= 4) return new Response(JSON.stringify({ error: 'provider_error' }), { status: 503, headers: { 'Content-Type': 'application/json' } });
        return new Response(JSON.stringify({ choices: [{ message: { content: 'Done.' }, finish_reason: 'stop' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      };
      const out = await requestStory({ messages: [{ role: 'user', content: 'hi' }], stream: false });
      assert.equal(out, 'Done.');
      assert.deepEqual(calls503, STORY_ROUTES.map(r => r.model));

      // HTTP 402 on OpenUncensored skips remaining OpenUncensored routes
      const calls402 = [];
      globalThis.fetch = async (_, opts) => {
        calls402.push(JSON.parse(opts.body).model);
        if (calls402.length === 1) return new Response(JSON.stringify({ error: 'provider_error' }), { status: 503, headers: { 'Content-Type': 'application/json' } });
        return new Response(JSON.stringify({ error: 'insufficient_credits' }), { status: 402, headers: { 'Content-Type': 'application/json' } });
      };
      await assert.rejects(() => requestStory({ messages: [{ role: 'user', content: 'hi' }], stream: false }));
      assert.equal(calls402.length, 2, 'should skip remaining OpenUncensored models after 402');
    } finally {
      globalThis.fetch = savedFetch;
    }
  });

  test('§4.5 branch retention pins main branch across 6 consecutive forks', () => {
    let s = { ...mkHero(), turn: 5, activeBranchId: 'main', timelineBranches: [], patchTimeline: [] };
    for (let i = 0; i < 6; i++) {
      s = reducer(s, { type: 'FORK_TIMELINE', payload: { turn: 4, label: `Fork ${i}` } });
    }
    assert.ok(s.timelineBranches.some(b => b.id === 'main'), 'main branch must remain pinned');
  });

  test('image generation identity signature, feral spirit cues & guided walk-away shift', () => {
    const baseHero = { name: 'Cinder', race: 'Kitsune', class: 'Mage', form: 'red fox', formDescription: 'disembodied ember fox spirit with nine tails', bodyPreference: 'auto' };
    const sigAuto = characterPortraitSignature(baseHero);
    const sigUp = characterPortraitSignature({ ...baseHero, bodyPreference: 'upright' });
    assert.notEqual(sigAuto, sigUp, 'bodyPreference change must invalidate portrait signature');

    const feralPortrait = generateCharacterPortraitPrompt(baseHero);
    assert.ok(feralPortrait.includes('nine flowing ember-tipped tails'));
    assert.ok(feralPortrait.includes('quadruped'));

    const feralScene = generateSceneImagePrompt('She strikes swiftly.', 'Cinder', 'Fox Shrine', 'night', undefined, 'red fox', '', '', [], {
      imageMode: 'feral',
      formDescription: 'disembodied ember fox spirit with nine tails and cloak',
    });
    assert.ok(feralScene.includes('nine flowing ember-tipped tails'));
    assert.ok(!feralScene.includes('weapons drawn'));
    assert.ok(!/\bcloak\b/i.test(feralScene));

    // Guided walk-away ordinary quay shift pays 3 gp once
    const s = mkHero();
    s.guidedMode = true;
    const market = beginAtMarket(s.character, 30);
    s.flags = { dock_work: 'market' };
    const shiftReply = resolveDockClerkGuidedTurn({ committedState: s, draftState: s, command: 'unload salt at the quay for day wages' });
    assert.ok(market.includes('wage board'));
    assert.ok(shiftReply.includes('three honest gold pieces'));
  });

  test('Pass 2: world offers lifecycle, pinned clues, ComfyUI preset forwarding & dynamic map prompt', () => {
    // Offer lifecycle: offered -> accepted (locked terms) -> paid (no regression)
    let offers = upsertOffer([], { id: 'o1', title: 'Sealed Case', payer: 'Guild', terms: '12 gp on delivery', rewardGold: 12, status: 'offered' }, 1);
    offers = transitionOffer(offers, 'o1', 'accepted', 2);
    offers = upsertOffer(offers, { id: 'o1', title: 'Sealed Case', terms: 'rewritten', rewardGold: 2, status: 'accepted' }, 3);
    assert.equal(offers[0].rewardGold, 12, 'accepted offer reward must remain locked');
    assert.equal(offers[0].terms, '12 gp on delivery');
    offers = transitionOffer(offers, 'o1', 'paid', 5);
    offers = upsertOffer(offers, { id: 'o1', title: 'Sealed Case', status: 'offered' }, 6);
    assert.equal(offers[0].status, 'paid', 'paid offer must never regress');
    assert.ok(summarizeOffersForPrompt(upsertOffer([], { title: 'Ferry Job', rewardGold: 8, status: 'offered' }, 1)).includes('Ferry Job'));

    // Pinned clues & RAG indexing
    let s = mkHero();
    s = reducer(s, { type: 'PIN_CLUE', payload: { id: 'c1', text: 'Red wax on the ferryman oar', location: 'Aurelia Crossing' } });
    s = reducer(s, { type: 'PIN_CLUE', payload: { id: 'c1', text: 'Red wax on the ferryman oar', location: 'Aurelia Crossing' } });
    assert.equal(s.pinnedClues.length, 1);
    s = reducer(s, { type: 'UPSERT_OFFER', payload: { id: 'o2', title: 'Ledger Run', rewardGold: 35, status: 'offered' } });
    const docs = buildMemoryDocuments(s);
    assert.ok(docs.some(d => d.kind === 'clue' && d.text.includes('Red wax')));
    assert.ok(docs.some(d => d.kind === 'offer' && d.text.includes('Ledger Run')));
    s = reducer(s, { type: 'UNPIN_CLUE', payload: 'c1' });
    assert.equal(s.pinnedClues.length, 0);

    // Preset -> Profile forwards cfgZeroStar & upscaleModel
    const ultra = applyComfyPreset('ultra');
    assert.equal(ultra.cfgZeroStar, true);
    const prof = resolveRenderProfile({ kind: 'portrait' }, ultra);
    assert.equal(prof.cfgZeroStar, true);
    assert.ok(prof.upscaleModel && prof.upscaleModel.includes('4x-UltraSharp'));
    applyComfyPreset('balanced');

    // Expression tags & dynamic world map prompt
    const expr = proseToBooruTags('She gasps and flashes a wary gaze near the mossy shrine.', 'Fox Shrine', 'night', 'Kitsune');
    assert.ok(expr.includes('startled expression') && expr.includes('ears perked'));
    assert.ok(expr.includes('mossy stone shrine'));
    const mapPrompt = buildDynamicWorldMapPrompt({
      nodes: {
        a: { name: 'Vespera Port', environment: 'port', status: 'charted' },
        b: { name: 'Helios-9 Arcology', environment: 'scifi', status: 'rumored' },
      },
    });
    assert.ok(mapPrompt.includes('coastal bay') && mapPrompt.includes('chrome arcology spire'));
  });
}
