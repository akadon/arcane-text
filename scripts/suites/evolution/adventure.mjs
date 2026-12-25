export async function runAdventure({
  test, base, Store, assert, commitTurnDraft,
  buildDockClerkOpeningReply, prepareTurnDraft, resolveDockClerkGuidedTurn, DOCK_CLERK_BOUNTY_ID, buildActionChoices,
  getClassCylinderClue, characterPortraitSignature, buildStructuredRecap, clone, buildOpenWorld,
  projectGraphToViewport, createAnatomyGraph, applyAnatomyMutation, generateCharacterPortraitPrompt, applyZoneChemistry,
  createZoneChemistryState, reducer, buildTurnPrompt, estimateTokenCount, executeCompanionGambit,
  sanitizeStateDelta,
}) {
test('Continue keeps the full chronicle in IndexedDB and bounds the browser fallback', async () => {
  const campaign = base();
  campaign.history = Array.from({ length: 427 }, (_, turn) => ({ type: 'narration', text: `Turn ${turn}` }));
  await Store.saveAsync('Long chronicle', 'auto', campaign);
  const copy = Store.load('Long chronicle', 'auto');
  assert.equal(copy.history.length, 300);
  assert.equal(copy.archivedHistoryCount, 127);
  const saved = await Store.loadAsync('Long chronicle', 'auto');
  assert.deepEqual(saved.history, campaign.history);
  assert.equal(saved.archivedHistoryCount, 0);
  assert.ok((await Store.adventures()).some(item => item.owner === 'Long chronicle' && item.name === 'Talia'));
});

function startGuided() {
  const state = { ...base(), guidedMode: true };
  const draft = { committedState: state, draftState: state, command: '', preEvents: [], check: null, skipStateUpdates: false };
  return commitTurnDraft({ draft, rawReply: buildDockClerkOpeningReply(state.character), options: { isOpening: true } }).committedState;
}

function guidedMove(state, move, fixedNatural = 18) {
  const choice = typeof move === 'number' ? state.actionChoices[move] : null;
  const command = choice?.command || move;
  const prep = prepareTurnDraft({ committedState: state, command, options: { fixedNatural, actionId: choice?.id } });
  assert.equal(prep.ok, true, `${command}: ${prep.reason}`);
  assert.equal(prep.draft.directorEvent, null);
  if (choice?.dc) assert.equal(prep.draft.check?.dc, choice.dc);
  const rawReply = resolveDockClerkGuidedTurn(prep.draft);
  const result = commitTurnDraft({ draft: prep.draft, rawReply });
  assert.equal(result.committedState.actionChoices.length, 3);
  return result.committedState;
}

test('Guided choices require proof, preserve alternate routes and never turn clues into items', () => {
  const start = startGuided();
  const early = guidedMove(guidedMove(start, 'spare Rusk'), 'bounty');
  assert.equal(early.resources.gold, start.resources.gold);
  assert.ok(!early.flags.rusk_spared && !early.claimedRewards[DOCK_CLERK_BOUNTY_ID]);
  const partial = guidedMove(early, 0, 1);
  assert.equal(partial.flags.cylinder_clue_found, 'berth_stamp');
  assert.equal(partial.inventory.length, start.inventory.length);
  const locked = guidedMove(partial, 'ask Guard Halden');
  assert.ok(!locked.flags.manifest_access_granted);
  const yard = guidedMove(locked, 1);
  assert.ok(yard.flags.met_rusk && !yard.flags.manifest_access_granted);
  const spared = guidedMove(yard, 1);
  assert.ok(spared.flags.rusk_spared);
  const paid = guidedMove(spared, 0);
  assert.equal(paid.resources.gold, start.resources.gold + 35);
  assert.equal(guidedMove(paid, 'bounty').resources.gold, paid.resources.gold);
  const port = guidedMove(paid, 0);
  assert.equal(port.currentLocation, 'Vespera Port');
  assert.ok(guidedMove(port, 0).flags.maren_safe);
});

test('Rift uses displayed DCs, restores mid-run, pays only once at floors 2, 4 and 6', () => {
  const crypt = guidedMove(startGuided(), 'travel to Hollowbone Crypts');
  assert.equal(crypt.currentLocation, 'Hollowbone Crypts');
  const first = guidedMove(crypt, 0);
  assert.equal(first.flags.rift_step, 1);
  assert.equal(first.actionChoices[0].dc, 10);
  assert.equal(first.actionChoices[1].dc, 14);
  const noExit = guidedMove(first, 'extract');
  assert.equal(noExit.flags.rift_step, 1);
  let current = guidedMove(first, 1, 20);
  assert.equal(current.flags.rift_shards, 5);
  const failed = guidedMove(current, 0, 1);
  assert.equal(failed.flags.rift_rope, 2);
  const slip = guidedMove(guidedMove(failed, 1), 0, 1);
  const rescued = guidedMove(slip, 0, 1);
  assert.ok(rescued.flags.rift_closed);
  assert.equal(rescued.resources.gold, first.resources.gold + 6);
  assert.deepEqual(rescued.equipment, first.equipment);
  for (const floor of [2, 4, 6]) {
    const saved = Store.restore(Store._pack(current), []);
    current = guidedMove(saved, 1, 20);
    assert.equal(current.flags.rift_step, 2 * floor);
    const paid = guidedMove(current, 0);
    assert.ok(paid.flags.rift_closed);
    assert.equal(paid.resources.gold, first.resources.gold + 15 * floor);
    assert.equal(guidedMove(paid, 'extract').resources.gold, paid.resources.gold);
    if (floor < 6) current = guidedMove(guidedMove(current, 1), 1, 20);
  }
});

test('Structured choices preserve checks, difficulty and stakes through execution', () => {
  const state = base();
  state.actionChoices = buildActionChoices([
    { command: 'Cross the talus', check: 'athletics', dc: 19, effect: 'limited', position: 'desperate', advantage: 'advantage' },
    { command: 'Investigate the wheel ruts', check: 'investigation', dc: 10 },
    { command: 'Ask the wheelwright', check: 'persuasion' },
  ], state);
  const spec = state.actionChoices[0];
  assert.equal(spec.dc, 19);
  assert.equal(spec.position, 'desperate');
  assert.equal(spec.effect, 'limited');
  assert.equal(spec.advantage, 'advantage');
  const { draft } = prepareTurnDraft({ committedState: state, command: spec.command, options: { actionId: spec.id } });
  assert.equal(draft.check.dc, 19);
});

test('theplan §4: Missing Dock Clerk proof adventure (class clues, Halden refusal, hex resist/accept, spare Rusk, single bounty, reload)', () => {
  assert.equal(getClassCylinderClue('Mage').choice.check, 'arcana');
  assert.equal(getClassCylinderClue('Rogue').choice.check, 'sleight_of_hand');
  assert.equal(getClassCylinderClue('Ranger').choice.check, 'survival');
  assert.equal(getClassCylinderClue('Warrior').choice.check, 'investigation');

  // Guided opening as Mage
  let s = {
    ...base(),
    guidedMode: true,
    proficiencyBonus: 2,
    skillProficiencies: ['arcana', 'persuasion'],
    character: { ...base().character, name: 'Mira', class: 'Mage', race: 'Human', stats: { str: 8, dex: 14, con: 12, int: 18, wis: 12, cha: 14 } },
    resources: { gold: 20, rations: 4, torches: 2 },
  };
  const openDraft = { committedState: s, draftState: s, command: '', preEvents: [], check: null, skipStateUpdates: false };
  s = commitTurnDraft({ draft: openDraft, rawReply: buildDockClerkOpeningReply(s.character), options: { isOpening: true } }).committedState;
  assert.equal(s.actionChoices[0].skill, 'arcana');

  const runGuided = (stateIn, command, fixedNatural = 16) => {
    const prep = prepareTurnDraft({ committedState: stateIn, command, options: { fixedNatural, skipDirector: true } });
    assert.equal(prep.ok, true);
    const reply = resolveDockClerkGuidedTurn(prep.draft);
    return commitTurnDraft({ draft: prep.draft, rawReply: reply }).committedState;
  };

  // Pressing Guard Halden twice without leverage stays refused!
  s = runGuided(s, 'ask Guard Halden for the manifest', 18);
  assert.equal(s.npcRefusals['guard halden::manifest']?.count, 1);
  s = runGuided(s, 'press Guard Halden for the manifest again', 19);
  assert.equal(s.npcRefusals['guard halden::manifest']?.count, 2);
  assert.ok(!s.flags.manifest_access_granted);

  // Question Vix -> gains lead -> Halden grants access & clears refusal
  s = runGuided(s, 'question Vix the Courier about Maren Voss', 16);
  assert.ok(s.flags.cylinder_clue_found);
  s = runGuided(s, 'present the courier lead to Guard Halden for the manifest', 16);
  assert.equal(s.flags.manifest_access_granted, true);
  assert.equal(s.npcRefusals['guard halden::manifest'], undefined);

  // Open cylinder -> exposes hex; test Branch A (resist -> human portrait signature unchanged) vs Branch B (embrace -> anatomy & portrait update)
  const exposed = runGuided(s, 'open the sealed brass cylinder carefully', 16);
  assert.equal(exposed.flags.cylinder_hex_exposed, true);
  const sigBefore = characterPortraitSignature(exposed.character, exposed.bodyAnatomy);

  const resisted = runGuided(exposed, 'resist and disrupt the amber fox-fire rune', 18);
  assert.equal(resisted.character.form, '');
  assert.equal(characterPortraitSignature(resisted.character, resisted.bodyAnatomy), sigBefore);

  let embraced = runGuided(exposed, 'embrace the warm amber hex and let your senses sharpen', 16);
  assert.equal(embraced.character.form, 'fox-eared adventurer');
  assert.notEqual(characterPortraitSignature(embraced.character, embraced.bodyAnatomy), sigBefore);
  assert.ok(embraced.corruption.level >= 1);

  // Spare Rusk -> reveals Vespera Port & logs NPC memory
  embraced = runGuided(embraced, 'disarm and spare Rusk at Berth 4', 17);
  assert.equal(embraced.flags.rusk_spared, true);
  assert.ok(embraced.npcMemory?.Rusk);

  // Claim Vanguard bounty ONCE -> +35 gp; claiming again pays 0 gp
  const goldBeforeBounty = embraced.resources.gold;
  embraced = runGuided(embraced, 'turn in the Berth 4 ledger at the Vanguard Guild Board for the bounty', 16);
  assert.equal(embraced.resources.gold, goldBeforeBounty + 35);
  assert.ok(embraced.claimedRewards[DOCK_CLERK_BOUNTY_ID]);
  embraced = runGuided(embraced, 'turn in the Berth 4 ledger at the Vanguard Guild Board for the bounty', 16);
  assert.equal(embraced.resources.gold, goldBeforeBounty + 35, 'bounty must pay exactly once');

  // Save/reload round-trip + recap consistency
  const reloaded = Store.restore(Store.migrate(Store._pack(embraced)), []);
  assert.equal(reloaded.claimedRewards[DOCK_CLERK_BOUNTY_ID]?.gold, 35);
  assert.equal(reloaded.flags.rusk_spared, true);
  const recap = buildStructuredRecap(reloaded);
  assert.ok(recap.includes('Aurelia Crossing') && recap.includes('Rusk'));
});

test('theplan §5: stable atlas projection, anatomy->portrait bridge, private vs public corruption, and zoneChemistry cleanup', () => {
  // 1. Discovering/revealing new nodes NEVER shifts Aurelia Crossing screen coordinates
  const g1 = clone(buildOpenWorld(555).worldGraph);
  const p1 = projectGraphToViewport(g1, 420, 640, { focusLocation: 'Aurelia Crossing' });
  const hub1 = p1.nodes.find(n => n.name === 'Aurelia Crossing');
  g1.nodes['Far Frontier'] = { name: 'Far Frontier', x: 240, y: -190, status: 'charted', environment: 'world', summary: 'Far away' };
  const p2 = projectGraphToViewport(g1, 420, 640, { focusLocation: 'Aurelia Crossing' });
  const hub2 = p2.nodes.find(n => n.name === 'Aurelia Crossing');
  assert.equal(hub1.x, hub2.x, 'Aurelia Crossing X shifted after discovering distant node');
  assert.equal(hub1.y, hub2.y, 'Aurelia Crossing Y shifted after discovering distant node');

  // 2. bodyAnatomy drives characterPortraitSignature and generateCharacterPortraitPrompt
  const hero = { name: 'Kael', race: 'Human', class: 'Ranger', form: '', formTags: [] };
  const anat0 = createAnatomyGraph(hero);
  const anat1 = applyAnatomyMutation(anat0, { id: 'fox_ears', label: 'russet fox ears', tags: ['fox ears', 'fluffy fox tail'] });
  assert.notEqual(characterPortraitSignature(hero, anat0), characterPortraitSignature(hero, anat1));
  const prompt1 = generateCharacterPortraitPrompt(hero, 'anime', anat1);
  assert.ok(prompt1.toLowerCase().includes('fox ears'));

  // 3. SET_LOCATION clears zoneChemistry
  let s = { ...base(), zoneChemistry: applyZoneChemistry(createZoneChemistryState(), 'near', 'oil').state };
  assert.ok(s.zoneChemistry);
  s = reducer(s, { type: 'SET_LOCATION', payload: { name: 'Whispering Timberline', environment: 'world' } });
  assert.equal(s.zoneChemistry, null, 'leaving location must clear stale zoneChemistry');

  // 4. Private wilderness shift raises corruption.level ONLY (churchNotoriety stays 0); populated town raises BOTH
  const wildShiftPrep = prepareTurnDraft({ committedState: s, command: 'embrace the forest hex', options: { skipDirector: true, skipChecks: true } });
  const wildRes = commitTurnDraft({
    draft: wildShiftPrep.draft,
    rawReply: 'Fox ears bloom in the empty forest.\n```json\n{"characterForm":"fox-eared adventurer"}\n```',
  });
  assert.equal(wildRes.committedState.corruption.level, 1);
  assert.equal(wildRes.committedState.corruption.churchNotoriety, 0, 'unwitnessed wilderness shift must NOT raise Church Watch');

  const townState = { ...base(), currentLocation: 'Aurelia Crossing', locationEnvironment: 'town' };
  const townShiftPrep = prepareTurnDraft({ committedState: townState, command: 'embrace the plaza hex', options: { skipDirector: true, skipChecks: true } });
  const townRes = commitTurnDraft({
    draft: townShiftPrep.draft,
    rawReply: 'Fox ears bloom in full view of Aurelia plaza.\n```json\n{"characterForm":"fox-eared adventurer"}\n```',
  });
  assert.equal(townRes.committedState.level >= 0, true);
  assert.equal(townRes.committedState.corruption.level, 1);
  assert.equal(townRes.committedState.corruption.churchNotoriety, 1, 'witnessed town shift must raise Church Watch');
});

test('Wave 2.5 audit fixes: prompt tail budget <1050 tok, transactional contract preEvents, real companion gambits, vows, and choice DC preservation', () => {
  // 1. Prompt tail stays <= 1050 tokens even at Turn 40 with active combat & quests, and never duplicates World Clocks
  const busy = {
    ...base(),
    turn: 40,
    quests: { active: [{ title: 'The Missing Dock Clerk', objectives: [{ text: 'Check Berth 4', done: false }] }], completed: [], failed: [] },
    inventory: [{ id: 'sw1', name: 'Apprentice Staff', identified: true }, { id: 'p1', name: 'Healing Potion', identified: true }],
    equipment: { mainhand: { id: 'sw1', name: 'Apprentice Staff', identified: true } },
    combat: { active: true, round: 2, escalation: 1, enemies: [{ id: 'e1', name: 'Smuggler Rusk', hp: 12, maxHp: 20, ac: 12, cr: 1 }] },
    sessionRecap: 'Day 2 at Aurelia Crossing.',
  };
  const prompt = buildTurnPrompt(busy, 'check the Berth 4 manifest');
  const tail = prompt.messages[prompt.messages.length - 1].content;
  assert.ok(estimateTokenCount(tail) <= 1050, `Volatile tail bloated to ${estimateTokenCount(tail)} tokens`);
  assert.equal((tail.match(/The Wild Hex Spreads/g) || []).length, 1, 'World clock duplicated inside volatile tail');

  // 2. Transactional contract preEvents hold quest & Guild Points inside draft until committed
  const contractStart = { ...base(), guildPoints: 0, quests: { active: [], completed: [], failed: [] } };
  const contractPrep = prepareTurnDraft({
    committedState: contractStart,
    command: 'accept guild contract',
    options: {
      skipDirector: true,
      preEvents: [
        { type: 'ADD_QUEST', payload: { title: 'Track Fox-Hex Outbreak', status: 'active', objectives: [] } },
        { type: 'ADD_GUILD_POINTS', payload: 5 },
      ],
    },
  });
  assert.equal(contractStart.guildPoints, 0, 'cancelled contract draft must not commit guildPoints');
  assert.equal(contractStart.quests.active.length, 0, 'cancelled contract draft must not commit quest');
  assert.equal(contractPrep.draft.draftState.guildPoints, 5);
  assert.equal(contractPrep.draft.draftState.quests.active.length, 1);

  // 3. Real mechanical Companion Gambits heal injured hero and damage enemies
  const injured = {
    ...base(),
    character: { ...base().character, hp: 8, maxHp: 30 },
    companions: [{ name: 'Lyra', preset: 'healer' }],
    combat: { active: true, round: 1, enemies: [{ id: 'e1', name: 'Raider', hp: 14, maxHp: 14, ac: 12, cr: 1 }] },
  };
  const healAct = executeCompanionGambit(injured.companions[0], injured, () => 0.5);
  assert.equal(healAct.kind, 'heal');
  assert.ok(healAct.heal >= 3 && healAct.heal <= 8);

  const striker = {
    ...injured,
    character: { ...base().character, hp: 28, maxHp: 30 },
    companions: [{ name: 'Bram', preset: 'vanguard' }],
  };
  const guardAct = executeCompanionGambit(striker.companions[0], striker, () => 0.5);
  assert.equal(guardAct.kind, 'guard_strike');
  assert.equal(guardAct.acBonus, 2);
  assert.ok(guardAct.damage >= 1);

  // 4. sanitizeChoice preserves explicit DC/position/effect & VOW/NPC_REFUSAL parse and commit cleanly
  const delta = sanitizeStateDelta({
    choices: [{ label: 'Study ward', command: 'study ward', check: 'arcana', dc: 19, position: 'desperate', effect: 'great' }],
    vow: { id: 'vow_maren', title: 'Find Maren Voss', boxes: 2 },
    npcRefusal: { npc: 'Guard Halden', topic: 'manifest', reason: 'No warrant', requiredLeverage: 'ledger proof' },
  });
  assert.equal(delta.choices[0].dc, 19);
  assert.equal(delta.choices[0].position, 'desperate');
  const vowPrep = prepareTurnDraft({ committedState: base(), command: 'swear to find Maren', options: { skipDirector: true, skipChecks: true } });
  const vowCommitted = commitTurnDraft({
    draft: vowPrep.draft,
    rawReply: 'You swear a solemn vow.\n```json\n' + JSON.stringify(delta) + '\n```',
  }).committedState;
  assert.equal(vowCommitted.vows.length, 1);
  assert.equal(vowCommitted.vows[0].progress, 2);
  assert.ok(vowCommitted.npcRefusals['guard halden::manifest']);
});

}
