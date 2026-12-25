export async function runRules({
  test, base, reducer, assert, buildEncounter,
  BESTIARY, Store, initialState, clone, getImageSettings,
  generateCharacterPortraitPrompt, buildSystemPrompt, rollStoryMutation, generateShop, getBuyPrice,
  getSellPrice, hagglePrice, isStallingChoice, isNearDuplicateChoice, buildActionChoices,
  fallbackActionChoices,
}) {
test('heavy armor sets base AC and caps DEX', () => {
  let s = base();
  const plate = { id: 'plate', name: 'Plate Armor', type: 'armor', slot: 'chest', armorType: 'heavy', stats: { armor: 18 }, identified: true };
  s = { ...s, inventory: [plate] };
  s = reducer(s, { type: 'EQUIP_ITEM', payload: { slot: 'chest', itemId: 'plate' } });
  assert.equal(s.armorClass, 18);
});

test('shield adds +2, not its legacy stat', () => {
  let s = base();
  const shield = { id: 'shield', name: 'Wooden Shield', type: 'armor', slot: 'offhand', stats: { armor: 5 }, identified: true };
  s = { ...s, inventory: [shield] };
  s = reducer(s, { type: 'EQUIP_ITEM', payload: { slot: 'offhand', itemId: 'shield' } });
  assert.equal(s.armorClass, 15);
});

test('equipping preserves Mage Armor set-base buff', () => {
  let s = base();
  s = reducer(s, { type: 'ADD_BUFF', payload: { id: 'mage', name: 'Mage Armor', ac: 0, acMode: 'set', base: 13, rounds: 10 } });
  assert.equal(s.armorClass, 16);
  const shield = { id: 'shield', name: 'Shield', type: 'armor', slot: 'offhand', stats: { armor: 2 }, identified: true };
  s = { ...s, inventory: [shield] };
  s = reducer(s, { type: 'EQUIP_ITEM', payload: { slot: 'offhand', itemId: 'shield' } });
  assert.equal(s.armorClass, 18);
});

test('unidentified armor contributes nothing', () => {
  let s = base();
  const plate = { id: 'plate', name: 'Plate Armor', type: 'armor', slot: 'chest', armorType: 'heavy', stats: { armor: 18 }, identified: false };
  s = { ...s, inventory: [plate] };
  s = reducer(s, { type: 'EQUIP_ITEM', payload: { slot: 'chest', itemId: 'plate' } });
  assert.equal(s.armorClass, 13);
});

test('remove item clears equipment and attunement', () => {
  let s = base();
  s = { ...s, equipment: { chest: { id: 'plate', name: 'Plate', armorType: 'heavy', stats: { armor: 18 }, identified: true, requiresAttunement: true } }, attunedItems: ['plate'] };
  s = reducer(s, { type: 'REMOVE_ITEM', payload: 'plate' });
  assert.deepEqual(s.equipment, {});
  assert.deepEqual(s.attunedItems, []);
});

test('XP uses class hit die, proficiency and hit dice', () => {
  let s = base();
  s = { ...s, character: { ...s.character, class: 'Mage', maxHp: 100, hp: 100, stats: { ...s.character.stats, con: 10 } }, level: 1, xp: 0, proficiencyBonus: 2, hitDiceMax: 1, hitDiceCurrent: 1 };
  s = reducer(s, { type: 'ADD_XP', payload: 250 });
  assert.equal(s.level, 2);
  assert.equal(s.xp, 150);
  assert.equal(s.hitDiceMax, 2);
  assert.equal(s.character.maxHp, 104);
  s = reducer(s, { type: 'ADD_XP', payload: 1000 });
  assert.equal(s.level, 5);
  assert.equal(s.proficiencyBonus, 3);
  assert.equal(s.hitDiceMax, 5);
  assert.equal(s.character.hp, s.character.maxHp);
});

test('death saves clear when healed; damage to 0 destabilizes', () => {
  let s = base();
  s = { ...s, character: { ...s.character, hp: 5 }, deathSaves: { successes: 0, failures: 0, stable: true } };
  s = reducer(s, { type: 'DAMAGE_CHARACTER', payload: { amount: 9 } });
  assert.equal(s.character.hp, 0);
  assert.equal(s.deathSaves.stable, false);
  s = reducer(s, { type: 'UPDATE_CHARACTER', payload: { hp: 5 } });
  assert.deepEqual(s.deathSaves, { successes: 0, failures: 0, stable: false });
});

test('day and calendar each advance once', () => {
  let s = base();
  s = reducer(s, { type: 'INCREMENT_DAY' });
  assert.equal(s.day, 2);
  assert.equal(s.calendar.day, 1);
  s = reducer(s, { type: 'ADVANCE_CALENDAR', payload: 1 });
  assert.equal(s.calendar.day, 2);
});

test('progress tracks auto-create and update', () => {
  let s = base();
  s = reducer(s, { type: 'ADD_PROGRESS_TRACK', payload: { id: 'ritual', name: 'Ritual', max: 4 } });
  s = reducer(s, { type: 'UPDATE_PROGRESS_TRACK', payload: { id: 'ritual', progress: 2 } });
  assert.equal(s.progressTracks[0].progress, 2);
});

test('lore text persists and completes', () => {
  let s = base();
  s = reducer(s, { type: 'ADD_LORE_FRAGMENT', payload: { id: 'x', theme: 'test', pieces: 2, text: 'first' } });
  s = reducer(s, { type: 'REVEAL_LORE_PIECE', payload: { id: 'x', text: 'first' } });
  assert.equal(s.loreFragments[0].text, 'first');
  s = reducer(s, { type: 'REVEAL_LORE_PIECE', payload: { id: 'x', text: 'second' } });
  assert.equal(s.loreFragments[0].discovered, true);
});

test('encounters use real bestiary attack stats', () => {
  let checked = 0;
  for (let i = 0; i < 40; i++) {
    for (const enemy of buildEncounter(5, 'forest').enemies) {
      const baseMonster = Object.values(BESTIARY).find(b => b.name === enemy.name);
      if (!baseMonster?.attacks?.[0]) continue;
      assert.equal(enemy.attackBonus, baseMonster.attacks[0].hit, `${enemy.name} attack`);
      assert.equal(enemy.damage, baseMonster.attacks[0].damage, `${enemy.name} damage`);
      checked++;
    }
  }
  assert.ok(checked > 0);
});

test('corrupt save bucket is never overwritten', () => {
  const key = Store.key('CorruptTest');
  localStorage.setItem(key, '{not valid json');
  assert.throws(() => Store.save('CorruptTest', 'auto', initialState));
  assert.equal(localStorage.getItem(key), '{not valid json');
});

test('save packs mood, currency and recap', () => {
  const state = { ...clone(initialState), username: 'PackTest', history: [{ type: 'narration', text: 'x' }], narrativeMood: 'mysterious', currencyName: 'crowns', sessionRecap: 'recap' };
  Store.save('PackTest', 'auto', state);
  const loaded = Store.load('PackTest', 'auto');
  assert.equal(loaded.narrativeMood, 'mysterious');
  assert.equal(loaded.currencyName, 'crowns');
  assert.equal(loaded.sessionRecap, 'recap');
});

test('automatic illustrations are on by default and portrait prompts include the character', () => {
  localStorage.removeItem('at_auto_illustrate');
  assert.equal(getImageSettings().autoIllustrate, true);
  localStorage.setItem('at_auto_illustrate', '0');
  assert.equal(getImageSettings().autoIllustrate, false);
  localStorage.removeItem('at_auto_illustrate');
  const prompt = generateCharacterPortraitPrompt({ name: 'Mira', race: 'Elf', class: 'Mage', sex: 'Female' });
  assert.match(prompt, /full body character portrait/i);
  assert.match(prompt, /Mira/);
  assert.match(prompt, /Elf Mage/i);
});

test('system prompt allows consensual adult content and forbids abuse', () => {
  const prompt = buildSystemPrompt(
    { title: 'Test', startPrompt: 'A test chronicle.' },
    { name: 'Mira', race: 'Elf', class: 'Mage', sex: 'Female', stats: {} },
    { ...base(), storyShift: { kind: 'pivot', text: 'The page turns.' } },
  );
  assert.match(prompt, /ADULT CONTENT — 18\+/);
  assert.match(prompt, /Explicit consensual sexual content is allowed/);
  assert.match(prompt, /Never depict minors/);
  assert.match(prompt, /UNPREDICTABLE CHRONICLE/);
  assert.match(prompt, /chronicle has shifted: The page turns/);
});

test('mid-story pivots, setbacks and twists roll independently', () => {
  const state = {
    ...base(),
    story: { id: 'a', title: 'A', startPrompt: 'A' },
    sceneType: 'exploration',
    quests: { active: [{ id: 'q1', title: 'Find the reliquary' }], completed: [], failed: [] },
    resources: { gold: 40, rations: 3 },
  };
  const pivot = rollStoryMutation(state, () => 0.01);
  assert.equal(pivot.kind, 'pivot');
  assert.ok(pivot.story);
  const setback = rollStoryMutation(state, () => 0.1);
  assert.equal(setback.kind, 'setback');
  assert.equal(setback.failedQuest.title, 'Find the reliquary');
  assert.ok(setback.goldLoss > 0);
  assert.ok(setback.hpLoss > 0);
  const twist = rollStoryMutation(state, () => 0.2);
  assert.equal(twist.kind, 'twist');
  assert.equal(rollStoryMutation(state, () => 0.9), null);
});

test('shop pricing and haggling are coherent', () => {
  const shop = generateShop('Thornwall Market', 'blacksmith');
  const item = shop.items.find(i => i.damage) || shop.items[0];
  const buy = getBuyPrice(item.key, shop, 2);
  const sell = getSellPrice(item.key);
  assert.ok(buy > 0);
  assert.ok(sell > 0);
  const realRandom = Math.random;
  Math.random = () => 0.99;
  const haggled = hagglePrice(100, 0);
  Math.random = realRandom;
  assert.equal(haggled.success, true);
  assert.ok(haggled.finalPrice < 100);
});

test('action choices reject stalling, near-duplicates, and multi-turn loops', () => {
  assert.equal(isStallingChoice('Look around closely'), true);
  assert.equal(isStallingChoice('Wait and reconsider'), true);
  assert.equal(isStallingChoice('Study the signs around Blackwater Pier'), true);
  assert.equal(isStallingChoice('Move carefully through the market'), true);
  assert.equal(isStallingChoice('Read the nearest person’s intent'), true);
  assert.equal(isStallingChoice('Ask a direct question about what is happening'), true);
  assert.equal(isStallingChoice('Search for something out of place'), true);
  assert.equal(isStallingChoice('Search the reeds for the missing oar'), false);
  assert.equal(isStallingChoice('Breach the gate and press onward'), false);
  assert.equal(
    isNearDuplicateChoice('Ask the ferryman about the drowned bell', 'Question the ferryman regarding the drowned bell'),
    true,
  );
  assert.equal(
    isNearDuplicateChoice('Ask the ferryman about the drowned bell', 'Search the reeds for the missing oar'),
    false,
  );

  const state = {
    ...base(),
    currentLocation: 'Blackwater Pier',
    history: [
      { type: 'action', text: 'question the ferryman about the bell [d20: 14]' },
      { type: 'narration', text: 'The ferryman spits into the river and points toward the reed bank.' },
    ],
    actionChoices: [
      { label: 'Slip onto the moored boat', command: 'slip onto the moored boat without being seen', check: 'stealth' },
    ],
    recentChoiceHistory: [
      { label: 'Inspect the cracked lantern', command: 'inspect the cracked lantern on the post' },
    ],
    quests: { active: [{ title: 'Find the Drowned Bell' }], completed: [], failed: [] },
  };

  const built = buildActionChoices([
    { label: 'Look around', command: 'look around', check: 'perception' },
    { label: 'Ask the ferryman about the bell', command: 'ask the ferryman about the bell', check: 'insight' },
    { label: 'Inspect the cracked lantern', command: 'inspect the cracked lantern', check: 'investigation' },
  ], state, 'Rain lashes Blackwater Pier.');

  assert.equal(built.length, 3);
  const checks = new Set(built.map(c => c.check));
  assert.equal(checks.size, 3);
  for (const choice of built) {
    assert.equal(isStallingChoice(choice.command), false);
    assert.equal(isNearDuplicateChoice(choice.command, 'question the ferryman about the bell'), false);
    assert.equal(isNearDuplicateChoice(choice.command, 'inspect the cracked lantern on the post'), false);
  }

  const rejected = buildActionChoices([
    { label: 'Look more closely at the scene', command: 'look more closely at the scene', check: 'perception' },
    { label: 'Study the signs around Blackwater Pier', command: 'study the signs around Blackwater Pier', check: 'investigation' },
    { label: 'Move carefully through Blackwater Pier', command: 'move carefully through Blackwater Pier', check: 'stealth' },
    { label: 'Reconsider what you were told', command: 'reconsider what you were told', check: 'insight' },
  ], state, 'Rain lashes Blackwater Pier.');
  assert.equal(rejected.length, 3);
  assert.equal(new Set(rejected.map(choice => choice.check)).size, 3);
  for (const choice of rejected) {
    assert.equal(isStallingChoice(choice.label), false);
    assert.equal(isStallingChoice(choice.command), false);
  }

  let previous = built;
  for (let turn = 0; turn < 3; turn += 1) {
    const next = fallbackActionChoices({ ...state, turn: state.turn + turn + 1 }, 'Rain lashes Blackwater Pier.', previous);
    assert.equal(next.length, 3);
    assert.equal(new Set(next.map(choice => choice.check)).size, 3);
    for (const choice of next) {
      assert.equal(isStallingChoice(choice.command), false);
      for (const old of previous) {
        assert.equal(isNearDuplicateChoice(choice.command, old.command), false);
      }
    }
    previous = next;
  }
});

}
