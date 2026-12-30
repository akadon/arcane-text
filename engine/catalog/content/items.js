const PREFIXES = [
  'Ashen', 'Dawnlit', 'Drowned', 'Feybound', 'Gilded', 'Grave', 'Hollow', 'Iron',
  'Moon', 'Rose', 'Salt', 'Serpent', 'Storm', 'Thorn', 'Void', 'Wild',
];

const RARITIES = ['common', 'uncommon', 'rare', 'very rare', 'legendary'];
const RARITY_VALUE = { common: 100, uncommon: 400, rare: 4000, 'very rare': 40000, legendary: 200000 };

const CATEGORIES = [
  {
    key: 'weapon', label: 'Weapon', baseType: 'weapon', type: 'weapon', slot: 'mainhand',
    bases: ['Longsword', 'Dagger', 'Battleaxe', 'Greatsword'], tags: ['weapon', 'martial'],
    effects: ['+1 to attack and damage', 'deal an extra 1d6 {element} damage', 'criticals on a 19-20', 'returns to the wielder’s hand'],
  },
  {
    key: 'armor', label: 'Armor', baseType: 'armor', type: 'armor', slot: 'chest',
    bases: ['Chain Shirt', 'Breastplate', 'Leather Armor', 'Plate Armor'], tags: ['armor', 'defense'],
    effects: ['+1 AC while worn', 'resistance to {element} damage', 'advantage on saves against {condition}', 'silent movement'],
  },
  {
    key: 'shield', label: 'Shield', baseType: 'shield', type: 'armor', slot: 'offhand',
    bases: ['Round Shield', 'Tower Shield', 'Buckler', 'Kite Shield'], tags: ['shield', 'defense'],
    effects: ['+1 AC while wielded', 'halve damage from one hit per rest', 'reflect a failed {element} attack', 'shelter an ally'],
  },
  {
    key: 'ring', label: 'Ring', baseType: 'ring', type: 'misc', slot: 'ring',
    bases: ['Ring', 'Signet Ring', 'Band', 'Loop'], tags: ['ring', 'jewelry'],
    effects: ['+1 to saving throws', '+2 to {skill} checks', 'resistance to {element}', 'one spell charge at dawn'],
  },
  {
    key: 'amulet', label: 'Amulet', baseType: 'amulet', type: 'misc', slot: 'neck',
    bases: ['Amulet', 'Pendant', 'Talisman', 'Locket'], tags: ['amulet', 'jewelry'],
    effects: ['+2 to {ability} while worn', 'sense {creature} nearby', 'one reroll per long rest', 'ward against {condition}'],
  },
  {
    key: 'cloak', label: 'Cloak', baseType: 'cloak', type: 'misc', slot: 'cloak',
    bases: ['Cloak', 'Mantle', 'Shawl', 'Cape'], tags: ['cloak', 'wearable'],
    effects: ['+2 to Stealth', 'blend into shadows', 'resistance to cold', 'once per day become unseen'],
  },
  {
    key: 'boots', label: 'Boots', baseType: 'boots', type: 'misc', slot: 'feet',
    bases: ['Boots', 'Slippers', 'Treads', 'Greaves'], tags: ['boots', 'wearable'],
    effects: ['+10 feet of movement', 'ignore difficult terrain', 'silent steps', 'once per rest leap 15 feet'],
  },
  {
    key: 'gloves', label: 'Gloves', baseType: 'gloves', type: 'misc', slot: 'hands',
    bases: ['Gloves', 'Gauntlets', 'Bracers', 'Wraps'], tags: ['gloves', 'wearable'],
    effects: ['+2 to Sleight of Hand', 'climb without tools', 'deal +1 damage with unarmed strikes', 'catch a missile once per rest'],
  },
  {
    key: 'belt', label: 'Belt', baseType: 'belt', type: 'misc', slot: 'waist',
    bases: ['Belt', 'Sash', 'Girdle', 'Harness'], tags: ['belt', 'wearable'],
    effects: ['+2 Strength while worn', 'carry twice the weight', 'resistance to poison', 'one potion stays fresh'],
  },
  {
    key: 'helm', label: 'Helm', baseType: 'helm', type: 'misc', slot: 'head',
    bases: ['Helm', 'Circlet', 'Hood', 'Crown'], tags: ['helm', 'wearable'],
    effects: ['+2 to Perception', 'darkvision 60 feet', 'advantage against being surprised', 'hear whispers through walls'],
  },
  {
    key: 'wand', label: 'Wand', baseType: 'wand', type: 'misc', slot: 'mainhand',
    bases: ['Wand', 'Rod', 'Scepter', 'Focus'], tags: ['wand', 'arcane'],
    effects: ['cast {spell} for 1 charge', '3 charges, recharges at dawn', '+1 spell attack', 'detect magic at will'],
  },
  {
    key: 'staff', label: 'Staff', baseType: 'staff', type: 'misc', slot: 'mainhand',
    bases: ['Staff', 'Quarterstaff', 'Cane', 'Walking Stick'], tags: ['staff', 'arcane'],
    effects: ['cast {spell} for 1 charge', '5 charges, recharges at dawn', '+1 spell save DC', 'shelter behind a ward'],
  },
  {
    key: 'potion', label: 'Potion', baseType: 'potion', type: 'consumable', slot: 'none',
    bases: ['Potion', 'Elixir', 'Tonic', 'Draught'], tags: ['potion', 'consumable'],
    effects: ['restore {healing} hit points', 'grant resistance to {element} for 1 hour', 'remove {condition}', 'gain {buff} for 10 minutes'],
  },
  {
    key: 'scroll', label: 'Scroll', baseType: 'scroll', type: 'consumable', slot: 'none',
    bases: ['Scroll', 'Tablet', 'Glyph', 'Page'], tags: ['scroll', 'consumable'],
    effects: ['cast {spell} once', 'teach {spell} to a caster', 'reveal {secret}', 'ward a doorway'],
  },
  {
    key: 'trinket', label: 'Trinket', baseType: 'trinket', type: 'misc', slot: 'none',
    bases: ['Trinket', 'Charm', 'Token', 'Curio'], tags: ['trinket', 'wondrous'],
    effects: ['sheds light on command', 'warms when {creature} is near', 'holds one memory', 'opens a tiny hidden lock'],
  },
];

const usedNames = new Set();

export const ITEM_CATALOG = CATEGORIES.flatMap((category, categoryIndex) =>
  Array.from({ length: 16 }, (_, variantIndex) => {
    const baseName = category.bases[variantIndex % category.bases.length];
    const prefix = PREFIXES[(categoryIndex + variantIndex * 3) % PREFIXES.length];
    let name = `${prefix} ${baseName}`;
    if (usedNames.has(name)) name = `${name} (${category.label})`;
    usedNames.add(name);
    const rarity = RARITIES[(categoryIndex + variantIndex) % RARITIES.length];
    const tags = [category.key, ...category.tags];
    if (variantIndex % 4 === 0) tags.push('holy');
    if (variantIndex % 5 === 0) tags.push('cursed');
    if (category.key === 'potion') tags.push('healing');
    if (category.key === 'armor' || category.key === 'shield') tags.push('protective');

    return {
      id: `item_${category.key}_${variantIndex + 1}`,
      name,
      baseName,
      category: category.key,
      label: category.label,
      baseType: category.baseType,
      type: category.type,
      slot: category.slot,
      rarity,
      value: RARITY_VALUE[rarity],
      tags,
      requiresAttunement: variantIndex % 3 === 0,
      curseEligible: true,
      description: `A ${rarity} ${baseName.toLowerCase()} once carried by {owner}. Its ${'{material}'} surface holds a ${'{quirk}'}; it remembers {memory}.`,
      effectHints: [category.effects[variantIndex % category.effects.length], category.effects[(variantIndex + 1) % category.effects.length]],
      hooks: [
        `The last owner wants {deed} returned before the item changes hands again.`,
        `A {faction} agent recognizes the maker’s mark and will pay for it.`,
        `The item grows warm when {creature} comes near.`,
      ],
      placeholders: ['{owner}', '{material}', '{quirk}', '{memory}', '{deed}', '{faction}', '{creature}', '{element}', '{skill}', '{ability}', '{spell}', '{healing}', '{condition}', '{buff}'],
      aiPrompt: `Introduce ${name} as a ${rarity} ${category.label.toLowerCase()}. The last owner was {owner}; the material is {material}; it has a noticeable {quirk} and remembers {memory}. Leave one property for discovery.`,
      count: 1,
    };
  })
);

export function getRandomItem({ category, rarity, cursed, holy, random = Math.random } = {}) {
  let pool = ITEM_CATALOG;
  if (category) pool = pool.filter(item => item.category === String(category).toLowerCase());
  if (rarity) pool = pool.filter(item => item.rarity === String(rarity).toLowerCase());
  if (cursed) pool = pool.filter(item => item.tags.includes('cursed'));
  if (holy) pool = pool.filter(item => item.tags.includes('holy'));
  if (pool.length === 0) pool = ITEM_CATALOG;
  return pool[Math.floor(random() * pool.length)];
}

export function searchItems(query = '') {
  const q = String(query).toLowerCase();
  if (!q) return ITEM_CATALOG;
  return ITEM_CATALOG.filter(item =>
    `${item.name} ${item.label} ${item.description} ${item.tags.join(' ')} ${item.effectHints.join(' ')}`.toLowerCase().includes(q)
  );
}
