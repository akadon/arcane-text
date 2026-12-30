export async function runTurns({
  test, assert, detectAcquiredGold, detectCharacterForm, createSeededRng,
  generateShopMagic, getMonster, base, resolveEnemyTurn, evaluateEnemyMorale,
  resolveNonLethalDefeat, reducer, getActiveTransformationBuild, buildOpenWorld, getSpeciesAttitudeMarketMultiplier,
  fallbackActionChoices, createZoneChemistryState, applyZoneChemistry, summarizeZoneChemistry, tickZoneChemistry,
  createAnatomyGraph, applyAnatomyMutation, computeAveragedLimbAc, compileAnatomyBooruTags, createSocialDuel,
  resolveSocialExchange, getSignatureTraits, getPracticeAffordances, requestStory, commitTurnDraft,
  prepareTurnDraft, buildSpellPreEvents, castSpell, canCastSpell, buildLocalFallbackReply,
  STATE_DELIMITER, buildActionChoices, interpretFreeTextIntent, claimEligibleReward, buildDawnEvents,
  Store, stableStateHash,
}) {
test('gameplay truth: gold fallback, enemy intercept & morale cascades, safe shops, SRD aliases, and reducer sync', () => {
  assert.equal(detectAcquiredGold('The captain hands you 25 gold pieces for the scout report.'), 25);
  assert.equal(detectAcquiredGold('The blade costs 50 gold and the toll is 10 gp.'), 0);
  assert.equal(detectCharacterForm('A wild red fox darts across the mossy lane, tail flashing.', ''), null);

  // Safe city shop magic items never carry hidden curses
  const shopRng = createSeededRng(777);
  const stock = generateShopMagic(5, 12, shopRng);
  assert.equal(stock.every(it => it.identified === true && !it.curse), true);

  // Backwards-compatible SRD monster aliases
  assert.equal(getMonster('displacer_beast')?.name, 'Mirage Panther');
  assert.equal(getMonster('mind_flayer')?.name, 'Mind Leech');
  assert.equal(getMonster('beholder')?.name, 'Gaze Tyrant');

  // Vanguard Intercept Strike mitigation + combat.playerHp sync + day marker stamping
  const combatState = {
    ...base(),
    armorClass: 10,
    companions: [{ name: 'Bram', role: 'vanguard', gambits: [{ action: 'Intercept Strike' }] }],
    combat: { active: true, playerHp: 30, enemies: [{ id: 'e1', name: 'Goblin', cr: 1, hp: 10, maxHp: 10, ac: 12 }] },
  };
  const enemyTurn = resolveEnemyTurn(combatState, { label: 'Strike 7 dmg' }, () => 0.9);
  assert.ok(enemyTurn && enemyTurn.totalDamage >= 1);
  assert.ok(enemyTurn.summary.includes('Bram'));

  const morale = evaluateEnemyMorale([{ id: 'e2', name: 'Bandit', cr: 1, hp: 3, maxHp: 12, morale: 'steady' }], 1, () => 0.05);
  assert.equal(morale.enemies[0].morale, 'wavering');

  const defeat = resolveNonLethalDefeat(combatState.combat, combatState);
  assert.equal(defeat.hp, 1);
  assert.ok(defeat.narrativeHook.length > 10);

  let s = reducer(combatState, { type: 'DAMAGE_CHARACTER', payload: { amount: 6 } });
  assert.equal(s.character.hp, 24);
  assert.equal(s.combat.playerHp, 24);
  s = reducer(s, { type: 'ADJUST_CORRUPTION', payload: { delta: 4, churchNotorietyDelta: 2 } });
  assert.equal(s.corruption.level, 4);
  assert.equal(s.corruption.churchNotoriety, 2);
  s = reducer(s, { type: 'INCREMENT_DAY' });
  s = reducer(s, { type: 'ADD_DAY_BREAK_MARKER' });
  assert.equal(s.history[s.history.length - 1].day, 2);

  const morphBuild = getActiveTransformationBuild({ form: 'fox-eared adventurer' });
  assert.ok(morphBuild && morphBuild.lineName && morphBuild.boon && morphBuild.flaw);
});

test('furry world depth & Pass-4 engines: Church/enclaves, Zone Chemistry, Anatomy Graph, and Social Duel', () => {
  const world = buildOpenWorld(2026);
  assert.ok(world.factions.some(f => f.name === 'Order of the Unblemished Sun'));
  assert.ok(world.worldGraph.nodes['Highcrown Bastion']);
  assert.ok(world.worldGraph.nodes['Fanghearth Warren']);

  const kitsune = { race: 'Kitsune', form: '' };
  assert.ok(getSpeciesAttitudeMarketMultiplier('purist_human', kitsune) > 1.0);
  assert.ok(getSpeciesAttitudeMarketMultiplier('beastfolk_welcoming', kitsune) < 1.0);

  // Corruption choices appear when corruption >= 3
  const corruptState = { ...base(), corruption: { level: 4, churchNotoriety: 1, scars: [] } };
  const corruptChoices = fallbackActionChoices(corruptState, 'A sealed corridor hums ahead.');
  assert.equal(corruptChoices.length, 3);

  // Zone Chemistry: oil + fire -> explosion + fire surface + smoke cloud, decays over turns
  let chem = createZoneChemistryState();
  chem = applyZoneChemistry(chem, 'near', 'oil').state;
  const react = applyZoneChemistry(chem, 'near', 'fire');
  assert.equal(react.reaction?.id, 'ignite_volatile');
  assert.equal(react.state.near.surface, 'fire');
  assert.equal(react.state.near.cloud, 'smoke');
  assert.ok(summarizeZoneChemistry(react.state).includes('NEAR:'));
  const decayed = tickZoneChemistry(tickZoneChemistry(tickZoneChemistry(react.state)));
  assert.equal(decayed.near.surface, null);

  // Anatomy Graph: averaged multi-limb AC & deterministic booru tag compilation
  let graph = createAnatomyGraph({ race: 'Kitsune', coatDescription: 'russet fur' });
  graph = applyAnatomyMutation(graph, { id: 'ember_wings', addPart: { id: 'wings', slot: 'back', label: 'ember wings' }, tags: ['fiery wings'], acBonus: 1, scar: 'silver cheek scar' });
  const limbAc = computeAveragedLimbAc(graph, { chest: { armorBase: 14, identified: true } }, 2);
  assert.ok(limbAc >= 14 && limbAc <= 19, `unexpected averaged limb AC: ${limbAc}`);
  const booru = compileAnatomyBooruTags(graph, { formTags: ['fox ears'] });
  assert.ok(booru.includes('fox') && booru.includes('fiery wings') && booru.includes('silver cheek scar'));

  // Formal Social Duel: Resolve wall + 3-exchange resolution + signature traits + Versu affordances
  let duel = createSocialDuel({
    opponent: 'Inquisitor Vance',
    practice: 'GuildHearing',
    highStakesDemand: true,
    activeForm: 'fox-eared adventurer',
  });
  assert.equal(duel.resolveWall, 8, 'high-stakes demand without revealed major intimacy must raise +8 Resolve wall');
  assert.ok(duel.parasites.some(p => p.id === 'playful_mischief'));
  duel = resolveSocialExchange(duel, 'instill', { playerBonus: 5, random: () => 0.7 });
  assert.equal(duel.resolveWall, 0, 'instilling an intimacy should crack the Resolve wall');
  duel = resolveSocialExchange(duel, 'feint', { playerBonus: 6, random: () => 0.8 });
  if (duel.active) duel = resolveSocialExchange(duel, 'press_point', { playerBonus: 6, random: () => 0.8 });
  assert.equal(duel.active, false);
  assert.ok(duel.outcome?.winner && duel.outcome?.compromise);
  assert.equal(getSignatureTraits({ merciful_ruthless: 17, honest_cunning: 3 }).length, 2);
  assert.ok(getPracticeAffordances('GuildHearing', { has_evidence: true }).length === 3);
});

test('Narration tries cheap first on every message, falls through invalid responses, and stops on success', async () => {
  const saved = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (_, options) => {
    calls.push(JSON.parse(options.body).model);
    if (calls.length === 1) return new Response('', { status: 429 });
    if (calls.length === 2) return Response.json({ choices: [{ message: { content: '' } }] });
    if (calls.length === 3) return Response.json({ choices: [{ message: { refusal: 'no' } }] });
    if (calls.length === 4) return new Response('data: {"choices":[{"delta":{"content":"Incomplete"}}]}', { headers: { 'Content-Type': 'text/event-stream' } });
    return Response.json({ choices: [{ message: { content: 'The oars knock gently against the dock.' } }] });
  };
  try {
    const body = { messages: [{ role: 'user', content: 'listen' }], stream: true };
    const screen = [];
    assert.match(await requestStory(body, undefined, (_, full) => screen.push(full)), /^The oars/);
    assert.equal(screen.at(-2), '');
    assert.match(await requestStory(body), /^The oars/);
    assert.deepEqual(calls, ['deepseek/deepseek-v4-flash', 'glm-5.3-flash-uncensored',
      'deepseek-v4.1-flash-1214-uncensored', 'deepseek-v4.1-flash-1017-uncensored', 'deepseek-v4.1-flash-0910-uncensored',
      'deepseek/deepseek-v4-flash']);
  } finally { globalThis.fetch = saved; }
});

test('A greeting does not accept a job, take a gift or start a transformation', () => {
  const state = base();
  const draft = { committedState: state, draftState: state, command: 'greet the boatman', preEvents: [], check: null };
  const rawReply = 'He waves. You receive a silver flute.\n```json\n' + JSON.stringify({
    gold: 70, characterForm: 'fox-eared adventurer', quests: [{ title: 'The Anchor', status: 'active' }],
    items: ['silver flute'],
  }) + '\n```';
  const after = commitTurnDraft({ draft, rawReply }).committedState;
  assert.equal(after.character.form, state.character.form);
  assert.deepEqual(after.inventory, state.inventory);
  assert.equal(after.resources.gold, state.resources.gold);
  assert.deepEqual(after.quests, state.quests);
});

test('theplan §2A: transactional turn drafts discard cleanly on cancel and commit atomically once', () => {
  const start = {
    ...base(),
    character: { ...base().character, class: 'Mage', stats: { str: 8, dex: 14, con: 12, int: 18, wis: 12, cha: 10 } },
    resources: { gold: 80, rations: 4, torches: 2 },
    spellSlots: { level1: { used: 0, max: 2 } },
    knownSpells: [{ name: 'Magic Missile', level: 1, prepared: true }],
    inventory: [{ id: 'pot_1', name: 'Healing Potion', type: 'consumable', stats: { healing: 8 }, identified: true }],
  };
  const snapshotBefore = JSON.stringify(start);

  // 1. Travel to Helios-9 held strictly in draft -> discarding leaves committedState untouched
  const travelPrep = prepareTurnDraft({ committedState: start, command: 'travel to Helios-9 Arcology' });
  assert.equal(travelPrep.ok, true);
  assert.equal(travelPrep.draft.draftState.currentLocation, 'Helios-9 Arcology');
  assert.ok(travelPrep.draft.draftState.resources.gold < 80, 'draft should compute charter toll');
  assert.equal(JSON.stringify(start), snapshotBefore, 'cancelled travel draft must NOT mutate committedState');

  // 2. Spell cast held strictly in draft -> discarding preserves spell slots
  const spellBuilt = buildSpellPreEvents(start, 'Magic Missile', 1, { castSpell, canCastSpell });
  assert.equal(spellBuilt.ok, true);
  const spellPrep = prepareTurnDraft({ committedState: start, command: 'cast Magic Missile', options: { preEvents: spellBuilt.preEvents, skipChecks: true, skipTravel: true } });
  assert.equal(spellPrep.draft.draftState.spellSlots.level1.used, 1);
  assert.equal(start.spellSlots.level1.used, 0, 'cancelled spell draft must NOT spend slots');

  // 3. Retry with same draft preserves exact dice roll & commits ONCE
  const checkPrep = prepareTurnDraft({ committedState: start, command: 'inspect the runes', options: { fixedNatural: 14 } });
  assert.equal(checkPrep.draft.check.natural, 14);
  const localReply = buildLocalFallbackReply(checkPrep.draft);
  const committed = commitTurnDraft({ draft: checkPrep.draft, rawReply: localReply });
  assert.equal(committed.committedState.turn, 1);
  assert.equal(committed.committedState.undoStack.length, 1);
  assert.equal(committed.committedState.patchTimeline.length, 1);
  assert.ok(committed.committedState.sessionRecap.includes('Aurelia Crossing'));
});

test('A turn preserves art that arrived mid-stream and handles declared finds once locally', () => {
  const start = { ...base(), inventory: [], guidedMode: false };
  const prep = prepareTurnDraft({ committedState: start, command: 'inspect the table', options: { skipDirector: true } });
  const reply = 'You find a brass key.\n' + STATE_DELIMITER + '\n{"items":["brass key","a brass key"]}';
  const turn = commitTurnDraft({ draft: prep.draft, rawReply: reply });
  const painted = reducer(start, { type: 'ADD_SCENE_ILLUSTRATION', payload: { id: 'one', url: '/comfy/view', turn: 0 } });
  const next = reducer(painted, { type: 'COMMIT_TURN_STATE', payload: { state: turn.committedState } });
  assert.equal(next.sceneIllustrations.at(-1).id, 'one');
  assert.equal(next.inventory.filter(i => i.name.toLowerCase() === 'brass key').length, 1);
  assert.equal(next.turn, start.turn + 1);
});

test('theplan §2B: unified ActionSpecs preserve exact skill/modifier/DC and intent parser handles multi-step, free, and stale actions', () => {
  const mage = {
    ...base(),
    turn: 0,
    proficiencyBonus: 2,
    skillProficiencies: ['arcana', 'investigation'],
    character: { ...base().character, class: 'Mage', stats: { str: 8, dex: 12, con: 12, int: 18, wis: 12, cha: 14 } },
  };
  const choices = buildActionChoices([
    { label: 'Inspect the warded cylinder', command: 'examine the humming chrome cylinder for rift energy', check: 'arcana', dc: 20 },
    { label: 'Question the courier', command: 'question the fox-eared courier about the cylinder', check: 'persuasion', dc: 14 },
    { label: 'Slip past the watch', command: 'slip down the alley behind the wharf', check: 'stealth', dc: 13 },
  ], mage, 'A courier drops a humming cylinder.');
  mage.actionChoices = choices;

  const cylSpec = choices[0];
  assert.equal(cylSpec.skill, 'arcana');
  assert.equal(cylSpec.modifier, 6);
  assert.ok(cylSpec.oddsLabel.includes('Arcana +6'));

  // Clicking cylinder choice by actionId with fixed d20=15 vs DC 20 MUST roll Arcana +6 = 21 (Success), NEVER Investigation +4
  const prepCyl = prepareTurnDraft({
    committedState: mage,
    command: cylSpec.command,
    options: { actionId: cylSpec.id, fixedNatural: 15 },
  });
  assert.equal(prepCyl.ok, true);
  assert.equal(prepCyl.draft.check.skill, 'arcana');
  assert.equal(prepCyl.draft.check.modifier, 6);
  assert.equal(prepCyl.draft.check.total, 21);
  assert.equal(prepCyl.draft.check.success, true);

  // Stale actionId rejected after turn advances
  const stale = prepareTurnDraft({
    committedState: { ...mage, turn: 1 },
    command: cylSpec.command,
    options: { actionId: cylSpec.id, actionSpec: cylSpec },
  });
  assert.equal(stale.ok, false);
  assert.equal(stale.stale, true);

  // Free-text intent accuracy
  const contact = interpretFreeTextIntent('track down a contact from the Silver Concord', mage);
  assert.equal(contact.skill, 'persuasion', `expected persuasion for contact, got ${contact.skill}`);

  const drawStrike = interpretFreeTextIntent('Draw my sword and attack', mage);
  assert.equal(drawStrike.checkKind, 'attack');
  assert.equal(drawStrike.followUpIntents.length, 0);

  const chain = interpretFreeTextIntent('Pick the lock, empty the chest and flee', mage);
  assert.equal(chain.skill, 'sleight_of_hand');
  assert.equal(chain.followUpIntents.length, 2);

  const gesture = interpretFreeTextIntent('smile and nod', mage);
  assert.equal(gesture.checkKind, 'free');
  assert.equal(gesture.modifier, null);
});

test('theplan §2C: closed reward, combat XP, defeated-foe, peaceful damage, and quoted-gold loopholes', () => {
  const s0 = { ...base(), resources: { gold: 10, rations: 3, torches: 2 } };

  // Empty scene refuses unrestricted loot minting
  const emptyClaim = claimEligibleReward(s0);
  assert.equal(emptyClaim.ok, false);
  assert.equal(s0.resources.gold, 10);

  // Eligible reward claims ONCE and refuses second claim
  const withCache = reducer(s0, {
    type: 'REGISTER_REWARD',
    payload: { id: 'dock_crate_1', label: 'Berth 4 Lockbox', location: 'Aurelia Crossing', gold: 25, items: [] },
  });
  const firstClaim = claimEligibleReward(withCache);
  assert.equal(firstClaim.ok, true);
  assert.equal(firstClaim.state.resources.gold, 35);
  const secondClaim = claimEligibleReward(firstClaim.state);
  assert.equal(secondClaim.ok, false);

  // Combat victory pays XP ONCE even if model emits xp: 500, and slain foe cannot strike back
  const combatState = {
    ...s0,
    xp: 0,
    character: { ...s0.character, hp: 30, maxHp: 30, stats: { str: 18, dex: 14, con: 14, int: 10, wis: 12, cha: 10 } },
    equipment: { mainhand: { id: 'sw1', name: 'Longsword', damageDie: '1d8', stats: { damage: 4 }, identified: true } },
    combat: {
      id: 'cmb_single_xp',
      active: true,
      round: 1,
      escalation: 0,
      enemies: [{ id: 'e1', name: 'Dock Cutthroat', hp: 4, maxHp: 12, ac: 10, cr: 1, attackBonus: 12, damage: '2d8+4', defeated: false }],
      nextIntent: { icon: '⚔', label: 'Strike 10 dmg' },
    },
  };
  const attackPrep = prepareTurnDraft({
    committedState: combatState,
    command: 'strike the cutthroat with my sword',
    options: { fixedNatural: 18, skipDirector: true },
  });
  assert.equal(attackPrep.draft.preResolvedPlayerHit?.defeated, true, 'player strike should defeat 4 HP foe');
  assert.equal(attackPrep.draft.resolvedEnemyTurn, null, 'defeated foe must NOT strike back');
  const victoryRes = commitTurnDraft({
    draft: attackPrep.draft,
    rawReply: 'The cutthroat drops at your feet.\n```json\n{"xp":500,"combatEnd":true}\n```',
  });
  assert.equal(victoryRes.committedState.xp, 35, 'combat victory must pay 35 XP once, ignoring model xp:500');
  assert.equal(victoryRes.committedState.character.hp, 30, 'slain foe must deal 0 damage');

  // Peaceful scene blocks unverified playerDamage and nearDeath HP slashes
  const peacePrep = prepareTurnDraft({ committedState: s0, command: 'smile and nod', options: { skipDirector: true } });
  const peaceRes = commitTurnDraft({
    draft: peacePrep.draft,
    rawReply: 'The merchant chuckles.\n```json\n{"playerDamage":12,"nearDeath":"a sudden sneeze"}\n```',
  });
  assert.equal(peaceRes.committedState.character.hp, 30, 'peaceful scene must reject unverified playerDamage and nearDeath damage');

  // Quoted, hypothetical, and NPC-to-NPC gold mentions never mint gold
  assert.equal(detectAcquiredGold('"I will pay you 20 gold if you bring the box," Halden says.'), 0);
  assert.equal(detectAcquiredGold('The clerk promised 50 gold pieces once the ship arrives.'), 0);
  assert.equal(detectAcquiredGold('The merchant paid the guard 15 gold for a pass.'), 0);
  assert.equal(detectAcquiredGold('The steel dagger costs 40 gp on the counter.'), 0);
  assert.equal(detectAcquiredGold('You pocket 18 gold coins from the pouch.'), 18);
});

test('theplan §2D: unified dawn event (DAY_BREAK, night->morning, buildDawnEvents) & v8 save migration', () => {
  const duskState = {
    ...base(),
    day: 1,
    timeOfDay: 'night',
    character: { ...base().character, hp: 14, maxHp: 30 },
    resources: { gold: 50, rations: 3, torches: 2 },
  };
  const dawnPrep = prepareTurnDraft({ committedState: duskState, command: 'watch the eastern sky brighten', options: { skipDirector: true, skipChecks: true } });
  const implicitDawn = commitTurnDraft({
    draft: dawnPrep.draft,
    rawReply: 'Dawn breaks over Aurelia Crossing.\n```json\n{"timeOfDay":"morning"}\n```',
  });
  assert.equal(implicitDawn.committedState.day, 2);
  assert.equal(implicitDawn.committedState.resources.rations, 2, 'night->morning dawn must consume daily rations');
  assert.equal(implicitDawn.committedState.character.hp, 14, 'dawn must NOT grant free Long Rest HP');
  assert.equal(implicitDawn.committedState.flags.factions_ticked_day, 2);

  // buildDawnEvents idempotently produces day & world ticks
  const { events: dawnEvs } = buildDawnEvents(duskState, { includeWorldTick: true });
  assert.ok(dawnEvs.some(e => e.type === 'INCREMENT_DAY'));
  assert.ok(dawnEvs.some(e => e.type === 'CONSUME_RESOURCES'));

  // Pre-plan v8 save missing new fields migrates cleanly and idempotently
  const legacyV8 = Store._pack(duskState);
  delete legacyV8.claimedRewards;
  delete legacyV8.availableRewards;
  delete legacyV8.npcRefusals;
  delete legacyV8.bodyAnatomy;
  delete legacyV8.campaignId;
  delete legacyV8.guidedMode;
  const restoredA = Store.restore(Store.migrate(legacyV8), []);
  const restoredB = Store.restore(Store.migrate(Store._pack(restoredA)), []);
  assert.deepEqual(restoredA.claimedRewards, {});
  assert.deepEqual(restoredA.npcRefusals, {});
  assert.equal(stableStateHash({ ...restoredA, undoStack: [], patchTimeline: [] }), stableStateHash({ ...restoredB, undoStack: [], patchTimeline: [] }));
});

}
