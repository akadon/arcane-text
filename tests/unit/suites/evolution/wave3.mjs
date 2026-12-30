// Wave 3 gap-closure & moonshot tests:
// - Hidden NPC refusal filtering in buildStructuredRecap
// - Calm precedence in isCalmAction (negations & inquiries vs hostile followups)
// - Two-lane cooldown isolation in pool.js
// - Entity extractor Helios-9 digits & typed lowConfidenceSpans
// - ConditioningSetAreaPercentage duo workflow & targeted detectComfyCapabilities
// - Sliding-window patch-undo compression & round-trip
// - Ranger & 19 added catalog spells
// - Story-earned Narrative Callings
// - pruneUnreferencedMedia, async printable chronicle, 13-biome ambient & ducking

export function runWave3(ctx) {
  const {
    test, assert, base, buildStructuredRecap, isCalmAction,
    markProviderCooldown, isProviderCoolingDown, resetProviderCooldowns,
    extractProseEntities, buildNovaFurryWorkflow, detectComfyCapabilities,
    computeStatePatch, applyStatePatch, patchByteSize,
    getSpellsForClass, getSpell, evaluateNarrativeCallings,
    storeMediaBlob, pruneUnreferencedMedia, buildPrintableChronicleHtmlAsync,
    resolveAutoAmbient, duckAmbient, clearCampaignCouncilCues, setWorldPulse, getWorldPulse,
    generateItem, armorClassWithEquipment, quoteTravelRoutes,
  } = ctx;

  test('Wave 3: buildStructuredRecap hides secret NPC refusals & clearCampaignCouncilCues isolates saves', () => {
    const state = base();
    state.codex = {
      npcs: [
        { name: 'VisibleMaren', description: 'Clerk' },
        { name: 'HiddenAgent', description: 'Secret spy', visibility: 'engine_hidden' },
      ],
      locations: [],
      terms: [],
    };
    state.npcRefusals = {
      'visiblemaren::ledger': { npc: 'VisibleMaren', topic: 'ledger', requiredLeverage: 'badge' },
      'hiddenagent::vault': { npc: 'HiddenAgent', topic: 'vault', requiredLeverage: 'cipher' },
    };
    const recap = buildStructuredRecap(state);
    assert.ok(recap.includes('VisibleMaren'));
    assert.ok(!recap.includes('HiddenAgent'), 'hidden NPC refusal must never leak into recap');

    setWorldPulse({ brief: 'Old campaign pulse' });
    assert.ok(getWorldPulse());
    clearCampaignCouncilCues();
    assert.equal(getWorldPulse(), null);
  });

  test('Wave 3: isCalmAction respects inquiries and negated hostility while catching hostile follow-ups', () => {
    assert.equal(isCalmAction('I ask about the raid'), true);
    assert.equal(isCalmAction('I do not attack'), true);
    assert.equal(isCalmAction('I listen to the story of the attack'), true);
    assert.equal(isCalmAction('I ask about the raid, then attack the guard'), false);
    assert.equal(isCalmAction('I attack the guard'), false);
  });

  test('Wave 3: two-lane cooldowns isolate specialist 429s from primary story narration', () => {
    resetProviderCooldowns();
    markProviderCooldown('commandcode', 15000, 'agent');
    assert.equal(isProviderCoolingDown('commandcode', 'agent'), true);
    assert.equal(isProviderCoolingDown('commandcode', 'story'), false, 'agent 429 must not cool down story lane');

    markProviderCooldown('commandcode', 15000, 'shared');
    assert.equal(isProviderCoolingDown('commandcode', 'story'), true, 'shared 402/401 cools down both lanes');
    resetProviderCooldowns();
  });

  test('Wave 3: entity-extractor parses Helios-9 digits & emits typed lowConfidenceSpans', () => {
    const out = extractProseEntities('You arrive at Helios-9 Arcology. You pocket 40 gold from the tray.', base());
    assert.ok(out.locations.some(l => l.value === 'Helios-9 Arcology'));
    assert.equal(out.lowConfidenceSpans[0].kind, 'gold');
    assert.ok(typeof out.lowConfidenceSpans[0].text === 'string' && out.lowConfidenceSpans[0].text.length > 0);
    assert.equal(out.lowConfidenceSpans[0].reason, 'prose_gold_transfer');
  });

  test('Wave 3: ComfyUI duo workflow uses ConditioningSetAreaPercentage & targeted capability probe works', async () => {
    const wf = buildNovaFurryWorkflow('two travelers', {
      duoSubjects: { left: 'fox mage', right: 'wolf guard', leftNeg: 'wolf', rightNeg: 'fox' },
    });
    assert.equal(wf[15].class_type, 'ConditioningSetAreaPercentage');
    assert.equal(wf[17].class_type, 'ConditioningSetAreaPercentage');
    assert.equal(wf[17].inputs.x, 0.5);
    assert.equal(wf[21].class_type, 'ConditioningSetAreaPercentage');

    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
      if (String(url).includes('PerturbedAttentionGuidance')) return Response.json({ PerturbedAttentionGuidance: {} });
      if (String(url).includes('FaceDetailer')) return Response.json({ FaceDetailer: {} });
      return Response.json({});
    };
    try {
      const caps = await detectComfyCapabilities({ force: true });
      assert.equal(caps.reachable, true);
      assert.equal(caps.tier1.pag, true);
      assert.equal(caps.tier2.faceDetailer, true);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  test('Wave 3: sliding-window patch-undo compresses 40-roll dice windows & round-trips losslessly', () => {
    const mk = (n) => ({ label: `Check ${n}`, total: 10 + (n % 10), natural: 10, dc: 12, success: true });
    let s = { turn: 0, diceHistory: Array.from({ length: 40 }, (_, i) => mk(i)) };
    const patches = [];
    for (let i = 40; i < 55; i += 1) {
      const next = { turn: i, diceHistory: [...s.diceHistory.slice(1), mk(i)] };
      const p = computeStatePatch(s, next);
      assert.ok(p.forward.diceHistory?.__windowPatch, 'shifted 40-item window should use __windowPatch');
      assert.ok(patchByteSize(p.forward.diceHistory) < 220, 'window patch should be tiny');
      patches.push(p);
      s = next;
    }
    const finalSnapshot = JSON.stringify(s);
    for (let i = patches.length - 1; i >= 0; i -= 1) {
      s = applyStatePatch(s, patches[i].inverse);
    }
    assert.equal(s.diceHistory[0].label, 'Check 0');
    assert.equal(s.diceHistory[39].label, 'Check 39');
    for (let i = 0; i < patches.length; i += 1) {
      s = applyStatePatch(s, patches[i].forward);
    }
    assert.equal(JSON.stringify(s), finalSnapshot);
  });

  test('Wave 3: Ranger spells, 19 added catalog spells, callings, IDB GC, async book HTML & 13-biome audio', async () => {
    const rangerSpells = getSpellsForClass('Ranger', 3);
    assert.ok(rangerSpells.includes('Goodberry') && rangerSpells.includes("Hunter's Mark"));
    for (const sp of ['Arcane Lock', 'Disguise Self', 'Pass Without Trace', 'Heroism', 'Goodberry', "Hunter's Mark", 'Conjure Barrage']) {
      assert.ok(getSpell(sp), `expected ${sp} in SPELL_CATALOG`);
    }

    const state = base();
    state.character = { ...state.character, form: 'fox-eared adventurer' };
    state.currentLocation = 'Helios-9 Arcology';
    state.locationEnvironment = 'scifi';
    const callings = evaluateNarrativeCallings(state);
    assert.equal(callings.length, 2);
    assert.ok(callings.some(c => c.id === 'ember_touched'));
    assert.ok(callings.some(c => c.id === 'rift_walker'));

    const h1 = await storeMediaBlob(new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/webp' }), { kind: 'portrait' });
    const h2 = await storeMediaBlob(new Blob([new Uint8Array([5, 6, 7, 8])], { type: 'image/webp' }), { kind: 'scene' });
    const html = await buildPrintableChronicleHtmlAsync({ ...state, characterPortrait: { url: 'blob:dead', mediaHash: h1 } });
    assert.ok(html.includes('data:image/webp;base64,'), 'async book export should inline IDB mediaHash portrait');

    const gc = await pruneUnreferencedMedia([h1]);
    assert.ok(gc.kept >= 1 && gc.pruned >= 1, `expected h2 (${h2}) pruned while keeping h1`);

    assert.equal(resolveAutoAmbient('swamp', 'clear'), 'swamp');
    assert.equal(resolveAutoAmbient('desert', 'clear'), 'desert');
    assert.equal(resolveAutoAmbient('town', 'snow'), 'arctic');
    duckAmbient(true);
    duckAmbient(false);
  });

  test('Wave 4: 5e armorBase AC cap & shared Map<->Engine quoteTravelRoutes discounts', () => {
    const state = base();
    state.character = { ...state.character, stats: { str: 14, dex: 16, con: 14, int: 10, wis: 10, cha: 10 } };
    const plate = generateItem({ type: 'armor', rarity: 'common', identified: true, random: () => 0.99 });
    assert.equal(plate.armorBase, 18, 'Plate Armor must use 5e armorBase 18');
    assert.equal(plate.armorType, 'heavy');
    const ac = armorClassWithEquipment(state, { chest: plate }, [], [], []);
    assert.equal(ac, 18, 'Heavy plate armor with DEX 16 must give AC 18, not 25+');

    const copperQuotes = quoteTravelRoutes({ ...state, guildRank: 'Copper', resources: { gold: 50 } }, 'Vespera Port');
    const ironQuotes = quoteTravelRoutes({ ...state, guildRank: 'Iron', resources: { gold: 50 } }, 'Vespera Port');
    const charterQuotes = quoteTravelRoutes({ ...state, safehouse: { upgrades: ['guild_charter'] }, resources: { gold: 0 } }, 'Vespera Port');
    assert.ok(copperQuotes[0].rawCost > 0);
    assert.equal(ironQuotes[0].effectiveCost, Math.ceil(copperQuotes[0].rawCost * 0.5));
    assert.equal(charterQuotes[0].effectiveCost, 0);
    assert.equal(charterQuotes[0].affordable, true);
  });
}
