import { Dice } from '../../../ai/index';

// --- Loot Tables (#5) ---
export const LOOT_TABLES = {
  common: {
    label: 'Common',
    items: [
      { name: 'Iron Dagger', type: 'weapon', slot: 'mainhand', stats: { damage: 4 }, rarity: 'common', description: 'A simple but serviceable blade.' },
      { name: 'Wooden Shield', type: 'armor', slot: 'offhand', stats: { armor: 2 }, rarity: 'common', description: 'Sturdy oak, bound with iron.' },
      { name: 'Healing Salve', type: 'consumable', slot: 'none', stats: { healing: 15 }, rarity: 'common', description: 'A tin of herbal ointment that soothes wounds.' },
      { name: 'Torch', type: 'misc', slot: 'none', stats: {}, rarity: 'common', description: 'A pitch-soaked torch. Burns for about an hour.' },
      { name: 'Rations', type: 'consumable', slot: 'none', stats: { healing: 5 }, rarity: 'common', description: 'Dried meat, hardtack, and a waterskin.' },
      { name: 'Copper Ring', type: 'misc', slot: 'ring', stats: {}, rarity: 'common', description: 'A plain copper band. Worth a few coins.' },
      { name: 'Traveler\'s Cloak', type: 'armor', slot: 'chest', stats: { armor: 1 }, rarity: 'common', description: 'Worn wool, good for keeping off the rain.' },
      { name: 'Throwing Stone', type: 'weapon', slot: 'mainhand', stats: { damage: 2 }, rarity: 'common', description: 'A smooth river stone, good for throwing.' },
    ],
    gold: { min: 2, max: 12 },
  },
  uncommon: {
    label: 'Uncommon',
    items: [
      { name: 'Steel Longsword', type: 'weapon', slot: 'mainhand', stats: { damage: 8 }, rarity: 'uncommon', description: 'Well-balanced steel with a leather-wrapped grip.' },
      { name: 'Reinforced Shield', type: 'armor', slot: 'offhand', stats: { armor: 4 }, rarity: 'uncommon', description: 'Band-laminated oak with a steel boss.' },
      { name: 'Potion of Healing', type: 'consumable', slot: 'none', stats: { healing: 30 }, rarity: 'uncommon', description: 'A glowing red potion in a glass vial.' },
      { name: 'Elven Bow', type: 'weapon', slot: 'mainhand', stats: { damage: 7 }, rarity: 'uncommon', description: 'Curved yew with silver inlay. Whispers when drawn.' },
      { name: 'Ring of Warmth', type: 'misc', slot: 'ring', stats: { armor: 1 }, rarity: 'uncommon', description: 'Keeps the wearer comfortable in cold weather.' },
      { name: 'Cloak of Shadows', type: 'armor', slot: 'chest', stats: { armor: 3 }, rarity: 'uncommon', description: 'Dark grey wool that seems to drink the light.' },
      { name: 'Scroll of Identify', type: 'consumable', slot: 'none', stats: {}, rarity: 'uncommon', description: 'Reveals the true nature of one magical item.' },
      { name: 'Bag of Holding', type: 'misc', slot: 'none', stats: {}, rarity: 'uncommon', description: 'A small pouch that holds far more than it should.' },
    ],
    gold: { min: 10, max: 40 },
  },
  rare: {
    label: 'Rare',
    items: [
      { name: 'Flame-Tongue Blade', type: 'weapon', slot: 'mainhand', stats: { damage: 12 }, rarity: 'rare', description: 'A sword that blazes with fire when commanded.' },
      { name: 'Mithril Chainmail', type: 'armor', slot: 'chest', stats: { armor: 8 }, rarity: 'rare', description: 'Light as silk, hard as dragon scale. Elven make.' },
      { name: 'Potion of Giant Strength', type: 'consumable', slot: 'none', stats: { healing: 0 }, rarity: 'rare', description: 'Sets strength to 21 for one hour.' },
      { name: 'Amulet of Protection', type: 'misc', slot: 'ring', stats: { armor: 3 }, rarity: 'rare', description: 'A silver amulet that wards against harm.' },
      { name: 'Staff of Lightning', type: 'weapon', slot: 'mainhand', stats: { damage: 10 }, rarity: 'rare', description: 'Crackles with stored storm energy.' },
      { name: 'Ring of Invisibility', type: 'misc', slot: 'ring', stats: {}, rarity: 'rare', description: 'Once per day, turn invisible for ten minutes.' },
      { name: 'Boots of Leaping', type: 'armor', slot: 'none', stats: {}, rarity: 'rare', description: 'Triple your jump distance. Land on your feet.' },
    ],
    gold: { min: 50, max: 200 },
  },
  epic: {
    label: 'Epic',
    items: [
      { name: 'Dragonslayer', type: 'weapon', slot: 'mainhand', stats: { damage: 18 }, rarity: 'epic', description: 'Forged in dragonfire. Deals double damage to dragons.' },
      { name: 'Armor of the Ancients', type: 'armor', slot: 'chest', stats: { armor: 12 }, rarity: 'epic', description: 'Plate armor worn by a forgotten hero-king.' },
      { name: 'Potion of Restoration', type: 'consumable', slot: 'none', stats: { healing: 100 }, rarity: 'epic', description: 'Fully restores health and removes all conditions.' },
      { name: 'Crown of Storms', type: 'misc', slot: 'head', stats: { damage: 8 }, rarity: 'epic', description: 'Calls lightning from clear skies. Commands respect.' },
      { name: 'Shadowblade', type: 'weapon', slot: 'mainhand', stats: { damage: 15 }, rarity: 'epic', description: 'A blade of pure darkness. Strikes from any angle.' },
    ],
    gold: { min: 200, max: 800 },
  },
};

export function rollLoot(rarity = 'common', count = 1, random = Math.random) {
  const table = LOOT_TABLES[rarity] || LOOT_TABLES.common;
  const items = [];
  for (let i = 0; i < count; i++) {
    const item = table.items[Math.floor(random() * table.items.length)];
    const rolledGold = Math.floor(table.gold.min + random() * (table.gold.max - table.gold.min));
    const itemId = random !== Math.random
      ? `${item.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${Math.floor(random() * 0x7fffffff).toString(36)}`
      : item.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') + '_' + Date.now().toString(36) + random().toString(36).slice(2, 6);
    items.push({
      ...item,
      id: itemId,
      gold: rolledGold,
    });
  }
  return items;
}

export function getLootRarityForDifficulty(difficulty, crit = false, random = Math.random) {
  const roll = Dice.d100(random).result + (crit ? 30 : 0) + (difficulty === 'Hard' ? 10 : difficulty === 'Easy' ? -10 : 0);
  if (roll >= 95) return 'epic';
  if (roll >= 75) return 'rare';
  if (roll >= 40) return 'uncommon';
  return 'common';
}
