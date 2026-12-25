export async function runArt({
  test, buildNovaFurryWorkflow, COMFY_QUALITY_PRESETS, assert, applyComfyPreset,
  getComfySettings, inferSpeciesTexture, generateCharacterPortraitPrompt, buildNovaFurryNegativePrompt, buildDuoSubjectConditioning,
  proseToBooruTags, generateSceneImagePrompt, detectPromptFamily, adaptPromptForFamily, isFullFeralForm,
  resolveRenderMode, resetModeOverrides, setModeOverride, resolveRenderProfile, pickNextBatchedJob,
  extractFeralColorCues, sanitizeGmImageTags, finalizePromptTags, detectPredictionType, checkLoraCompatibility,
  sanitizeStateDelta, base, prepareTurnDraft, commitTurnDraft, currentScenePrompt,
  reducer, readNarration, requestRuleTip, reviewInventory, buildTurnPrompt,
  clone, resolveTurnSampling, setNarratorPrefs, getConfig, scanProseSlop,
  buildSlopFeedback, buildChatBody,
}) {
test('ComfyUI RTX 4080 SUPER fine-tuning: PAG, Pixel Lanczos Hi-Res, img2img scale, species textures & duo conditioning', () => {
  // 1. Pixel Lanczos Hi-Res + PAG + CFGZeroStar
  const pxWf = buildNovaFurryWorkflow('anthro kitsune rogue', {
    ...COMFY_QUALITY_PRESETS.balanced,
    width: 832,
    height: 1216,
    seed: 101,
    cfgZeroStar: true,
  });
  assert.equal(pxWf[26]?.class_type, 'PerturbedAttentionGuidance');
  assert.equal(pxWf[26]?.inputs?.scale, 1.5);
  assert.equal(pxWf[27]?.class_type, 'CFGZeroStar');
  assert.equal(pxWf[28]?.class_type, 'VAEDecode');
  assert.equal(pxWf[29]?.class_type, 'ImageScale');
  assert.equal(pxWf[29]?.inputs?.upscale_method, 'lanczos');
  assert.equal(pxWf[29]?.inputs?.width % 64, 0, 'Pixel Hi-Res width should align to 64px SDXL blocks');
  assert.equal(pxWf[29]?.inputs?.height % 64, 0, 'Pixel Hi-Res height should align to 64px SDXL blocks');
  assert.equal(pxWf[30]?.class_type, 'VAEEncode');
  assert.equal(pxWf[12]?.class_type, 'KSampler');
  assert.deepEqual(pxWf[12]?.inputs?.latent_image, ['30', 0]);
  assert.equal(pxWf[33]?.class_type, 'ImageScale', 'Locked SSAA downsamples back to exact base canvas dimensions');
  assert.equal(pxWf[33]?.inputs?.width, 832);
  assert.equal(pxWf[33]?.inputs?.height, 1216);
  assert.deepEqual(pxWf[10]?.inputs?.images, ['33', 0]);

  // 2. Img2Img restores native SDXL portrait dimensions via ImageScale node 31
  const imgWf = buildNovaFurryWorkflow('nine-tail ember kitsune', {
    width: 832,
    height: 1216,
    seed: 101,
    sourceImageFilename: 'base_kael.webp',
    denoise: 0.55,
  });
  assert.equal(imgWf[31]?.class_type, 'ImageScale');
  assert.equal(imgWf[31]?.inputs?.width, 832);
  assert.equal(imgWf[31]?.inputs?.height, 1216);
  assert.deepEqual(imgWf[7]?.inputs?.pixels, ['31', 0]);

  // 3. Quality preset switching updates ComfyUI settings cleanly
  const ultraCfg = applyComfyPreset('ultra');
  assert.equal(ultraCfg.preset, 'ultra');
  assert.equal(ultraCfg.sampler, 'dpmpp_2m_sde');
  assert.equal(ultraCfg.hiresMode, 'pixel');
  applyComfyPreset('balanced');
  assert.equal(getComfySettings().preset, 'balanced');

  // 4. Species-accurate textures & zero literal BREAK / leather muzzle bleed
  assert.ok(inferSpeciesTexture('Drakkin').includes('scales'));
  assert.ok(!inferSpeciesTexture('Drakkin').includes('fur'));
  assert.ok(inferSpeciesTexture('Aven').includes('feathers'));
  assert.ok(!inferSpeciesTexture('Aven').includes('fur'));

  const drakkinPrompt = generateCharacterPortraitPrompt({ name: 'Veyra', race: 'Drakkin', class: 'Mage', sex: 'Female' });
  assert.ok(!drakkinPrompt.includes('detailed fluffy fur'), 'Drakkin must not get fluffy fur');
  assert.ok(!drakkinPrompt.includes('BREAK'), 'ComfyUI CLIPTextEncode must not receive literal BREAK');
  assert.ok(drakkinPrompt.includes('standing, upright bipedal'));

  const foxPrompt = generateCharacterPortraitPrompt({ name: 'Kael', race: 'Kitsune', class: 'Rogue', sex: 'Male' });
  assert.ok(!/\bmuzzle\b/.test(foxPrompt), 'Avoid standalone e621 muzzle tag that spawns leather dog muzzle straps');
  assert.ok(foxPrompt.includes('fox snout'));

  // 5. Smart negative prompts per species / hybrid stage
  const elfNeg = buildNovaFurryNegativePrompt(generateCharacterPortraitPrompt({ name: 'Lyra', race: 'Elf', class: 'Ranger', sex: 'Female' }));
  assert.ok(elfNeg.includes('furry') && !/\bhuman\b/.test(elfNeg), 'Non-furry humanoid should not negate human');
  const stage1Neg = buildNovaFurryNegativePrompt('1girl, kemonomimi fox-eared adventurer, Elf Rogue');
  assert.ok(!/\bhuman\b/.test(stage1Neg), 'Stage-1 kemonomimi hybrid should not negate human');
  const kitsuneNeg = buildNovaFurryNegativePrompt(foxPrompt);
  assert.ok(kitsuneNeg.includes('leather muzzle') && kitsuneNeg.includes('four ears'));

  // 6. Duo regional conditioning builds non-overlapping negative bleed masks
  const duo = buildDuoSubjectConditioning(
    { name: 'Kael', race: 'Kitsune', class: 'Rogue', sex: 'Male', portraitIdentity: 'russet-copper fur' },
    { name: 'Torin', species: 'Wolfkin', role: 'Knight', coat: 'silver-grey winter pelt' },
  );
  assert.ok(duo.left.includes('fox') && duo.right.includes('wolf'));
  assert.ok(duo.leftNeg.includes('wolf') && duo.rightNeg.includes('fox'));
  const sameSpeciesDuo = buildDuoSubjectConditioning(
    { name: 'Kael', race: 'Kitsune', class: 'Rogue' },
    { name: 'Rina', species: 'Kitsune', role: 'Bard' },
  );
  assert.equal(sameSpeciesDuo.leftNeg, undefined, 'Same-species duos should not suppress shared species');

  // 7. Extra scene context (timeOfDay, combat, zoneChemistry, scalie wet surface)
  const chemTags = proseToBooruTags('Lightning arcs across rain-slick stone.', 'Helios-9 Arcology', 'rain', 'Drakkin', {
    timeOfDay: 'night',
    combat: { active: true, threatId: 'chrome_nanite_bloom' },
    zoneChemistry: { Near: { surface: 'fire', cloud: 'electric' } },
  });
  assert.ok(chemTags.includes('wet scales') && !chemTags.includes('wet fur'));
  assert.ok(chemTags.includes('blazing flames') && chemTags.includes('crackling blue lightning arcs'));
  assert.ok(chemTags.includes('glowing hex aura'));
  const sceneNoBreak = generateSceneImagePrompt('Sparks fly.', 'Veyra', 'Helios-9 Arcology', 'clear', undefined, 'Drakkin');
  assert.ok(!sceneNoBreak.includes('BREAK'));
});

test('Multi-model render-profiles router, prompt families, queue batching & full-feral quadruped fixes work cleanly', () => {
  // 1. Prompt family detection & tag preamble swapping
  assert.equal(detectPromptFamily('novaFurryXL_ilV180A.safetensors'), 'illustrious');
  assert.equal(detectPromptFamily('noobaiXL_v11.safetensors'), 'illustrious');
  assert.equal(detectPromptFamily('ponyDiffusionV6XL.safetensors'), 'pony');
  assert.equal(detectPromptFamily('juggernautXL_ragnarok.safetensors'), 'sdxl');

  const ponyAdapted = adaptPromptForFamily('masterpiece, best quality, absurdres, newest, 1boy, fox rogue', 'pony');
  assert.ok(ponyAdapted.startsWith('score_9, score_8_up, score_7_up, score_6_up, source_furry'));
  assert.ok(ponyAdapted.includes('1boy, fox rogue') && !ponyAdapted.includes('newest'));

  // 2. Render mode detection & per-mode checkpoint/LoRA routing
  assert.equal(isFullFeralForm('red fox'), true);
  assert.equal(isFullFeralForm('half-fox beastfolk'), false);
  assert.equal(resolveRenderMode({ kind: 'world_map' }), 'world_map');
  assert.equal(resolveRenderMode({ kind: 'portrait', form: 'red fox' }), 'feral');
  assert.equal(resolveRenderMode({ kind: 'scene', hasDuo: true }), 'duo');
  assert.equal(resolveRenderMode({ kind: 'scene', location: 'Helios-9 Arcology' }), 'scifi');

  resetModeOverrides();
  setModeOverride('feral', { checkpoint: 'ponyDiffusionV6XL.safetensors', loraName: 'feral_anatomy.safetensors' });
  const feralProfile = resolveRenderProfile({ kind: 'portrait', form: 'red fox' }, getComfySettings());
  assert.equal(feralProfile.mode, 'feral');
  assert.equal(feralProfile.checkpoint, 'ponyDiffusionV6XL.safetensors');
  assert.equal(feralProfile.promptFamily, 'pony');
  assert.equal(feralProfile.cfg, 6.0, 'Secondary Pony checkpoint should adopt Pony native CFG');
  assert.equal(feralProfile.useImg2Img, false, 'Full-feral Stage 3 must not inherit vertical bipedal img2img');
  assert.equal(feralProfile.width, 832, 'by_slot locks all portraits (including feral) to exact 832x1216');
  assert.equal(feralProfile.height, 1216);
  const feralSceneProfile = resolveRenderProfile({ kind: 'scene', form: 'red fox' }, getComfySettings());
  assert.equal(feralSceneProfile.width, 1152);
  assert.equal(feralSceneProfile.height, 896);
  const squareLockProfile = resolveRenderProfile({ kind: 'portrait', form: 'Kitsune' }, { ...getComfySettings(), resolutionLock: 'square' });
  assert.equal(squareLockProfile.width, 1024);
  assert.equal(squareLockProfile.height, 1024);

  // 3. A/B raw baseline diagnostic disables PAG & Hi-Res
  const abProfile = resolveRenderProfile({ mode: 'default', diagnosticBaseline: true }, getComfySettings());
  assert.equal(abProfile.pagScale, 0);
  assert.equal(abProfile.hiresFix, false);
  resetModeOverrides();

  // 4. Same-checkpoint queue batching avoids VRAM checkpoint thrashing
  const q = [
    { id: 'j1', kind: 'scene', checkpoint: 'ponyDiffusionV6XL.safetensors' },
    { id: 'j2', kind: 'scene', checkpoint: 'novaFurryXL_ilV180A.safetensors' },
    { id: 'j3', kind: 'portrait', checkpoint: 'novaFurryXL_ilV180A.safetensors' },
  ];
  assert.equal(pickNextBatchedJob(q, 'novaFurryXL_ilV180A.safetensors').id, 'j3', 'Batches resident checkpoint first, portrait prioritized');
  assert.equal(pickNextBatchedJob(q, 'ponyDiffusionV6XL.safetensors').id, 'j1', 'Batches resident Pony checkpoint before switching');

  // 5. Full-feral prompt strips humanoid clothing & suppresses anthro/bipedal in negatives
  assert.equal(extractFeralColorCues('short auburn hair, amber eyes, emerald green hooded cloak, boots, white-tipped tail'), 'amber eyes, white-tipped tail');
  const feralPrompt = generateCharacterPortraitPrompt({
    name: 'Rowan',
    race: 'Human',
    class: 'Ranger',
    sex: 'Male',
    form: 'red fox',
    portraitIdentity: 'short auburn hair, amber eyes, emerald green hooded cloak, boots',
  });
  assert.ok(feralPrompt.includes('(feral:1.4)') && feralPrompt.includes('(quadruped:1.4)'));
  assert.ok(!/cloak|boots|adventure attire|anthro|standing, upright bipedal/i.test(feralPrompt));
  const feralNeg = buildNovaFurryNegativePrompt(feralPrompt);
  assert.ok(feralNeg.includes('(anthro:1.5)') && feralNeg.includes('(bipedal:1.5)') && feralNeg.includes('clothes'));

  // 6. GM imageTags sanitizer: underscores->spaces, stray weight strip, dedup, feral/duo & framing conflict resolution
  const cleanedTags = sanitizeGmImageTags('red_fox, Red Fox, (amber_eyes:1.9), muzzle, score_9, source_furry, hooded cloak, standing, close-up', { feralMode: true });
  assert.ok(cleanedTags.includes('red fox') && cleanedTags.includes('amber eyes 1.9'));
  assert.ok(cleanedTags.includes('score_9') && cleanedTags.includes('source_furry'), 'Preserve Pony score/source underscores');
  assert.ok(cleanedTags.includes('snout') && !/\bmuzzle\b/.test(cleanedTags), 'Rewrite bare muzzle tag to snout');
  assert.ok(!/cloak|standing/i.test(cleanedTags), 'Strip feral-conflicting humanoid tags');
  assert.equal(cleanedTags.match(/red fox/gi)?.length, 1, 'Deduplicate case-insensitively');

  const duoClean = sanitizeGmImageTags('solo, tavern_hearth, warm_glow', { hasDuo: true });
  assert.ok(!/\bsolo\b/i.test(duoClean) && duoClean.includes('tavern hearth'));

  const framingMerged = finalizePromptTags(['masterpiece, full body, amber eyes', 'close-up, Amber Eyes, lantern glow'], { explicitTags: 'close-up' });
  assert.ok(framingMerged.includes('close-up') && !framingMerged.includes('full body'), 'GM close-up overrides static full body');
  assert.equal(framingMerged.match(/amber eyes/gi)?.length, 1);

  // 7. v-prediction detection, ModelSamplingDiscrete node 32, extraNegativePrompt & LoRA family mismatch guard
  assert.equal(detectPredictionType('noobaiXL_vpred_1.0.safetensors'), 'v_prediction');
  assert.equal(detectPredictionType('novaFurryXL_ilV180A.safetensors'), 'epsilon');
  const vpredWf = buildNovaFurryWorkflow('anthro kitsune', { predictionType: 'v_prediction', extraNegativePrompt: 'rain, fog' });
  assert.equal(vpredWf[32]?.class_type, 'ModelSamplingDiscrete');
  assert.equal(vpredWf[32]?.inputs?.sampling, 'v_prediction');
  assert.equal(vpredWf[32]?.inputs?.zsnr, true);
  assert.ok(vpredWf[5]?.inputs?.text.includes('rain, fog'));

  const mismatch = checkLoraCompatibility('pony_fluffy_style_pdxl.safetensors', 'novaFurryXL_ilV180A.safetensors');
  assert.equal(mismatch.compatible, false);
  assert.ok(mismatch.warning.includes('Pony'));
  const match = checkLoraCompatibility('furry_painterly_ilxl.safetensors', 'noobaiXL_eps_1.1.safetensors');
  assert.equal(match.compatible, true);

  // 8. GM delta imageMode, imageChanged: false, imageNegTags & persistent history imageTags
  const delta = sanitizeStateDelta({
    imageTags: 'amber_eyes, tavern_lantern, close-up',
    imageMode: 'scifi',
    imageChanged: false,
    imageNegTags: 'snow, winter',
  });
  assert.equal(delta.imageMode, 'scifi');
  assert.equal(delta.imageChanged, false);
  assert.equal(delta.imageNegTags, 'snow, winter');

  const st = base();
  const prep = prepareTurnDraft({ committedState: st, command: 'talk to the broker quietly' });
  const reply = 'The broker leans across the brass counter.\n```json\n{"imageTags":"brass_counter, close-up, warm_lantern","imageMode":"default","imageChanged":false,"imageNegTags":"snow","choices":[{"label":"Ask price","command":"ask the price","check":"persuasion"},{"label":"Inspect seal","command":"inspect the seal","check":"investigation"},{"label":"Step outside","command":"step outside","check":"perception"}]}\n```';
  const committed = commitTurnDraft({ draft: prep.draft, rawReply: reply });
  assert.equal(committed.imageChanged, false);
  assert.equal(committed.imageMode, 'default');
  assert.equal(committed.imageNegTags, 'snow');
  const savedNarration = [...committed.committedState.history].reverse().find(h => h.type === 'narration');
  assert.equal(savedNarration.imageTags, 'brass_counter, close-up, warm_lantern');
  const promptFromState = currentScenePrompt(committed.committedState);
  assert.ok(promptFromState.includes('brass counter') && promptFromState.includes('close-up'));

  const edited = reducer(committed.committedState, {
    type: 'UPDATE_LAST_NARRATION_IMAGE_TAGS',
    payload: { imageTags: 'amber eyes, moonlight', imageMode: 'feral' },
  });
  const editedEntry = [...edited.history].reverse().find(h => h.type === 'narration');
  assert.equal(editedEntry.imageTags, 'amber eyes, moonlight');
  assert.equal(editedEntry.imageMode, 'feral');
});

test('Hosted streams ignore reasoning, reject incomplete replies and isolate rules tips', async () => {
  const sse = body => new Response(body, { headers: { 'content-type': 'text/event-stream' } });
  const first = 'data:{"choices":[{"delta":{"reasoning_content":"hidden"}}]}\r\ndata: {"choices":[{"delta":{"content":"Dawn 🌄"}}]}\n';
  assert.equal((await readNarration(sse(first + 'data: [DONE]'))).text, 'Dawn 🌄');
  await assert.rejects(readNarration(sse(first)), /interrupted/);
  await assert.rejects(readNarration(sse(first + 'data: {"choices":[{"finish_reason":"length"}]}')), /did not finish/);
  await assert.rejects(readNarration(sse(first + 'data: {"error":{}}\n')), /interrupted/);
  const savedFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url, opts) => {
      assert.equal(url, '/api/text/tip');
      assert.equal(opts.body, '{"topic":"combat"}');
      return Response.json({ provider: 'commandcode', content: 'Use cover.' });
    };
    assert.equal(await requestRuleTip('combat'), 'Use cover.');
  } finally { globalThis.fetch = savedFetch; }
});

test('Gear advice uses visible stats only, validates the selected item and never changes the pack', async () => {
  const savedFetch = globalThis.fetch;
  const gear = {
    hp: 9, maxHp: 18, history: ['private story'],
    items: [{ id: 'secret', name: 'private label', description: 'private description', type: 'consumable', stats: { healing: 8 } },
      { id: 'secret-curse', type: 'weapon', identified: false, name: 'private relic', stats: { damage: 18 } }],
  };
  const initial = JSON.stringify(gear);
  let picked = 1;
  try {
    globalThis.fetch = async (url, opts) => {
      assert.equal(url, '/api/text/inventory');
      assert.doesNotMatch(opts.body, /private|secret|weapon|damage/);
      assert.equal(JSON.parse(opts.body).items[0].stats.healing, 8);
      return Response.json({ provider: 'commandcode', content: JSON.stringify({ item: picked, advice: 'Heal now.', gold: 5000 }) });
    };
    assert.deepEqual(await reviewInventory(gear), { index: 0, advice: 'Heal now.' });
    picked = 3;
    await assert.rejects(reviewInventory(gear), /No matching item/);
    assert.equal(JSON.stringify(gear), initial);
  } finally { globalThis.fetch = savedFetch; }
});

test('multi-turn KV prompt keeps system message frozen, emits alternating turns, and omits local-only controls', () => {
  const s1 = base();
  s1.history = [
    { type: 'action', text: 'enter the Bronze Guild Hall', turn: 1 },
    { type: 'narration', text: 'Lanterns glow above oak counters.\n```json\n{"gold":10}\n```', turn: 1 },
  ];
  s1.inventory = [{ id: 'i1', name: 'Iron Dagger', identified: true }];
  s1.quests = { active: [{ title: 'Track the Fox Shrine', objectives: [{ text: 'Scout West Gate', done: false }] }], completed: [], failed: [] };
  const t1 = buildTurnPrompt(s1, 'question the guild clerk');

  const s2 = clone(s1);
  s2.turn = 14;
  s2.day = 4;
  s2.character.hp = 6;
  s2.currentLocation = 'Helios-9 Arcology';
  const t2 = buildTurnPrompt(s2, 'scan the neon checkpoint');

  assert.equal(t1.messages[0].role, 'system');
  assert.equal(t1.messages[0].content, t2.messages[0].content, 'system prefix must stay byte-identical across HP/turn/location shifts');
  assert.ok(t1.messages.length >= 4, `expected multi-turn messages, got ${t1.messages.length}`);
  assert.equal(t1.messages[1].role, 'user');

  // Verify scene-adaptive sampling, narrator model prefs, NPC voice visibility gating & slop repetitive-opener checks
  const combatSamp = resolveTurnSampling({ difficulty: 'Medium', sceneType: 'combat', inCombat: true, samplingPreset: 'balanced' });
  const dialogueSamp = resolveTurnSampling({ difficulty: 'Medium', sceneType: 'dialogue', samplingPreset: 'balanced' });
  assert.ok(combatSamp.temperature < dialogueSamp.temperature, 'Combat sampling should run tighter than dialogue');
  assert.ok(combatSamp.frequency_penalty > 0 && combatSamp.top_p > 0.8);

  setNarratorPrefs({ model: 'glm-5.3-flash-uncensored', samplingPreset: 'creative' });
  assert.equal(getConfig().model, 'glm-5.3-flash-uncensored');
  assert.equal(getConfig().samplingPreset, 'creative');
  setNarratorPrefs({ model: 'deepseek-v4.1-flash-1214-uncensored', samplingPreset: 'balanced' });

  const voiced = clone(s1);
  voiced.npcVoices = {
    Mira: { tone: 'wry', mannerisms: 'drums fingers' },
    SecretSpy: { tone: 'icy', mannerisms: 'whispers' },
  };
  voiced.codex = { npcs: [{ name: 'Mira', visibility: 'player_known' }, { name: 'SecretSpy', visibility: 'engine_hidden' }], locations: [], factions: [], terms: [] };
  voiced.establishedRules = { blood_oath: 'Oaths sworn at Moonthorn bind magic.' };
  const voicedPrompt = buildTurnPrompt(voiced, 'ask Mira about the ledger');
  const tailMsg = voicedPrompt.messages.at(-1).content;
  assert.ok(tailMsg.includes('Mira(wry, drums fingers)'), 'Visible NPC voice should appear in volatile ledger');
  assert.ok(!tailMsg.includes('SecretSpy'), 'Hidden NPC voice must never leak');
  assert.ok(tailMsg.includes('blood_oath'), 'Established world canon should appear');

  const repSlop = scanProseSlop('You step into the alley. You draw your blade quickly. You stare into the mist.');
  assert.ok(repSlop.issues.includes('repetitive_opener:you'));
  assert.ok(buildSlopFeedback({ lastIssues: repSlop.issues }).includes('"you"'));

  const magePortrait = generateCharacterPortraitPrompt({ name: 'Lyra', race: 'Kitsune', class: 'Mage', sex: 'Female' });
  assert.ok(magePortrait.includes('guild library background'));
  assert.equal(t1.messages[2].role, 'assistant');
  assert.equal(t1.messages[2].content.includes('```json'), false, 'assistant history must strip JSON blocks');
  const lastUser = t1.messages[t1.messages.length - 1].content;
  assert.ok(lastUser.includes('Iron Dagger'));
  assert.ok(lastUser.includes('Track the Fox Shrine'));
  assert.equal(t1.messages[0].content.includes('"Yes, and"'), false, 'anti-sycophancy should replace Yes, and directive');

  const hostedBody = buildChatBody(getConfig(), { messages: t1.messages, stream: true });
  assert.equal(hostedBody.stream, true);
  for (const local of ['dry_multiplier', 'min_p', 'cache_prompt', 'id_slot', 'chat_template_kwargs']) {
    assert.equal(hostedBody[local], undefined);
  }
});

}
