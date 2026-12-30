export async function runWave4({
  test, assert, base, reducer, initialState, Store,
  putSaveRecord, getSaveRecord, resolveDockClerkGuidedTurn,
  followIdentity, restoreIdentity, prepareTurnDraft, commitTurnDraft,
  upsertOffer, summarizeOffersForPrompt,
}) {
  test('Wave 4: stale-tab CAS save conflict rejects old base and degraded quota never emits saved', async () => {
    const owner = 'CasConflictUser';
    const slot = 'auto';
    Store.delete(owner, slot);
    const init = {
      ...base(),
      turn: 1,
      resources: { ...base().resources, gold: 30 },
      history: [{ type: 'narration', text: 'Row0' }],
    };
    const rev1 = await Store.saveAsync(owner, slot, init);
    assert.equal(rev1.saveRevision, 1);

    // Tab A and Tab B both load revision 1 independently
    const tabA = Store.restore(await Store.loadAsync(owner, slot), []);
    const tabB = Store.restore(await Store.loadAsync(owner, slot), []);
    assert.equal(tabA.saveRevision, 1);
    assert.equal(tabB.saveRevision, 1);

    // Tab A earns 7 gold and saves revision 2
    const rev2 = await Store.saveAsync(owner, slot, {
      ...tabA,
      turn: 2,
      resources: { ...tabA.resources, gold: 37 },
      history: [...tabA.history, { type: 'narration', text: 'Row1' }],
    });
    assert.equal(rev2.saveRevision, 2);

    // Tab B tries to save its stale revision 1 snapshot — must fail with SAVE_CONFLICT
    let conflictErr = null;
    try {
      await Store.saveAsync(owner, slot, { ...tabB, toast: 'Status' });
    } catch (err) {
      conflictErr = err;
    }
    assert.equal(conflictErr?.code, 'SAVE_CONFLICT');
    assert.equal(Store.lastPersistStatus.state, 'conflict');

    // Stored record remains Tab A's revision 2 (37 gold, 2 entries)
    const afterConflict = await Store.loadAsync(owner, slot);
    assert.equal(afterConflict.saveRevision, 2);
    assert.equal(afterConflict.resources.gold, 37);
    assert.equal(afterConflict.history.length, 2);

    // Deliberate undo with valid base revision 2 succeeds (turn drops from 2 to 1)
    const loadedRev2 = Store.restore(afterConflict, []);
    const rev3 = await Store.saveAsync(owner, slot, { ...loadedRev2, turn: 1 });
    assert.equal(rev3.saveRevision, 3);

    // Direct putSaveRecord CAS rejects stale expectedRevision
    let dbConflict = null;
    try {
      await putSaveRecord(`${owner}:${slot}`, { saveRevision: 4, turn: 99 }, { expectedRevision: 1 });
    } catch (err) {
      dbConflict = err;
    }
    assert.equal(dbConflict?.code, 'SAVE_CONFLICT');
    const dbRec = await getSaveRecord(`${owner}:${slot}`);
    assert.equal(dbRec.saveRevision, 3);

    // Degraded mode (!indexedDB + localStorage QuotaExceededError) must emit degraded, never saved
    const savedSetItem = globalThis.localStorage.setItem;
    try {
      globalThis.localStorage.setItem = () => {
        const q = new Error('QuotaExceededError');
        q.name = 'QuotaExceededError';
        throw q;
      };
      Store.save('QuotaUser', 'auto', { ...base(), turn: 196 });
      assert.equal(Store.lastPersistStatus.state, 'degraded');
    } finally {
      globalThis.localStorage.setItem = savedSetItem;
    }
  });

  test('Wave 4: Dock Clerk separates inspection/refusal from consent and pet naming spares upright hero', () => {
    const offerState = {
      ...base(),
      guidedMode: true,
      currentLocation: 'Aurelia Crossing',
      flags: { dock_work: 'offer' },
      quests: { active: [], completed: [], failed: [] },
    };
    const runOfferCmd = (command) => {
      const prepared = prepareTurnDraft({
        committedState: offerState,
        command,
        options: { skipDirector: true, fixedRoll: 15 },
      });
      const reply = resolveDockClerkGuidedTurn(prepared.draft);
      return commitTurnDraft({ draft: prepared.draft, rawReply: reply }).committedState;
    };

    for (const nonConsent of ['Read the signatures', 'I agree to nothing', 'I do not accept this job', 'What would happen if I sign?']) {
      const next = runOfferCmd(nonConsent);
      assert.equal(next.flags.dock_work, 'offer', `"${nonConsent}" wrongly left offer stage`);
      assert.equal(next.quests.active.length, 0, `"${nonConsent}" wrongly created an active quest`);
    }

    const accepted = runOfferCmd('I accept the job');
    assert.equal(accepted.flags.dock_work, 'road');
    assert.equal(accepted.quests.active.length, 1);

    // Upright human hero asking for a pet name must keep their own name
    const mira = { name: 'Mira', race: 'Human', class: 'Mage', form: 'Human' };
    const afterPetAsk = followIdentity(mira, 'Give me a new name for the pet', 'The hound wags its tail. "Ash," the stablehand suggests.');
    assert.equal(afterPetAsk.name, 'Mira');

    // Feral hero Ron -> Cinder continuity still works
    const ron = { name: 'Ron', race: 'Kitsune', class: 'Mage', form: 'disembodied ember kitsune spirit' };
    const restored = restoreIdentity(ron, [
      { type: 'narration', text: 'You come up gasping on four paws with nine ember-tipped tails.' },
      { type: 'action', text: '(a new name for the pet ; also maybe give rust his reward )' },
      { type: 'narration', text: 'Rust steps in close. "Cinder," he says.' },
      { type: 'action', text: 'there is no real reason for cinder to trust anyone' },
    ]);
    assert.equal(restored.name, 'Cinder');
  });

  test('Wave 4: omitted NPC knowledge preserves facts across turns, case-insensitive dedup & editor correction', () => {
    const start = {
      ...base(),
      guidedMode: false,
      currentLocation: 'Aurelia Crossing',
      rngSeed: 4242,
      npcMemory: {},
    };
    const turn1Prep = prepareTurnDraft({
      committedState: start,
      command: 'I tell Lysa about the key',
      options: { skipDirector: true, fixedRoll: 15 },
    });
    const turn1 = commitTurnDraft({
      draft: turn1Prep.draft,
      rawReply: 'The bell rings.\n<<<ARCANE_STATE_DELTA>>>\n{"npcMemory":{"name":"Lysa","knowledge":"Key below stair","relationship":1}}',
    }).committedState;
    assert.deepEqual(turn1.npcMemory.Lysa.knowledgeAbout, ['Key below stair']);
    assert.equal(turn1.npcMemory.Lysa.relationship, 1);

    // Second turn: relationship-only update (omits knowledge) must NOT erase existing fact
    const turn2Prep = prepareTurnDraft({
      committedState: turn1,
      command: 'I talk to Lysa',
      options: { skipDirector: true, fixedRoll: 15 },
    });
    const turn2 = commitTurnDraft({
      draft: turn2Prep.draft,
      rawReply: 'The bell rings.\n<<<ARCANE_STATE_DELTA>>>\n{"npcMemory":{"name":"Lysa","relationship":1}}',
    }).committedState;
    assert.deepEqual(turn2.npcMemory.Lysa.knowledgeAbout, ['Key below stair']);
    assert.equal(turn2.npcMemory.Lysa.relationship, 2);

    // Lowercase "lysa" merges into unique existing "Lysa" rather than splitting records
    const turn3Prep = prepareTurnDraft({
      committedState: turn2,
      command: 'I talk to lysa',
      options: { skipDirector: true, fixedRoll: 15 },
    });
    const turn3 = commitTurnDraft({
      draft: turn3Prep.draft,
      rawReply: 'The bell rings.\n<<<ARCANE_STATE_DELTA>>>\n{"npcMemory":{"name":"lysa","relationship":1,"knowledge":"Heron"}}',
    }).committedState;
    assert.equal(Object.keys(turn3.npcMemory).length, 1);
    assert.deepEqual(turn3.npcMemory.Lysa.knowledgeAbout, ['Key below stair', 'Heron']);
    assert.equal(turn3.npcMemory.Lysa.relationship, 3);

    // Explicit correction replaces facts; explicit clearKnowledge clears them
    const corrected = reducer(turn3, { type: 'NPC_MEMORY', payload: { name: 'Lysa', correction: true, knowledge: ['Key moved to cellar'] } });
    assert.deepEqual(corrected.npcMemory.Lysa.knowledgeAbout, ['Key moved to cellar']);
    const cleared = reducer(corrected, { type: 'NPC_MEMORY', payload: { name: 'Lysa', clearKnowledge: true } });
    assert.deepEqual(cleared.npcMemory.Lysa.knowledgeAbout, []);
  });

  test('Wave 4: offers keep distinct IDs, lock zero prices, retain accepted past 25, and pins avoid collisions', () => {
    // Distinct explicit IDs with identical title stay separate
    let offers = upsertOffer([], { id: 'j', title: 'Escort', payer: 'Lysa', terms: 'At dusk', status: 'accepted', rewardGold: 12 }, 3);
    offers = upsertOffer(offers, { id: 'k', title: 'Escort', payer: 'Ben', terms: 'At dawn', status: 'accepted', rewardGold: 50 }, 9);
    assert.equal(offers.length, 2);
    assert.equal(offers.find(o => o.id === 'j').payer, 'Lysa');
    assert.equal(offers.find(o => o.id === 'k').payer, 'Ben');

    // Accepted offer cannot silently expire
    offers = upsertOffer(offers, { id: 'j', title: 'Escort', status: 'expired' }, 10);
    assert.equal(offers.find(o => o.id === 'j').status, 'accepted');

    // Zero-reward / zero-advance acceptance stays locked at 0
    let zeroOffers = upsertOffer([], { id: 'z1', title: 'Favor', payer: 'Vix', status: 'accepted', rewardGold: 0, advanceGold: 0 }, 3);
    zeroOffers = upsertOffer(zeroOffers, { id: 'z1', title: 'Favor', status: 'fulfilled', rewardGold: 50, advanceGold: 9 }, 9);
    assert.equal(zeroOffers[0].rewardGold, 0);
    assert.equal(zeroOffers[0].advanceGold, 0);

    // 25+ offers never evict accepted job0 from state, prompt summary, or save/restore
    let s = { ...base(), worldOffers: [], pinnedClues: [] };
    s = reducer(s, { type: 'UPSERT_OFFER', payload: { id: 'job0', title: 'Job 0', status: 'accepted', rewardGold: 12 } });
    for (let i = 1; i <= 25; i += 1) {
      s = reducer(s, { type: 'UPSERT_OFFER', payload: { id: `job${i}`, title: `Job ${i}`, status: 'offered', rewardGold: 12 } });
    }
    assert.ok(s.worldOffers.some(o => o.id === 'job0' && o.status === 'accepted'));
    assert.ok(summarizeOffersForPrompt(s.worldOffers).includes('Job 0'));

    // Same-turn PIN_CLUE with identical 16-char prefix produces two distinct clues; 42 pins survive restore
    s = { ...s, turn: 2 };
    s = reducer(s, { type: 'PIN_CLUE', payload: { text: 'The key is under stair A' } });
    s = reducer(s, { type: 'PIN_CLUE', payload: { text: 'The key is under stair B' } });
    assert.equal(s.pinnedClues.length, 2);
    for (let i = 0; i < 42; i += 1) {
      s = reducer(s, { type: 'PIN_CLUE', payload: { text: `Clue record #${i}` } });
    }
    assert.equal(s.pinnedClues.length, 44);
    Store.save('OffersPinsUser', '1', s);
    const restored = Store.restore(Store.load('OffersPinsUser', '1'), []);
    assert.ok(restored.worldOffers.some(o => o.id === 'job0'));
    assert.equal(restored.pinnedClues.length, 44);
  });

  test('Wave 4: EQUIP_ITEM and REMOVE_ITEM enforce binding curses and clean up dangling curse IDs', () => {
    const one = {
      id: 'one',
      name: 'Cursed Blade',
      slot: 'mainhand',
      type: 'weapon',
      curse: { id: 'curse_call', name: 'Call', revealed: false, removed: false, effect: { kind: 'binding' } },
    };
    const two = { id: 'two', name: 'Iron Sword', slot: 'mainhand', type: 'weapon' };
    let s = { ...initialState, inventory: [one, two], equipment: {}, curses: [] };

    // Equip one (binding curse activates)
    s = reducer(s, { type: 'EQUIP_ITEM', payload: { slot: 'mainhand', itemId: 'one' } });
    assert.equal(s.equipment.mainhand?.id, 'one');

    // Reset revealed to false to verify swap attempt reveals hidden binding without moving items
    s = {
      ...s,
      curses: s.curses.map(c => ({ ...c, revealed: false })),
      equipment: { ...s.equipment, mainhand: { ...s.equipment.mainhand, curse: { ...s.equipment.mainhand.curse, revealed: false } } },
    };

    // Attempt to swap weapon two onto bound mainhand — MUST refuse & reveal binding
    s = reducer(s, { type: 'EQUIP_ITEM', payload: { slot: 'mainhand', itemId: 'two' } });
    assert.equal(s.equipment.mainhand?.id, 'one');
    assert.ok(s.inventory.some(i => i.id === 'two'));
    assert.equal(s.curses.find(c => c.itemId === 'one')?.revealed, true);

    // Attempt to REMOVE_ITEM on bound equipped weapon — MUST refuse
    s = reducer(s, { type: 'REMOVE_ITEM', payload: 'one' });
    assert.equal(s.equipment.mainhand?.id, 'one');

    // After breaking curse via REMOVE_CURSE, swap succeeds and REMOVE_ITEM cleans up cleanly
    const curseId = s.curses.find(c => c.itemId === 'one')?.id;
    s = reducer(s, { type: 'REMOVE_CURSE', payload: curseId });
    s = reducer(s, { type: 'EQUIP_ITEM', payload: { slot: 'mainhand', itemId: 'two' } });
    assert.equal(s.equipment.mainhand?.id, 'two');
    assert.ok(s.inventory.some(i => i.id === 'one'));

    s = reducer(s, { type: 'REMOVE_ITEM', payload: 'one' });
    assert.ok(!s.inventory.some(i => i.id === 'one'));
    assert.ok(!s.curses.some(c => c.itemId === 'one'));
  });
}
