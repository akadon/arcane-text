// Wave 2 signature feature & regression tests:
// - Witness-scoped hero identity (Ron -> Cinder epistemic gap)
// - Aurelia <-> Helios-9 dual-realm lens
// - Zero-token turnChangeMask & Economy preset smart shedding
// - Obsidian Realm-Map.canvas export & Book Studio HTML print export
// - Shop buildPurchasedItem & spell-kill combat victory settlement

export function runWave2(ctx) {
  const {
    test, assert, base, prepareTurnDraft, commitTurnDraft,
    heroPosture, snapshotHeroIdentity, describeWitnessIdentityGap,
    translateRealmContext, computeTurnChangeMask,
    resetAgentCircuitBreaker, setAgentCouncilPrefs, runPreTurnCouncil,
    buildObsidianCanvasJson, exportMarkdownBinderZip, parseZipArchive,
    buildPrintableChronicleHtml, buildPurchasedItem, buildSpellPreEvents, castSpell, canCastSpell,
  } = ctx;

  test('Wave 2: witness-scoped hero identity tracks posture gaps and updates witnesses on shift', () => {
    const ron = { name: 'Ron', race: 'Human', form: '' };
    const cinder = { name: 'Cinder', race: 'Human', form: 'red fox', bodyPreference: 'feral' };
    assert.equal(heroPosture(ron), 'humanoid');
    assert.equal(heroPosture(cinder), 'quadruped');
    assert.equal(heroPosture({ name: 'Cinder', form: 'disembodied ember spirit' }), 'ethereal');

    const marenMem = { knownHeroIdentity: snapshotHeroIdentity(ron), location: 'Aurelia Crossing' };
    const gap = describeWitnessIdentityGap('Maren', marenMem, cinder);
    assert.match(gap, /Maren last knew this traveler as Ron \(humanoid\)/);
    assert.match(gap, /Cinder \(quadruped\)/);
    assert.equal(describeWitnessIdentityGap('Maren', marenMem, ron), '');

    const state = base();
    state.character = { ...state.character, name: 'Ron', race: 'Human', form: '' };
    state.codex = { npcs: [{ name: 'Maren', description: 'Dock clerk' }], locations: [], terms: [] };
    const draft = prepareTurnDraft({ committedState: state, command: 'wave to Maren' }).draft;
    const committed = commitTurnDraft({
      draft,
      rawReply: 'Maren looks up from the ledger and nods politely.\n\n```json\n{}\n```',
    }).committedState;
    assert.equal(committed.npcMemory.Maren.knownHeroIdentity.knownName, 'Ron');
    assert.equal(committed.npcMemory.Maren.knownHeroIdentity.lastSeenPosture, 'humanoid');
  });

  test('Wave 2: Aurelia <-> Helios-9 dual-realm lens adapts currency, rumor speed & bio-scanner reaction', () => {
    const fantasyState = base();
    const aurelia = translateRealmContext(fantasyState);
    assert.equal(aurelia.realmId, 'fantasy');
    assert.equal(aurelia.currencyCode, 'gp');
    assert.equal(aurelia.scannerReaction, '');

    const scifiState = {
      ...fantasyState,
      currentLocation: 'Helios-9 Arcology',
      locationEnvironment: 'scifi',
      character: { ...fantasyState.character, form: 'red fox', bodyPreference: 'feral' },
    };
    const helios = translateRealmContext(scifiState);
    assert.equal(helios.realmId, 'scifi');
    assert.equal(helios.currencyCode, 'cr');
    assert.match(helios.scannerReaction, /quadruped anomaly/i);
  });

  test('Wave 2: turnChangeMask classifies turns & Economy preset sheds heavy non-essential pre-agents', async () => {
    const state = base();
    const quiet = computeTurnChangeMask(state, 'sit by the hearth and sip tea');
    assert.equal(quiet.tier, 'quiet');
    assert.equal(quiet.calm, true);

    const pivotal = computeTurnChangeMask(state, 'cross the bridge', { locationChanged: true });
    assert.equal(pivotal.tier, 'pivotal');

    resetAgentCircuitBreaker();
    setAgentCouncilPrefs({ preset: 'economy' });
    const seen = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (_url, opts) => {
      const body = JSON.parse(opts.body);
      seen.push(body.agentId);
      return Response.json({ agentId: body.agentId, provider: 'commandcode', content: '{"brief":"ok"}', tokens: 10 });
    };
    try {
      await runPreTurnCouncil(state, 'rest quietly by the hearth');
      assert.ok(seen.includes('intent'));
      assert.ok(!seen.includes('spatial_stage_director'), 'economy preset should shed spatial_stage_director');
      assert.ok(!seen.includes('world_pacing'), 'economy preset should shed world_pacing');
      assert.ok(!seen.includes('scene_director'), 'economy preset should shed stage-2 scene_director');
    } finally {
      globalThis.fetch = origFetch;
      setAgentCouncilPrefs({ preset: 'full' });
    }
  });

  test('Wave 2: Obsidian Realm-Map.canvas export & Book Studio printable HTML work cleanly', () => {
    const state = base();
    const canvas = buildObsidianCanvasJson(state.worldGraph, state.currentLocation);
    assert.ok(canvas.nodes.length >= 2);
    assert.ok(canvas.nodes.some(n => n.color === '3'), 'current location highlighted in gold');
    assert.ok(canvas.nodes.some(n => n.color === '5'), 'Helios-9 highlighted in cyan');

    const zip = exportMarkdownBinderZip(state);
    const parsed = parseZipArchive(zip.bytes);
    assert.ok(parsed.some(f => f.name === 'Canvas/Realm-Map.canvas'), 'ZIP includes Canvas/Realm-Map.canvas');

    const html = buildPrintableChronicleHtml({
      ...state,
      character: { ...state.character, name: "Kael's <script>alert(1)</script>" },
      history: [
        { type: 'day_break', day: 1 },
        { type: 'narration', text: 'Rain taps the copper awning.' },
      ],
    });
    assert.match(html, /@page/);
    assert.match(html, /stat-strip/);
    assert.ok(!html.includes('<script>alert(1)</script>'), 'XSS script tag must be escaped');
  });

  test('Wave 2: shop potion healing math, equippable magic gear & spell-kill combat victory settlement', () => {
    const potion = buildPurchasedItem({ name: 'Healing Potion', type: 'potion', effect: 'Restore 2d4+2 HP', price: 50 });
    assert.equal(potion.stats.healing, 7, '2d4+2 average should heal 7 HP, not 2');

    const magicSword = buildPurchasedItem({ name: 'Flamebrand Longsword', type: 'magic', price: 200 });
    assert.equal(magicSword.type, 'weapon');
    assert.equal(magicSword.slot, 'mainhand');

    const state = base();
    state.character = { ...state.character, class: 'Mage', stats: { str: 10, dex: 12, con: 12, int: 16, wis: 12, cha: 10 } };
    state.knownSpells = [{ name: 'Magic Missile', level: 1, prepared: true }];
    state.spellSlots = { level1: { max: 2, used: 0 } };
    state.combat = {
      active: true,
      round: 1,
      enemies: [{ id: 'e1', name: 'Goblin Scout', hp: 1, maxHp: 7, ac: 12, cr: 0.25, xp: 50, defeated: false }],
    };
    const res = buildSpellPreEvents(state, 'Magic Missile', 1, { castSpell, canCastSpell });
    assert.equal(res.ok, true);
    assert.ok(res.preEvents.some(e => e.type === 'END_COMBAT'), 'spell kill must settle and end combat');
  });
}
