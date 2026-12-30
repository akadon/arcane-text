export const RARITY_ORDER = ['common', 'uncommon', 'rare', 'very rare', 'legendary'];

export const RARITIES = {
  common: { label: 'Common', value: 100, weight: 46, affixes: 0, curseChance: 0.04, attuneChance: 0.05 },
  uncommon: { label: 'Uncommon', value: 400, weight: 30, affixes: 1, curseChance: 0.1, attuneChance: 0.35 },
  rare: { label: 'Rare', value: 4000, weight: 16, affixes: 2, curseChance: 0.18, attuneChance: 0.6 },
  'very rare': { label: 'Very Rare', value: 40000, weight: 6, affixes: 2, curseChance: 0.24, attuneChance: 0.8 },
  legendary: { label: 'Legendary', value: 200000, weight: 2, affixes: 3, curseChance: 0.3, attuneChance: 1 },
};



export const BASES = {
  weapon: [
    { id: 'dagger', name: 'Dagger', damageDie: '1d4', damageType: 'piercing', value: 2, tags: ['light', 'finesse'] },
    { id: 'shortsword', name: 'Shortsword', damageDie: '1d6', damageType: 'piercing', value: 10, tags: ['light', 'finesse'] },
    { id: 'longsword', name: 'Longsword', damageDie: '1d8', damageType: 'slashing', value: 15, tags: ['versatile'] },
    { id: 'greatsword', name: 'Greatsword', damageDie: '2d6', damageType: 'slashing', value: 50, tags: ['heavy', 'two-handed'] },
    { id: 'battleaxe', name: 'Battleaxe', damageDie: '1d8', damageType: 'slashing', value: 10, tags: ['versatile'] },
    { id: 'warhammer', name: 'Warhammer', damageDie: '1d8', damageType: 'bludgeoning', value: 15, tags: ['versatile'] },
    { id: 'rapier', name: 'Rapier', damageDie: '1d8', damageType: 'piercing', value: 25, tags: ['finesse'] },
    { id: 'mace', name: 'Mace', damageDie: '1d6', damageType: 'bludgeoning', value: 5, tags: [] },
    { id: 'staff', name: 'Quarterstaff', damageDie: '1d6', damageType: 'bludgeoning', value: 1, tags: ['versatile'] },
    { id: 'longbow', name: 'Longbow', damageDie: '1d8', damageType: 'piercing', value: 50, tags: ['ranged', 'two-handed'] },
    { id: 'crossbow', name: 'Heavy Crossbow', damageDie: '1d10', damageType: 'piercing', value: 50, tags: ['ranged', 'heavy', 'two-handed'] },
  ],
  armor: [
    { id: 'leather', name: 'Leather Armor', armorBase: 11, armorType: 'light', value: 10 },
    { id: 'studded', name: 'Studded Leather', armorBase: 12, armorType: 'light', value: 45 },
    { id: 'chain_shirt', name: 'Chain Shirt', armorBase: 13, armorType: 'medium', value: 50 },
    { id: 'breastplate', name: 'Breastplate', armorBase: 14, armorType: 'medium', value: 400 },
    { id: 'half_plate', name: 'Half Plate', armorBase: 15, armorType: 'medium', value: 750 },
    { id: 'plate', name: 'Plate Armor', armorBase: 18, armorType: 'heavy', value: 1500 },
  ],
  shield: [{ id: 'shield', name: 'Shield', armor: 2, value: 10 }],
  ring: [
    { id: 'ring', name: 'Ring', value: 5, attune: true },
    { id: 'signet', name: 'Signet Ring', value: 5, attune: true },
  ],
  amulet: [
    { id: 'amulet', name: 'Amulet', value: 5, attune: true },
    { id: 'pendant', name: 'Pendant', value: 5, attune: true },
  ],
  cloak: [
    { id: 'cloak', name: 'Cloak', value: 5, attune: true },
    { id: 'mantle', name: 'Mantle', value: 5, attune: true },
  ],
  boots: [
    { id: 'boots', name: 'Boots', value: 2, attune: true },
    { id: 'slippers', name: 'Slippers', value: 2, attune: true },
  ],
  gloves: [
    { id: 'gloves', name: 'Gloves', value: 2, attune: true },
    { id: 'gauntlets', name: 'Gauntlets', value: 2, attune: true },
  ],
  belt: [{ id: 'belt', name: 'Belt', value: 2, attune: true }],
  helm: [
    { id: 'helm', name: 'Helm', value: 2, attune: true },
    { id: 'circlet', name: 'Circlet', value: 2, attune: true },
  ],
  wand: [{ id: 'wand', name: 'Wand', value: 10, attune: true, charged: true }],
  staff: [{ id: 'magic_staff', name: 'Staff', value: 5, attune: true, charged: true }],
  potion: [{ id: 'potion', name: 'Potion', value: 25, consumable: true }],
  scroll: [{ id: 'scroll', name: 'Spell Scroll', value: 25, consumable: true }],
  trinket: [
    { id: 'trinket', name: 'Trinket', value: 1 },
    { id: 'charm', name: 'Charm', value: 1 },
    { id: 'token', name: 'Token', value: 1 },
  ],
};

export const TYPE_SLOTS = {
  weapon: 'mainhand', shield: 'offhand', armor: 'chest', ring: 'ring', amulet: 'neck',
  cloak: 'cloak', boots: 'feet', gloves: 'hands', belt: 'waist', helm: 'head',
  wand: 'mainhand', staff: 'mainhand', potion: 'none', scroll: 'none', trinket: 'none',
};

export const CONTAINERS = {
  potion: ['a stoppered glass vial', 'a clay flask sealed with wax', 'a dented iron hip flask', 'a corked green bottle', 'a small ceramic jar'],
  scroll: ['a rolled parchment in a leather case', 'a folded sheet of stiff paper', 'a clay tablet wrapped in cloth', 'a sealed scroll tube'],
  weapon: ['a blade wrapped in oilcloth', 'a long bundle of stained canvas', 'a weapon in a plain leather scabbard'],
  armor: ['a bundle of padded cloth', 'an oil-darkened leather parcel', 'a strapped wooden crate'],
  shield: ['a round bundle wrapped in hide', 'a shield covered by a travel cloth'],
  ring: ['a small velvet pouch', 'a knotted leather pouch', 'a tiny wooden box'],
  amulet: ['a small velvet pouch', 'a cloth-wrapped bundle', 'a hinged wooden case'],
  cloak: ['a folded bundle of heavy cloth', 'a cloth-wrapped parcel'],
  boots: ['a pair of cloth-wrapped boots', 'a tied leather bundle'],
  gloves: ['a small cloth bundle', 'a pair of wrapped gloves'],
  belt: ['a coiled leather belt', 'a cloth-wrapped strap'],
  helm: ['a cloth-wrapped helmet shape', 'a padded bundle'],
  wand: ['a cloth-wrapped rod', 'a slim wooden case', 'a bundle of oiled linen'],
  staff: ['a long cloth-wrapped staff', 'a walking stick with a covered tip'],
  trinket: ['a small drawstring pouch', 'a cloth-wrapped curio', 'a tiny wooden box'],
};

export const APPEARANCE_COLORS = ['amber', 'pale green', 'clear', 'black', 'silver', 'rust-red', 'milky white', 'deep blue', 'dull gold', 'ash grey'];
export const APPEARANCE_SMELLS = ['sharp and chemical', 'faintly sweet', 'metallic', 'of old leather', 'of dust and incense', 'of wet stone'];
export const APPEARANCE_MARKS = ['a hairline crack in the seal', 'a faded maker’s mark', 'a scratched-out sigil', 'a scrap of blank label', 'a knot of old twine', 'a smear of dark wax'];


export const PREFIXES = [
  { word: 'Ember', tags: ['fire'], damageType: 'fire' },
  { word: 'Cinder', tags: ['fire'], damageType: 'fire' },
  { word: 'Frost', tags: ['ice'], damageType: 'cold' },
  { word: 'Rime', tags: ['ice'], damageType: 'cold' },
  { word: 'Storm', tags: ['storm'], damageType: 'lightning' },
  { word: 'Thunder', tags: ['storm'], damageType: 'thunder' },
  { word: 'Venom', tags: ['poison'], damageType: 'poison' },
  { word: 'Grave', tags: ['death'], damageType: 'necrotic' },
  { word: 'Wraith', tags: ['death'], damageType: 'necrotic' },
  { word: 'Dawn', tags: ['radiant'], damageType: 'radiant' },
  { word: 'Sun', tags: ['radiant'], damageType: 'radiant' },
  { word: 'Void', tags: ['void'], damageType: 'psychic' },
  { word: 'Fey', tags: ['fey'], damageType: 'psychic' },
  { word: 'Moon', tags: ['fey'], damageType: 'psychic' },
  { word: 'Serpent', tags: ['poison'], damageType: 'poison' },
  { word: 'Lion', tags: ['valor'], damageType: 'slashing' },
  { word: 'Bear', tags: ['valor'], damageType: 'bludgeoning' },
  { word: 'Moss', tags: ['nature'], damageType: 'poison' },
  { word: 'Tide', tags: ['water'], damageType: 'cold' },
  { word: 'Stone', tags: ['earth'], damageType: 'bludgeoning' },
];

export const SUFFIXES = [
  'of the Fallen', 'of Dusk', 'of the Deep', 'of Broken Oaths', 'of the Wild',
  'of the First Flame', 'of Nine Sorrows', 'of the Silent Bell', 'of the Hollow King',
  'of Salt and Iron', 'of the Long Night', 'of the Green Road', 'of the Last Door',
];

export const MINOR_EFFECTS = [
  { id: 'guard', name: 'Guarded', description: '+1 AC while worn.', kind: 'ac', value: 1, minRarity: 'uncommon', types: ['armor', 'shield', 'ring', 'amulet', 'cloak', 'belt'] },
  { id: 'steady', name: 'Steady', description: '+2 to saving throws.', kind: 'save', value: 2, minRarity: 'rare', types: ['ring', 'amulet', 'cloak', 'belt'] },
  { id: 'shadow', name: 'Shadow-Woven', description: '+2 to Stealth checks.', kind: 'skill', skill: 'stealth', value: 2, minRarity: 'uncommon', types: ['cloak', 'boots', 'gloves', 'armor'] },
  { id: 'keen_eye', name: 'Keen Eye', description: '+2 to Perception checks.', kind: 'skill', skill: 'perception', value: 2, minRarity: 'uncommon', types: ['helm', 'ring', 'amulet', 'gloves'] },
  { id: 'scholar', name: "Scholar's", description: '+2 to Arcana checks.', kind: 'skill', skill: 'arcana', value: 2, minRarity: 'uncommon', types: ['helm', 'ring', 'amulet', 'cloak'] },
  { id: 'vigor', name: "Giant's Vigor", description: '+2 Strength while worn.', kind: 'stat', stat: 'str', value: 2, minRarity: 'rare', types: ['belt', 'gloves', 'gauntlets'] },
  { id: 'grace', name: "Cat's Grace", description: '+2 Dexterity while worn.', kind: 'stat', stat: 'dex', value: 2, minRarity: 'rare', types: ['boots', 'gloves', 'ring'] },
  { id: 'mind', name: "Owl's Mind", description: '+2 Intelligence while worn.', kind: 'stat', stat: 'int', value: 2, minRarity: 'rare', types: ['helm', 'circlet', 'ring'] },
  { id: 'insight', name: "Owl's Insight", description: '+2 Wisdom while worn.', kind: 'stat', stat: 'wis', value: 2, minRarity: 'rare', types: ['helm', 'amulet', 'ring'] },
  { id: 'presence', name: "King's Presence", description: '+2 Charisma while worn.', kind: 'stat', stat: 'cha', value: 2, minRarity: 'rare', types: ['cloak', 'ring', 'amulet'] },
  { id: 'fire_res', name: 'Fire Ward', description: 'Resistance to fire damage.', kind: 'resistance', damageType: 'fire', minRarity: 'rare', types: ['armor', 'shield', 'ring', 'amulet', 'cloak'] },
  { id: 'cold_res', name: 'Winter Ward', description: 'Resistance to cold damage.', kind: 'resistance', damageType: 'cold', minRarity: 'rare', types: ['armor', 'shield', 'ring', 'amulet', 'cloak'] },
  { id: 'necro_res', name: 'Grave Ward', description: 'Resistance to necrotic damage.', kind: 'resistance', damageType: 'necrotic', minRarity: 'rare', types: ['armor', 'shield', 'ring', 'amulet', 'cloak'] },
  { id: 'poison_res', name: 'Antidote Ward', description: 'Resistance to poison damage.', kind: 'resistance', damageType: 'poison', minRarity: 'uncommon', types: ['armor', 'ring', 'amulet', 'belt'] },
  { id: 'speed', name: 'Swift', description: '+10 feet of movement.', kind: 'speed', value: 10, minRarity: 'rare', types: ['boots'] },
  { id: 'lucky', name: 'Lucky', description: 'Once per long rest, reroll one failed d20.', kind: 'luck', value: 1, minRarity: 'very rare', types: ['ring', 'amulet', 'trinket'] },
  { id: 'glow', name: 'Glowing', description: 'Sheds bright light in a 20-foot radius on command.', kind: 'utility', text: 'Sheds light on command', minRarity: 'common', types: ['ring', 'amulet', 'trinket', 'staff', 'wand'] },
  { id: 'voice', name: 'Whispering', description: 'Whispers useful warnings; +1 to passive Perception.', kind: 'skill', skill: 'perception', value: 1, minRarity: 'uncommon', types: ['ring', 'amulet', 'trinket'] },
];

export const THEME_MAP = {
  fire: ['fire'], ice: ['ice', 'water'], storm: ['storm'], shadow: ['death', 'void'],
  death: ['death'], radiant: ['radiant'], fey: ['fey'], nature: ['nature'], valor: ['valor'],
  poison: ['poison'], water: ['water'], earth: ['earth'], arcane: [], divine: ['radiant'],
};

export const RARITY_WEIGHTS_BY_LEVEL = [
  { max: 4, weights: { common: 44, uncommon: 34, rare: 16, 'very rare': 5, legendary: 1 } },
  { max: 10, weights: { common: 14, uncommon: 34, rare: 36, 'very rare': 13, legendary: 3 } },
  { max: 16, weights: { common: 0, uncommon: 14, rare: 34, 'very rare': 36, legendary: 16 } },
  { max: 99, weights: { common: 0, uncommon: 0, rare: 18, 'very rare': 46, legendary: 36 } },
];

