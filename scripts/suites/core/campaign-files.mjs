export async function runCampaignFiles({
  test, assert, WEAPON_MASTERIES, inferWeaponMastery, resolveWeaponMasteryEffect,
  getRaces, getBackgrounds, base, canBrewPotion, brewPotion,
  canScribeScroll, scribeSpellScroll, SRD_52_ATTRIBUTION, pickSeasonalArc, discoverArcClue,
  summarizeSeasonalArcForPrompt, buildOpenWorld, reducer, initialState, Store,
  buildGmControlPanel, exportMarkdownBinderZip, parseZipArchive, buildFoundryExportPayload,
}) {
test('SRD 5.2.1 masteries, species/backgrounds, brewing/scribing, attribution work cleanly', () => {
  assert.equal(Object.keys(WEAPON_MASTERIES).length, 8);
  assert.equal(inferWeaponMastery({ name: 'Longsword', type: 'weapon' })?.id, 'sap');
  assert.equal(inferWeaponMastery({ name: 'Greatsword', type: 'weapon' })?.id, 'graze');
  assert.equal(inferWeaponMastery({ name: 'Twin Daggers', type: 'weapon' })?.id, 'nick');
  assert.equal(inferWeaponMastery({ name: 'Longbow', type: 'weapon' })?.id, 'slow');
  assert.equal(inferWeaponMastery({ name: 'Apprentice Staff', type: 'weapon' })?.id, 'topple');

  const grazeMiss = resolveWeaponMasteryEffect({ name: 'Greatsword', type: 'weapon' }, { hit: false, abilityMod: 3, targetName: 'Goblin' });
  assert.equal(grazeMiss.grazeDamage, 3);
  assert.match(grazeMiss.note, /Graze/);

  const sapHit = resolveWeaponMasteryEffect({ name: 'Longsword', type: 'weapon' }, { hit: true, targetName: 'Bandit' });
  assert.match(sapHit.note, /Disadvantage/);

  assert.ok(getRaces().some(r => r.name === 'Goliath'));
  const bgs = getBackgrounds();
  assert.equal(bgs.find(b => b.id === 'criminal')?.originFeat, 'Alert');
  assert.equal(bgs.find(b => b.id === 'sage')?.originFeat, 'Magic Initiate');

  const townState = { ...base(), currentLocation: 'Aurelia Crossing', locationEnvironment: 'town', resources: { gold: 50 } };
  assert.equal(canBrewPotion(townState, 'healing').ok, true);
  assert.equal(brewPotion('healing').item.name, 'Potion of Healing');
  assert.equal(canScribeScroll(townState, { name: 'Fire Bolt', level: 0 }).ok, true);
  assert.equal(scribeSpellScroll({ name: 'Fire Bolt', level: 0 }).item.name, 'Scroll of Fire Bolt');
  assert.match(SRD_52_ATTRIBUTION, /CC-BY-4\.0/);
});

test('Seasonal arcs, GM Control Panel, Obsidian Markdown ZIP, and Foundry VTT JSON work cleanly', () => {
  const arcA = pickSeasonalArc(1337);
  const arcB = pickSeasonalArc(1337);
  assert.deepEqual(arcA, arcB);
  assert.equal(arcA.competingFactions.length, 3);
  assert.equal(arcA.clues.length, 4);

  const discovered = discoverArcClue(discoverArcClue(arcA, arcA.clues[0].id), arcA.clues[1].id);
  assert.equal(discovered.phase, 2);
  assert.ok(summarizeSeasonalArcForPrompt(discovered).length < 280);

  const world = buildOpenWorld(4242);
  assert.ok(world.seasonalArc?.title);

  let s = reducer(initialState, {
    type: 'START_GAME',
    payload: {
      roleMode: 'gm',
      combatStyle: 'story',
      openWorldSeed: 4242,
      character: { name: 'Mira', race: 'Kitsune', class: 'Mage', hp: 16, maxHp: 16, stats: { str: 8, dex: 14, con: 10, int: 16, wis: 12, cha: 12 } },
      startingItems: [{ name: 'Longsword', type: 'weapon', slot: 'mainhand' }],
    },
  });
  assert.ok(s.seasonalArc?.id);
  s = reducer(s, { type: 'DISCOVER_ARC_CLUE', payload: s.seasonalArc.clues[0].id });
  assert.equal(s.seasonalArc.clues[0].discovered, true);
  s = reducer(s, { type: 'ADD_NARRATION', payload: { text: 'Lanterns sway above Aurelia Crossing.', speaker: 'gm' } });
  s = { ...s, codex: { ...s.codex, npcs: [...(s.codex?.npcs || []), { name: 'Halden', description: 'Harbor guard.' }] } };
  Store.save('arc_test', 'auto', s);
  const restored = Store.restore(Store.load('arc_test', 'auto'), []);
  assert.equal(restored.seasonalArc.clues[0].discovered, true);

  const panel = buildGmControlPanel(restored);
  assert.equal(panel.location.name, 'Aurelia Crossing');
  assert.ok(panel.npcs.length >= 1);
  assert.ok(panel.hooks.length >= 1);
  assert.ok(panel.quickDcs.some(d => d.dc === 10));
  assert.ok(panel.arc?.title);

  const binder = exportMarkdownBinderZip(restored);
  const entries = parseZipArchive(binder.bytes).map(e => e.name);
  assert.ok(entries.includes('README.md'));
  assert.ok(entries.includes('Hero.md'));
  assert.ok(entries.includes('Session-Log.md'));
  assert.ok(entries.includes('Quests.md'));
  assert.ok(entries.some(n => n.startsWith('NPCs/')));
  assert.ok(entries.some(n => n.startsWith('Locations/')));

  const foundry = buildFoundryExportPayload(restored);
  assert.equal(foundry.json.system, 'dnd5e');
  assert.ok(foundry.json.actors.length >= 2);
  assert.ok(foundry.json.journal.length >= 2);
});

}
