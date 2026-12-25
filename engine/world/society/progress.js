// --- Crafting Recipes (#20) ---
export const CRAFTING_RECIPES = [
  { name: 'Healing Salve', requires: ['herb'], produces: { name: 'Healing Salve', type: 'consumable', slot: 'none', stats: { healing: 15 }, rarity: 'common', description: 'Crushed herbs in animal fat.' } },
  { name: 'Poison Coating', requires: ['venom gland', 'herb'], produces: { name: 'Poison Coating', type: 'consumable', slot: 'none', stats: { damage: 5 }, rarity: 'uncommon', description: 'Adds poison damage to your next weapon attack.' } },
  { name: 'Fire Bomb', requires: ['oil', 'cloth'], produces: { name: 'Fire Bomb', type: 'consumable', slot: 'none', stats: { damage: 12 }, rarity: 'uncommon', description: 'A clay flask of flammable oil. Explodes on impact.' } },
  { name: 'Bone Armor', requires: ['bone', 'leather'], produces: { name: 'Bone Armor', type: 'armor', slot: 'chest', stats: { armor: 5 }, rarity: 'uncommon', description: 'Lashed together from creature bones and hide.' } },
  { name: 'Antitoxin', requires: ['herb', 'herb'], produces: { name: 'Antitoxin', type: 'consumable', slot: 'none', stats: {}, rarity: 'common', description: 'Neutralizes most poisons. Removes poisoned condition.' } },
  { name: 'Torch Bomb', requires: ['oil', 'cloth', 'bone'], produces: { name: 'Torch Bomb', type: 'consumable', slot: 'none', stats: { damage: 8 }, rarity: 'common', description: 'A burst of blinding light and fire.' } },
];

export function getCraftableRecipes(materials) {
  const matNames = materials.map(m => m.name.toLowerCase());
  return CRAFTING_RECIPES.filter(recipe =>
    recipe.requires.every(r => matNames.some(m => m.includes(r)))
  );
}

// --- Achievements (#26) ---
export const ACHIEVEMENTS = {
  first_blood: { id: 'first_blood', name: 'First Blood', description: 'Win your first combat encounter.' },
  diplomat: { id: 'diplomat', name: 'Diplomat', description: 'Resolve 5 encounters through dialogue.' },
  explorer: { id: 'explorer', name: 'Pathfinder', description: 'Discover 10 locations.' },
  wealthy: { id: 'wealthy', name: 'Fortune\'s Favor', description: 'Accumulate 500 gold.' },
  champion: { id: 'champion', name: 'Champion', description: 'Reach level 5.' },
  legend: { id: 'legend', name: 'Living Legend', description: 'Reach level 10.' },
  survivor: { id: 'survivor', name: 'Cheat Death', description: 'Survive a near-death experience.' },
  crafter: { id: 'crafter', name: 'Artisan', description: 'Craft 5 items.' },
  collector: { id: 'collector', name: 'Curator', description: 'Collect 20 unique items.' },
  beastmaster: { id: 'beastmaster', name: 'Beastmaster', description: 'Defeat 10 different creature types.' },
  lorekeeper: { id: 'lorekeeper', name: 'Lorekeeper', description: 'Fill 20 codex entries.' },
  savior: { id: 'savior', name: 'Savior', description: 'Complete 5 quests.' },
  wanderer: { id: 'wanderer', name: 'Wanderer', description: 'Visit 5 distinct regions.' },
  shadow: { id: 'shadow', name: 'Shadow Walker', description: 'Succeed at 10 stealth attempts.' },
  silver_tongue: { id: 'silver_tongue', name: 'Silver Tongue', description: 'Succeed at 10 persuasion checks.' },
};

// --- Progress Track Helpers (#16) ---
export function createProgressTrack(name, type, max = 10) {
  return {
    id: name.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
    name,
    type,
    progress: 0,
    max,
  };
}

// --- Hint System (#7) ---
export function generateHints(sceneState, random = Math.random) {
  const { sceneType, currentLocation, quests, inventory, flags, companions } = sceneState;
  const hints = [];

  // Tier 1: gentle nudges
  const tier1 = [];
  if (sceneType === 'exploration') {
    tier1.push('Look around carefully — there may be something you missed.');
    tier1.push('Try examining specific objects or features of the environment.');
    tier1.push('Check your inventory — you might have something useful here.');
  } else if (sceneType === 'combat') {
    tier1.push('Consider your positioning and whether you have any advantages.');
    tier1.push('Sometimes a tactical retreat is wiser than pressing forward.');
    tier1.push('Check if you have items that could turn the tide.');
  } else if (sceneType === 'dialogue') {
    tier1.push('People respond to different approaches — try charm, logic, or force.');
    tier1.push('Pay attention to what the NPC wants, not just what they say.');
    tier1.push('You can ask about specific topics they might know about.');
  } else {
    tier1.push('This is a good time to rest, craft, or plan your next move.');
    tier1.push('Talk to your companions — they may have insights.');
  }

  // Tier 2: more explicit
  const tier2 = [];
  if (quests.active.length > 0) {
    tier2.push(`Your active quest "${quests.active[0].title}" may have clues nearby.`);
  }
  if (inventory.length > 0) {
    const usable = inventory.find(i => i.type === 'consumable');
    if (usable) tier2.push(`You have a ${usable.name} — consider using it.`);
  }
  tier2.push(`You are at ${currentLocation}. Think about what might be found here.`);

  // Tier 3: near-solution
  const tier3 = [];
  if (flags.scene_frame) {
    tier3.push(`You framed this scene as: "${flags.scene_frame}". What would move that story forward?`);
  }
  if (companions.length > 0) {
    tier3.push(`${companions[0].name} might have advice — try asking them directly.`);
  }
  tier3.push('If you are truly stuck, try changing locations or waiting for time to pass.');

  hints.push({ tier: 1, text: tier1[Math.floor(random() * tier1.length)] });
  if (tier2.length > 0) hints.push({ tier: 2, text: tier2[Math.floor(random() * tier2.length)] });
  hints.push({ tier: 3, text: tier3[Math.floor(random() * tier3.length)] });

  return hints;
}
