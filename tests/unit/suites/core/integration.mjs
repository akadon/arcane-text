export async function runIntegration({
  test, base, writeCharacterCardPng, buildMinimalPngBytes, buildCharacterCardV3Payload,
  readCharacterCardPng, assert, cardToSimAdventurer, validateModPack, applyJsonPatchPack,
  buildPrintableChronicleHtml, resolveAutoAmbient, generateCharacterPortraitPrompt, buildNovaFurryNegativePrompt, generateSceneImagePrompt,
  buildNovaFurryWorkflow, setComfySettings, proseToBooruTags, randomSpeciesCoat, fallbackActionChoices,
  buildOpenWorld, buildSystemPrompt, detectCharacterForm, getConfig, buildChatBody,
  stripNarrativeArtifacts, parseStateBlock, getRaces, findTransformationStage, restoreIdentity,
  heroIsFeral, followIdentity, namePatch, characterPortraitSignature, currentScenePrompt,
  reducer, prepareTurnDraft, commitTurnDraft, initialState, Store,
  parseAiPlayerReply, PLAYER_META_DELIMITER, buildAiPlayerPrompt, STORY_WRITER_MODES, buildStoryWriterPrompt,
  buildOfflineAiPlayerReply, buildOfflineStoryWriterDraft, isCalmAction, rollDirectorEvent, buildTurnPrompt,
}) {
test('SillyTavern CCv3/CCv2 PNG card interop round-trips character metadata cleanly', () => {
  const s = { ...base(), level: 4, currentLocation: 'Vespera Port', character: { ...base().character, name: 'Vexia', form: 'half-fox beastfolk' } };
  const pngBytes = writeCharacterCardPng(buildMinimalPngBytes(), buildCharacterCardV3Payload(s));
  const parsed = readCharacterCardPng(pngBytes);
  assert.equal(parsed.data.name, 'Vexia');
  assert.equal(parsed.data.extensions.arcaneText.form, 'half-fox beastfolk');
  const sim = cardToSimAdventurer(parsed);
  assert.equal(sim.name, 'Vexia');
  assert.equal(sim.fromCard, true);
});

test('declarative JSON Def Patch Packs validate cleanly and mutate world defs safely', () => {
  const rawPack = {
    id: 'skyline_mod',
    name: 'Skyline Expansion',
    version: '1.1',
    patches: [
      { op: 'add', target: 'places', patch: { id: 'cloud_pier', name: 'Cloud Pier', environment: 'scifi' } },
      { op: 'replace', target: 'races', id: 'human', patch: { bonus: '+1 Guild Rep' } },
    ],
  };
  const check = validateModPack(rawPack);
  assert.equal(check.ok, true);
  const patched = applyJsonPatchPack({ places: [], races: [{ id: 'human', name: 'Human', bonus: '' }] }, check.pack);
  assert.equal(patched.places.length, 1);
  assert.equal(patched.races[0].bonus, '+1 Guild Rep');
});

test('printable HTML chronicle export & biome-adaptive ambient soundscape resolve cleanly', () => {
  const html = buildPrintableChronicleHtml({
    character: { name: 'Aurelius', race: 'Elf', class: 'Mage', form: 'Human' },
    history: [{ type: 'action', text: 'Enter plaza' }, { type: 'narration', text: 'Lanterns glow.' }],
    vows: [{ title: 'Protect Aurelia', progress: 4, max: 10 }],
  });
  assert.ok(html.includes('Aurelius'));
  assert.ok(html.includes('Protect Aurelia'));
  assert.ok(html.includes('@media print'));
  assert.equal(resolveAutoAmbient('scifi', 'clear'), 'scifi');
  assert.equal(resolveAutoAmbient('port', 'clear'), 'harbor');
  assert.equal(resolveAutoAmbient('town', 'rainstorm'), 'rain');
});

test('Nova Furry XL Illustrious workflows, dynamic negative prompts, LoRA & img2img wire cleanly', () => {
  const foxPrompt = generateCharacterPortraitPrompt({ name: 'Kael', race: 'Kitsune', class: 'Rogue', sex: 'Male' });
  assert.ok(foxPrompt.includes('furry, anthro, fox'));
  assert.ok(foxPrompt.includes('full body character portrait'));
  const negFox = buildNovaFurryNegativePrompt(foxPrompt);
  assert.ok(negFox.includes('human'));
  assert.ok(!negFox.includes('multiple tails'));

  const scifiScene = generateSceneImagePrompt('Neon alleys shimmer.', 'Kael', 'Helios-9 Arcology', 'rain', undefined, 'horned drakkin');
  const negScifi = buildNovaFurryNegativePrompt(scifiScene);
  assert.ok(!negScifi.includes('modern, futuristic'));

  const wf = buildNovaFurryWorkflow(foxPrompt, {
    width: 832,
    height: 1216,
    steps: 28,
    cfg: 4.5,
    loraName: 'fur_fantasy_il.safetensors',
    loraStrength: 0.8,
    hiresFix: false,
    sourceImageFilename: 'base_kael.webp',
    denoise: 0.55,
  });
  assert.equal(wf[1].class_type, 'CheckpointLoaderSimple');
  assert.equal(wf[1].inputs.ckpt_name, 'novaFurryXL_ilV180A.safetensors');
  assert.equal(wf[3].class_type, 'LoraLoader');
  assert.equal(wf[6].class_type, 'LoadImage');
  assert.equal(wf[8].inputs.denoise, 0.55);
  assert.equal(wf[8].inputs.cfg, 4.5);

  const wfHires = buildNovaFurryWorkflow(foxPrompt, { width: 832, height: 1216, steps: 24, cfg: 4.5, hiresFix: true });
  assert.equal(wfHires[11].class_type, 'LatentUpscaleBy');
  assert.equal(wfHires[11].inputs.scale_by, 1.25);
  assert.equal(wfHires[12].class_type, 'KSampler');
  assert.equal(wfHires[12].inputs.denoise, 0.42);
  setComfySettings({ provider: 'nova_furry_xl' });
});

test('proseToBooruTags, randomSpeciesCoat, and mature/transformation fallback choices work accurately', () => {
  const booru = proseToBooruTags('Steam fills the bathhouse pool as Kael leans in for a kiss.', 'Aurelia Crossing', 'rain', 'kitsune');
  assert.ok(booru.includes('hot springs'));
  assert.ok(booru.includes('intimate pose'));
  assert.ok(booru.includes('rain'));

  const foxCoat = randomSpeciesCoat('Kitsune', () => 0.1);
  const dragonCoat = randomSpeciesCoat('Drakkin', () => 0.1);
  assert.ok(foxCoat.includes('fur'));
  assert.ok(dragonCoat.includes('scales'));

  const bathChoices = fallbackActionChoices(base(), 'Warm steam fills the velvet bathhouse pool as their tail brushes yours.');
  assert.equal(bathChoices.length, 3);
  assert.ok(bathChoices.some(c => c.check === 'persuasion' || c.check === 'performance'));

  const tfChoices = fallbackActionChoices(base(), 'A crimson hex causes sleek fur and claws to spread across your arms.');
  assert.equal(tfChoices.length, 3);
  assert.ok(tfChoices.some(c => c.command.includes('transformation')));
});

test('furry SimAdventurers, duo scene prompts, and prose form detection align seamlessly', () => {
  const world = buildOpenWorld(555);
  assert.ok(world.simAdventurers.every(s => s.species && s.coat));
  const sim = world.simAdventurers[0];
  const duoScene = generateSceneImagePrompt(
    `${sim.name} steps beside you by the tavern hearth.`,
    'Vael',
    'Aurelia Crossing',
    'clear',
    undefined,
    'Kitsune',
    '',
    'russet-copper fur',
    [sim],
  );
  assert.ok(duoScene.includes('duo, 2characters'));
  assert.ok(duoScene.includes(sim.name));

  const sysWithComp = buildSystemPrompt({ title: 'T', startPrompt: 'GM' }, base().character, { ...base(), companions: [sim] });
  assert.ok(sysWithComp.includes(sim.species));

  assert.equal(detectCharacterForm('Warm sleek fur coats your frame as claws click, shifting you into a velvet pantherid.'), 'velvet pantherid');
  assert.equal(detectCharacterForm('Molten scales unfurl across your shoulders as you transform into a horned drakkin.'), 'horned drakkin');
});

test('Hosted defaults ignore old local provider settings, strip reasoning and preserve transformations', () => {
  const config = getConfig();
  assert.equal(config.provider, 'openuncensored');
  assert.equal(config.apiKey, undefined);
  const body = buildChatBody(config, { messages: [], temperature: 0.65 });
  assert.equal(body.temperature, 0.65);
  assert.equal(body.chat_template_kwargs, undefined);
  assert.equal(body.model, 'deepseek-v4.1-flash-1214-uncensored');

  const stripped = stripNarrativeArtifacts('<think>planning furry ambush</think>\nMoonlight spills through cedar branches.');
  assert.equal(stripped, 'Moonlight spills through cedar branches.');
  const partialThink = stripNarrativeArtifacts('Partial intro\n<think>still thinking');
  assert.equal(partialThink, 'Partial intro');

  const parsedTags = parseStateBlock('Tail flicks.\n<<<ARCANE_STATE_DELTA>>>\n{"imageTags":"1girl, furry, kitsune, moonlight"}');
  assert.ok(parsedTags.updates.some(u => u.type === 'IMAGE_TAGS' && u.value.includes('kitsune')));

  const races = getRaces().map(r => r.name);
  for (const name of ['Kitsune', 'Wolfkin', 'Felinid', 'Drakkin', 'Stagkin', 'Aven']) {
    assert.ok(races.includes(name), `missing furry race ${name}`);
  }
  assert.ok(findTransformationStage('velvet pantherid'));
  assert.ok(findTransformationStage('horned drakkin'));
});

test('Hero continuity, feral quadruped prompts, and story combat mode work cleanly', () => {
  const history = [
    { type: 'narration', text: 'You come up gasping on four paws with nine ember-tipped tails.' },
    { type: 'action', text: '(a new name for the pet ; also maybe give rust his reward )' },
    { type: 'narration', text: 'Rust steps in close. "Cinder," he says.' },
    { type: 'action', text: 'there is no real reason for cinder to trust anyone' },
  ];
  const initialHero = {
    name: 'Ron',
    race: 'Kitsune',
    class: 'Mage',
    form: 'disembodied ember kitsune spirit',
    portraitIdentity: 'russet fur, white cheeks, teal cloak, amber eyes',
  };
  const hero = restoreIdentity(initialHero, history);
  assert.equal(hero.name, 'Cinder');
  assert.ok(Array.isArray(hero.formerNames) && hero.formerNames.includes('Ron'));
  assert.equal(hero.storyBody, 'feral');
  assert.equal(hero.identityVersion, 1);
  assert.equal(heroIsFeral(hero), true);
  assert.deepEqual(restoreIdentity(hero, history), hero);

  const unchanged = followIdentity(hero, 'listen quietly', 'A guard mutters, "Bramble."');
  assert.equal(unchanged.name, 'Cinder');
  const renamed = followIdentity(hero, '/name Ember', 'The lantern flickers.');
  assert.equal(renamed.name, 'Ember');
  assert.deepEqual(namePatch(hero, 'Ember').formerNames, ['Ron', 'Cinder']);
  assert.equal(heroIsFeral({ ...hero, bodyPreference: 'upright' }), false);
  assert.equal(heroIsFeral({ name: 'Mira', race: 'Kitsune', bodyPreference: 'feral' }), true);

  assert.ok(characterPortraitSignature(hero).includes('quadruped-v2'));
  assert.ok(!characterPortraitSignature({ ...hero, bodyPreference: 'upright' }).includes('quadruped-v2'));

  const portraitPrompt = generateCharacterPortraitPrompt(hero);
  const scenePrompt = currentScenePrompt({
    character: hero,
    currentLocation: 'Vespera Port',
    weather: 'rain',
    history: [{ type: 'narration', text: 'Rain falls on the wooden pier.' }],
    companions: [],
  });
  assert.ok(portraitPrompt.includes('(feral:1.4)') && portraitPrompt.includes('(quadruped:1.4)'));
  assert.ok(scenePrompt.includes('(feral:1.4)') && scenePrompt.includes('(quadruped:1.4)'));
  assert.ok(buildNovaFurryNegativePrompt(portraitPrompt).includes('(anthro:1.5)'));

  const tacticalState = {
    ...base(),
    combatStyle: 'tactical',
    sceneType: 'combat',
    combat: { active: true, round: 1, enemies: [{ name: 'Bandit', hp: 10, maxHp: 10 }] },
  };
  const storyState = reducer(tacticalState, { type: 'SET_COMBAT_STYLE', payload: 'story' });
  assert.equal(storyState.combatStyle, 'story');
  assert.equal(storyState.combat, null);
  assert.equal(storyState.sceneType, 'exploration');

  const prepared = prepareTurnDraft({
    committedState: { ...storyState, character: { ...storyState.character, ...hero }, activeTraps: [] },
    command: 'step back from the lantern',
    options: { skipDirector: true },
  });
  assert.equal(prepared.ok, true);
  const committed = commitTurnDraft({
    draft: { ...prepared.draft, hazardTriggered: false },
    rawReply: 'The harbor rain cools your fur.\n<<<ARCANE_STATE_DELTA>>>\n{"playerDamage":8,"nearDeath":"A blade flashes past"}',
  });
  assert.equal(committed.committedState.character.hp, storyState.character.hp);
  assert.ok(!committed.committedState.history.some(e => e.type === 'system' && String(e.text || '').includes('Narrow brush')));
});

test('Gamemaster mode AI player, Story Writer assistant, and roleMode save persistence work cleanly', () => {
  let gmState = reducer(initialState, {
    type: 'START_GAME',
    payload: {
      roleMode: 'gm',
      combatStyle: 'story',
      character: { name: 'Mira', sex: 'Female', race: 'Kitsune', class: 'Mage', hp: 14, maxHp: 14, stats: { str: 8, dex: 12, con: 10, int: 16, wis: 12, cha: 10 } },
      startingItems: [],
    },
  });
  assert.equal(gmState.roleMode, 'gm');

  gmState = reducer(gmState, { type: 'ADD_NARRATION', payload: { text: 'Rain drums against the guild awning.', speaker: 'gm' } });
  gmState = reducer(gmState, { type: 'ADD_ACTION', payload: { text: 'I listen closely beneath the awning.', speaker: 'ai_player', intent: 'Listen for danger', suggestedCheck: 'perception' } });
  assert.equal(gmState.history[0].speaker, 'gm');
  assert.equal(gmState.history[1].speaker, 'ai_player');
  assert.equal(gmState.history[1].intent, 'Listen for danger');
  assert.equal(gmState.history[1].suggestedCheck, 'perception');

  Store.save('gm_test', 'auto', gmState);
  const loaded = Store.load('gm_test', 'auto');
  assert.equal(loaded.roleMode, 'gm');
  const restored = Store.restore(loaded, []);
  assert.equal(restored.roleMode, 'gm');

  const parsed = parseAiPlayerReply(`<think>pondering</think>\nI step toward the lantern. "Who left this seal?"\n${PLAYER_META_DELIMITER}\n{"intent":"Inspect the seal","check":"investigation"}`);
  assert.equal(parsed.text, 'I step toward the lantern. "Who left this seal?"');
  assert.equal(parsed.intent, 'Inspect the seal');
  assert.equal(parsed.check, 'investigation');
  const badCheck = parseAiPlayerReply(`I nod quietly.\n${PLAYER_META_DELIMITER}\n{"intent":"Wait","check":"not_a_skill"}`);
  assert.equal(badCheck.check, null);

  const playerPrompt = buildAiPlayerPrompt(gmState, 'A hooded clerk drops a brass key.');
  assert.ok(playerPrompt.messages[0].content.includes('Mira'));
  assert.ok(playerPrompt.messages[0].content.includes('NEVER control NPCs'));
  assert.equal(playerPrompt.messages[1].role, 'user');
  assert.equal(playerPrompt.messages[2].role, 'assistant');
  assert.equal(playerPrompt.messages[3].role, 'user');
  assert.ok(playerPrompt.messages[3].content.includes('brass key'));

  assert.equal(STORY_WRITER_MODES.length, 6);
  for (const mode of ['opening', 'draft', 'twist', 'npc', 'complication', 'polish']) {
    const wp = buildStoryWriterPrompt(gmState, {
      mode,
      currentDraft: 'The clerk glances down the lane.',
      lastPlayerAction: 'I follow the clerk.',
      lastRoll: { detail: 'Perception d20(15)+1 = 16 vs DC 12 — SUCCESS', success: true },
    });
    assert.equal(wp.messages.length, 2);
    assert.ok(wp.messages[0].content.includes('Story Writer AI'));
    if (mode === 'polish') assert.ok(wp.messages[1].content.includes('The clerk glances down the lane.'));
    if (mode === 'draft') assert.ok(wp.messages[1].content.includes('Perception d20(15)+1'));
  }

  const offlinePlayer = buildOfflineAiPlayerReply(gmState, 'The guard calls, "Stop there!"');
  assert.ok(offlinePlayer.text.length > 10);
  assert.ok(offlinePlayer.check);
  const offlineDraft = buildOfflineStoryWriterDraft(gmState, { mode: 'opening' });
  assert.ok(offlineDraft.includes('Aurelia Crossing'));
});

test('Calm actions and waking up never trigger forced attacks, ambushes, or director interruptions', () => {
  assert.equal(isCalmAction('I wake up and stretch'), true);
  assert.equal(isCalmAction('eat breakfast and chat with the innkeeper'), true);
  assert.equal(isCalmAction('attack the bandit'), false);

  const world = buildOpenWorld(4242);
  const calmState = {
    ...base(),
    turn: 5,
    level: 2,
    combatStyle: 'story',
    currentLocation: 'Whispering Timberline',
    locationEnvironment: 'world',
    worldGraph: world.worldGraph,
    worldClocks: world.worldClocks,
    factions: world.factions,
    fate: { spark: 1, dread: 4 },
  };
  const lowRng = () => 0.01;
  for (const cmd of ['wake up in the inn', 'stretch and look out the window', 'have breakfast']) {
    assert.equal(rollDirectorEvent(calmState, cmd, lowRng), null, `expected null director event for "${cmd}"`);
  }

  for (let i = 0; i < 10; i++) {
    const evt = rollDirectorEvent(calmState, 'travel to Whispering Timberline', () => i * 0.09);
    assert.ok(!evt?.spawnCombat, 'story mode must never spawn forced combat from director');
  }

  const prepared = prepareTurnDraft({
    committedState: calmState,
    command: 'wake up and look out the window',
  });
  assert.equal(prepared.ok, true);
  assert.equal(prepared.draft.directorEvent, null);
  assert.equal(prepared.draft.draftState.combat, null);

  const turnPrompt = buildTurnPrompt(calmState, 'wake up and look out the window', {});
  assert.match(turnPrompt.messages[0].content, /\[RELAXED PACING & NO UNPROVOKED ATTACKS\]/);
  const userContent = turnPrompt.messages[turnPrompt.messages.length - 1].content;
  assert.match(userContent, /\[CALM BEAT\]/);
  assert.match(userContent, /NO sudden attacks, ambushes/);

  const stalledCalm = {
    ...base(),
    turn: 5,
    currentLocation: 'Hearthstone Inn',
    _actionQuery: 'wake up and stretch',
    history: [
      { type: 'action', text: 'rest at the inn' },
      { type: 'narration', text: 'The room is quiet.' },
      { type: 'action', text: 'rest at the inn again' },
      { type: 'narration', text: 'Still quiet.' },
      { type: 'action', text: 'stay in the inn' },
      { type: 'narration', text: 'Morning sun warms the sill.' },
    ],
  };
  const calmSys = buildSystemPrompt(
    { title: 'Quiet', startPrompt: 'Seed' },
    { name: 'Mira', race: 'Kitsune', class: 'Mage', stats: {} },
    stalledCalm,
  );
  assert.doesNotMatch(calmSys, /PACING NUDGE/);
  assert.doesNotMatch(calmSys, /CRITICAL STAGNATION ALERT/);
});

}
