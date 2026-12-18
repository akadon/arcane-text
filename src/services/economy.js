// Economy & Shop System for Arcane Text
// D&D 5e PHB prices, randomized shop generation, haggling, regional modifiers

// --- Shop Types ---
export const SHOP_TYPES = {
  general_store: {
    name: 'General Store',
    icon: '🏪',
    inventory: [
      'torch', 'rations', 'rope_50ft', 'backpack', 'bedroll', 'waterskin',
      'tinderbox', 'oil_flask', 'lantern_hooded', 'crowbar', 'hammer',
      'pitons_10', 'chalk', 'soap', 'flask', 'jug', 'bucket', 'grappling_hook',
      'candle', 'sack', 'mess_kit', 'tent', 'blanket', 'fishing_tackle',
      'manacles', 'hourglass', 'signal_whistle', 'paper_sheet',
    ],
  },
  blacksmith: {
    name: 'Blacksmith',
    icon: '⚒',
    inventory: [
      'longsword', 'shortsword', 'battleaxe', 'warhammer', 'dagger',
      'spear', 'glaive', 'greatsword', 'greataxe', 'maul', 'morningstar',
      'flail', 'rapier', 'scimitar', 'mace', 'handaxe', 'light_hammer',
      'sickle', 'trident', 'lance', 'pike', 'halberd',
    ],
  },
  apothecary: {
    name: 'Apothecary',
    icon: '🧪',
    inventory: [
      'healing_potion', 'antitoxin', 'alchemist_fire', 'acid_vial',
      'holy_water', 'basic_poison', 'herbalism_kit', 'poisoner_kit',
      'herb_bundle', 'antivenom', 'smelling_salts',
    ],
  },
  fletcher: {
    name: 'Fletcher',
    icon: '🏹',
    inventory: [
      'longbow', 'shortbow', 'crossbow_light', 'crossbow_heavy',
      'arrows_20', 'crossbow_bolts_20', 'dart', 'sling', 'sling_bullets',
      'blowgun_needles', 'quiver',
    ],
  },
  armorer: {
    name: 'Armorer',
    icon: '🛡',
    inventory: [
      'padded_armor', 'leather_armor', 'studded_leather', 'hide_armor',
      'chain_shirt', 'scale_mail', 'breastplate', 'half_plate', 'ring_mail',
      'chain_mail', 'splint_armor', 'plate_armor', 'shield',
    ],
  },
  temple: {
    name: 'Temple',
    icon: '⛪',
    inventory: [
      'holy_water', 'healing_potion', 'scroll_of_blessing',
      'holy_symbol', 'incense_block', 'prayer_beads', 'censer',
      'vestments', 'candle_blessed',
    ],
  },
  magic_shop: {
    name: 'Arcane Emporium',
    icon: '🔮',
    inventory: [
      'spell_scroll_lv1', 'spell_scroll_lv2', 'spell_scroll_lv3',
      'wand_of_magic_missiles', 'potion_of_invisibility',
      'ring_of_protection', 'pearl_of_power', 'bag_of_holding',
      'cloak_of_elvenkind', 'boots_of_elvenkind', 'bracers_of_defense',
      'amulet_of_health', 'ring_of_warmth', 'cap_of_water_breathing',
      'potion_of_giant_strength', 'potion_of_heroism', 'dust_of_disappearance',
      'elemental_gem', 'immovable_rod', 'quiver_of_ehlonna',
    ],
  },
  tavern: {
    name: 'Tavern',
    icon: '🍺',
    inventory: [
      'ale', 'mead', 'fine_wine', 'hearty_meal', 'room_night',
      'room_week', 'rumor_tip', 'gambling_stake', 'bard_performance',
      'hot_bath', 'stabling', 'messenger_service',
    ],
  },
  cyber_clinic: {
    name: 'Helios Tech Exchange',
    icon: '⚡',
    scifiOnly: true,
    inventory: [
      'cyber_stimpack', 'nanite_purge_injector', 'arc_blaster',
      'monomolecular_blade', 'nano_weave_coat', 'chrono_visor',
      'rift_cell', 'aether_grenade',
    ],
  },
};

// --- Item Prices (D&D 5e PHB reference) ---
export const ITEM_PRICES = {
  // === Supplies ===
  torch:               { gp: 0.01, category: 'supplies' },
  rations:             { gp: 0.5,  category: 'supplies', perDay: true },
  rope_50ft:           { gp: 1,    category: 'supplies' },
  backpack:            { gp: 2,    category: 'supplies' },
  bedroll:             { gp: 1,    category: 'supplies' },
  waterskin:           { gp: 0.2,  category: 'supplies' },
  tinderbox:           { gp: 0.5,  category: 'supplies' },
  oil_flask:           { gp: 0.1,  category: 'supplies' },
  lantern_hooded:      { gp: 5,    category: 'supplies' },
  crowbar:             { gp: 2,    category: 'supplies' },
  hammer:              { gp: 1,    category: 'supplies' },
  pitons_10:           { gp: 0.5,  category: 'supplies' },
  chalk:               { gp: 0.01, category: 'supplies' },
  soap:                { gp: 0.02, category: 'supplies' },
  flask:               { gp: 0.02, category: 'supplies' },
  jug:                 { gp: 0.02, category: 'supplies' },
  bucket:              { gp: 0.05, category: 'supplies' },
  grappling_hook:      { gp: 2,    category: 'supplies' },
  candle:              { gp: 0.01, category: 'supplies' },
  sack:                { gp: 0.01, category: 'supplies' },
  mess_kit:            { gp: 0.2,  category: 'supplies' },
  tent:                { gp: 2,    category: 'supplies' },
  blanket:             { gp: 0.5,  category: 'supplies' },
  fishing_tackle:      { gp: 1,    category: 'supplies' },
  manacles:            { gp: 2,    category: 'supplies' },
  hourglass:           { gp: 25,   category: 'supplies' },
  signal_whistle:      { gp: 0.05, category: 'supplies' },
  paper_sheet:         { gp: 0.2,  category: 'supplies' },
  quiver:              { gp: 1,    category: 'supplies' },

  // === Weapons ===
  longsword:     { gp: 15,  category: 'weapon', damage: '1d8',  type: 'slashing',   properties: ['versatile 1d10'] },
  shortsword:    { gp: 10,  category: 'weapon', damage: '1d6',  type: 'piercing',   properties: ['finesse', 'light'] },
  battleaxe:     { gp: 10,  category: 'weapon', damage: '1d8',  type: 'slashing',   properties: ['versatile 1d10'] },
  warhammer:     { gp: 15,  category: 'weapon', damage: '1d8',  type: 'bludgeoning', properties: ['versatile 1d10'] },
  dagger:        { gp: 2,   category: 'weapon', damage: '1d4',  type: 'piercing',   properties: ['finesse', 'light', 'thrown 20/60'] },
  spear:         { gp: 1,   category: 'weapon', damage: '1d6',  type: 'piercing',   properties: ['thrown 20/60', 'versatile 1d8'] },
  glaive:        { gp: 20,  category: 'weapon', damage: '1d10', type: 'slashing',   properties: ['heavy', 'reach', 'two-handed'] },
  greatsword:    { gp: 50,  category: 'weapon', damage: '2d6',  type: 'slashing',   properties: ['heavy', 'two-handed'] },
  greataxe:      { gp: 30,  category: 'weapon', damage: '1d12', type: 'slashing',   properties: ['heavy', 'two-handed'] },
  maul:          { gp: 10,  category: 'weapon', damage: '2d6',  type: 'bludgeoning', properties: ['heavy', 'two-handed'] },
  morningstar:   { gp: 15,  category: 'weapon', damage: '1d8',  type: 'piercing',   properties: [] },
  flail:         { gp: 10,  category: 'weapon', damage: '1d8',  type: 'bludgeoning', properties: [] },
  rapier:        { gp: 25,  category: 'weapon', damage: '1d8',  type: 'piercing',   properties: ['finesse'] },
  scimitar:      { gp: 25,  category: 'weapon', damage: '1d6',  type: 'slashing',   properties: ['finesse', 'light'] },
  mace:          { gp: 5,   category: 'weapon', damage: '1d6',  type: 'bludgeoning', properties: [] },
  handaxe:       { gp: 5,   category: 'weapon', damage: '1d6',  type: 'slashing',   properties: ['light', 'thrown 20/60'] },
  light_hammer:  { gp: 2,   category: 'weapon', damage: '1d4',  type: 'bludgeoning', properties: ['light', 'thrown 20/60'] },
  sickle:        { gp: 1,   category: 'weapon', damage: '1d4',  type: 'slashing',   properties: ['light'] },
  trident:       { gp: 5,   category: 'weapon', damage: '1d6',  type: 'piercing',   properties: ['thrown 20/60', 'versatile 1d8'] },
  lance:         { gp: 10,  category: 'weapon', damage: '1d12', type: 'piercing',   properties: ['reach', 'special'] },
  pike:          { gp: 5,   category: 'weapon', damage: '1d10', type: 'piercing',   properties: ['heavy', 'reach', 'two-handed'] },
  halberd:       { gp: 20,  category: 'weapon', damage: '1d10', type: 'slashing',   properties: ['heavy', 'reach', 'two-handed'] },
  longbow:       { gp: 50,  category: 'weapon', damage: '1d8',  type: 'piercing',   properties: ['ammunition 150/600', 'heavy', 'two-handed'] },
  shortbow:      { gp: 25,  category: 'weapon', damage: '1d6',  type: 'piercing',   properties: ['ammunition 80/320', 'two-handed'] },
  crossbow_light:  { gp: 25,  category: 'weapon', damage: '1d8',  type: 'piercing', properties: ['ammunition 80/320', 'loading', 'two-handed'] },
  crossbow_heavy:  { gp: 50,  category: 'weapon', damage: '1d10', type: 'piercing', properties: ['ammunition 100/400', 'heavy', 'loading', 'two-handed'] },
  dart:          { gp: 0.05, category: 'weapon', damage: '1d4',  type: 'piercing',   properties: ['finesse', 'thrown 20/60'] },
  sling:         { gp: 0.1,  category: 'weapon', damage: '1d4',  type: 'bludgeoning', properties: ['ammunition 30/120'] },

  // === Ammunition ===
  arrows_20:          { gp: 1,   category: 'ammunition' },
  crossbow_bolts_20:  { gp: 1,   category: 'ammunition' },
  sling_bullets:      { gp: 0.04, category: 'ammunition' },
  blowgun_needles:    { gp: 1,   category: 'ammunition' },

  // === Armor ===
  padded_armor:     { gp: 5,   category: 'armor', ac: 11, weight: 8 },
  leather_armor:    { gp: 10,  category: 'armor', ac: 11, weight: 10 },
  studded_leather:  { gp: 45,  category: 'armor', ac: 12, weight: 13 },
  hide_armor:       { gp: 10,  category: 'armor', ac: 12, weight: 12 },
  chain_shirt:      { gp: 50,  category: 'armor', ac: 13, weight: 20 },
  scale_mail:       { gp: 50,  category: 'armor', ac: 14, weight: 45 },
  breastplate:      { gp: 400, category: 'armor', ac: 14, weight: 20 },
  half_plate:       { gp: 750, category: 'armor', ac: 15, weight: 40 },
  ring_mail:        { gp: 30,  category: 'armor', ac: 14, weight: 40 },
  chain_mail:       { gp: 75,  category: 'armor', ac: 16, weight: 55 },
  splint_armor:     { gp: 200, category: 'armor', ac: 17, weight: 60 },
  plate_armor:      { gp: 1500, category: 'armor', ac: 18, weight: 65 },
  shield:           { gp: 10,  category: 'armor', ac: 2,  weight: 6 },

  // === Potions & Poisons ===
  healing_potion:          { gp: 50,  category: 'potion', healing: '2d4+2' },
  greater_healing_potion:  { gp: 250, category: 'potion', healing: '4d4+4' },
  superior_healing_potion: { gp: 750, category: 'potion', healing: '8d4+8' },
  antitoxin:               { gp: 50,  category: 'potion' },
  alchemist_fire:          { gp: 50,  category: 'potion', damage: '1d4 fire/round' },
  acid_vial:               { gp: 25,  category: 'potion', damage: '2d6 acid' },
  holy_water:              { gp: 25,  category: 'potion', damage: '2d6 radiant vs undead/fiends' },
  basic_poison:            { gp: 100, category: 'potion', damage: '1d4 poison, DC 10 CON' },
  potion_of_invisibility:  { gp: 180, category: 'potion', rarity: 'rare' },
  potion_of_giant_strength:{ gp: 250, category: 'potion', rarity: 'rare' },
  potion_of_heroism:       { gp: 180, category: 'potion', rarity: 'rare' },
  antivenom:               { gp: 30,  category: 'potion' },
  smelling_salts:          { gp: 5,   category: 'potion' },

  // === Magic Items ===
  spell_scroll_lv1:           { gp: 60,   category: 'magic', rarity: 'common' },
  spell_scroll_lv2:           { gp: 120,  category: 'magic', rarity: 'uncommon' },
  spell_scroll_lv3:           { gp: 200,  category: 'magic', rarity: 'uncommon' },
  wand_of_magic_missiles:     { gp: 500,  category: 'magic', rarity: 'uncommon' },
  ring_of_protection:         { gp: 800,  category: 'magic', rarity: 'rare' },
  pearl_of_power:             { gp: 600,  category: 'magic', rarity: 'uncommon' },
  bag_of_holding:             { gp: 400,  category: 'magic', rarity: 'uncommon' },
  cloak_of_elvenkind:         { gp: 500,  category: 'magic', rarity: 'uncommon' },
  boots_of_elvenkind:         { gp: 450,  category: 'magic', rarity: 'uncommon' },
  bracers_of_defense:         { gp: 1200, category: 'magic', rarity: 'rare' },
  amulet_of_health:           { gp: 900,  category: 'magic', rarity: 'rare' },
  ring_of_warmth:             { gp: 350,  category: 'magic', rarity: 'uncommon' },
  cap_of_water_breathing:     { gp: 300,  category: 'magic', rarity: 'uncommon' },
  dust_of_disappearance:      { gp: 200,  category: 'magic', rarity: 'uncommon' },
  elemental_gem:              { gp: 650,  category: 'magic', rarity: 'uncommon' },
  immovable_rod:              { gp: 500,  category: 'magic', rarity: 'uncommon' },
  quiver_of_ehlonna:          { gp: 700,  category: 'magic', rarity: 'uncommon' },

  // === Temple ===
  scroll_of_blessing:  { gp: 30,  category: 'magic' },
  holy_symbol:         { gp: 5,   category: 'supplies' },
  incense_block:       { gp: 5,   category: 'supplies' },
  prayer_beads:        { gp: 2,   category: 'supplies' },
  censer:              { gp: 5,   category: 'supplies' },
  vestments:           { gp: 5,   category: 'supplies' },
  candle_blessed:      { gp: 0.5, category: 'supplies' },

  // === Tavern ===
  ale:                { gp: 0.04, category: 'service' },
  mead:               { gp: 0.05, category: 'service' },
  fine_wine:          { gp: 0.2,  category: 'service' },
  hearty_meal:        { gp: 0.3,  category: 'service' },
  room_night:         { gp: 0.5,  category: 'service' },
  room_week:          { gp: 3,    category: 'service' },
  rumor_tip:          { gp: 1,    category: 'service' },
  gambling_stake:     { gp: 5,    category: 'service' },
  bard_performance:   { gp: 2,    category: 'service' },
  hot_bath:           { gp: 0.1,  category: 'service' },
  stabling:           { gp: 0.5,  category: 'service' },
  messenger_service:  { gp: 2,    category: 'service' },

  // === Tools & Kits ===
  herbalism_kit:   { gp: 5,  category: 'tools' },
  poisoner_kit:    { gp: 50, category: 'tools' },
  herb_bundle:     { gp: 2,  category: 'supplies' },

  // === Helios-9 Sci-Fi / Magitek Goods ===
  cyber_stimpack:        { gp: 40,  category: 'potion', healing: '2d6+4', rarity: 'uncommon' },
  nanite_purge_injector: { gp: 85,  category: 'potion', rarity: 'uncommon' },
  arc_blaster:           { gp: 65,  category: 'weapon', damage: '1d10', type: 'lightning', properties: ['ranged 80/240'], rarity: 'uncommon' },
  monomolecular_blade:   { gp: 45,  category: 'weapon', damage: '1d8',  type: 'slashing',  properties: ['finesse', 'light'], rarity: 'uncommon' },
  nano_weave_coat:       { gp: 120, category: 'armor',  ac: 14, rarity: 'uncommon' },
  chrono_visor:          { gp: 160, category: 'magic',  rarity: 'rare' },
  rift_cell:             { gp: 35,  category: 'supplies', rarity: 'uncommon' },
  aether_grenade:        { gp: 55,  category: 'potion', damage: '2d8 force', rarity: 'uncommon' },
};

// --- Shopkeeper Generation ---
const SHOPKEEPER_NAMES = [
  'Garret', 'Myrtle', 'Tobias', 'Elara', 'Finnick', 'Bronwyn', 'Kaelen',
  'Sera', 'Orin', 'Mira', 'Durnan', 'Petra', 'Aldric', 'Yvaine', 'Corbin',
  'Lira', 'Harrick', 'Maeve', 'Thorn', 'Isla',
];

const SHOPKEEPER_PERSONALITIES = [
  { desc: 'grumpy veteran', opener: 'Make it quick.', closer: 'Don\'t break it.' },
  { desc: 'overly friendly merchant', opener: 'Welcome, friend! Come browse!', closer: 'Tell your friends about us!' },
  { desc: 'nervous bookkeeper', opener: 'Oh! A customer! I mean, hello.', closer: 'Please come again, if you want.' },
  { desc: 'cunning trader', opener: 'Everything has a price.', closer: 'A pleasure doing business.' },
  { desc: 'enthusiastic crafter', opener: 'Look at the craftsmanship!', closer: 'May it serve you well!' },
  { desc: 'mysterious collector', opener: 'I have things you won\'t find elsewhere.', closer: 'Until the stars align again.' },
  { desc: 'retired adventurer', opener: 'I used to wield one of these, you know.', closer: 'Stay sharp out there.' },
  { desc: 'distracted scholar', opener: 'Hmm? Oh, a customer. Right.', closer: 'Fascinating. Do come back.' },
];

export function generateShopkeeper(random = Math.random) {
  const name = SHOPKEEPER_NAMES[Math.floor(random() * SHOPKEEPER_NAMES.length)];
  const personality = SHOPKEEPER_PERSONALITIES[Math.floor(random() * SHOPKEEPER_PERSONALITIES.length)];
  return {
    name,
    personality: personality.desc,
    opener: personality.opener,
    closer: personality.closer,
    voice: `${personality.desc} named ${name}`,
  };
}

// --- Regional Price Modifiers ---
const REGION_MULTIPLIERS = {
  town:     1.0,
  city:     1.0,
  capital:  0.9,
  village:  1.2,
  wilderness: 1.5,
  dungeon:  2.0,
  cave:     1.7,
  desert:   1.6,
  swamp:    1.4,
  mountain: 1.5,
  tundra:   1.7,
  coast:    0.95,
  port:     0.95,
  forest:   1.1,
  ruins:    1.3,
  underdark: 2.0,
  scifi:    1.15,
  helios:   1.15,
  vanguard: 0.95,
};

export function getRegionalPriceModifier(region) {
  if (!region) return 1.0;
  const regionLower = region.toLowerCase();
  for (const [key, mult] of Object.entries(REGION_MULTIPLIERS)) {
    if (regionLower.includes(key)) return mult;
  }
  return 1.0;
}

export function getChaDiscount(chaModifier = 0) {
  // CHA modifier: positive CHA gives up to 20% discount; negative CHA increases cost up to +30%.
  return Math.max(-0.3, Math.min(0.2, (chaModifier || 0) * 0.08));
}

export function getChaPricePct(chaModifier = 0) {
  return Math.round(-getChaDiscount(chaModifier) * 100) || 0;
}

// --- Price Calculations ---
export function getBuyPrice(itemKey, shop, chaModifier = 0) {
  const priceData = ITEM_PRICES[itemKey];
  if (!priceData) return null;
  const basePrice = priceData.gp;
  const chaDiscount = getChaDiscount(chaModifier);
  const regionalMult = shop?.regionalMultiplier || 1.0;
  const adjusted = basePrice * (1 - chaDiscount) * regionalMult;
  return Math.max(0.01, Math.round(adjusted * 100) / 100);
}

export function getSellPrice(itemKey) {
  const priceData = ITEM_PRICES[itemKey];
  if (!priceData) return null;
  // Sell at 50% of base price
  return Math.max(0.01, Math.round(priceData.gp * 0.5 * 100) / 100);
}

export function hagglePrice(currentPrice, persuasionMod, random = Math.random) {
  // DC 15 Persuasion check
  const roll = Math.floor(random() * 20) + 1 + (persuasionMod || 0);
  const dc = 15;
  const success = roll >= dc;
  let finalPrice = currentPrice;
  let discountPct = 0;
  if (success) {
    discountPct = 0.2;
    // Extra discount for exceeding DC
    const exceedBy = roll - dc;
    discountPct += Math.min(0.15, exceedBy * 0.03); // up to 15% extra
    finalPrice = Math.round(currentPrice * (1 - discountPct) * 100) / 100;
  }
  return {
    success,
    roll,
    dc,
    originalPrice: currentPrice,
    finalPrice: Math.max(0.01, finalPrice),
    discountPct: Math.round(discountPct * 100),
    message: success
      ? `Haggle success! (${roll} vs DC ${dc}). ${Math.round(discountPct * 100)}% discount!`
      : `Haggle failed (${roll} vs DC ${dc}). Price unchanged.`,
  };
}

// --- Shop Generation ---
export function generateShop(location, type, random = Math.random) {
  const shopType = SHOP_TYPES[type] || SHOP_TYPES.general_store;
  const regionalMultiplier = getRegionalPriceModifier(location);
  const keeper = generateShopkeeper(random);

  // Pick 6-14 random items from the shop's inventory
  const pool = [...shopType.inventory];
  const itemCount = Math.min(pool.length, 6 + Math.floor(random() * 9));
  const selectedKeys = [];
  const used = new Set();
  while (selectedKeys.length < itemCount && used.size < pool.length) {
    const idx = Math.floor(random() * pool.length);
    if (!used.has(pool[idx])) {
      used.add(pool[idx]);
      selectedKeys.push(pool[idx]);
    }
  }

  // Generate full item entries with prices
  const items = selectedKeys
    .map(key => {
      const priceData = ITEM_PRICES[key];
      if (!priceData) return null;
      const basePrice = priceData.gp;
      const regionalPrice = Math.round(basePrice * regionalMultiplier * 100) / 100;
      return {
        key,
        name: key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
        basePrice,
        regionalPrice,
        category: priceData.category,
        damage: priceData.damage || null,
        type: priceData.type || null,
        properties: priceData.properties || [],
        ac: priceData.ac || null,
        healing: priceData.healing || null,
        rarity: priceData.rarity || 'common',
        identified: true,
        cursed: false,
      };
    })
    .filter(Boolean);

  return {
    id: `shop_${location?.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${Date.now().toString(36)}`,
    type: type,
    typeName: shopType.name,
    icon: shopType.icon,
    location,
    shopkeeper: keeper,
    items,
    regionalMultiplier,
    generateString: () => {
      return `Type "${type}" to browse ${shopType.name} (${keeper.name} the ${keeper.personality})`;
    },
  };
}

// --- Formatting ---
export function formatShopList(shop) {
  if (!shop || !shop.items) return '';
  const lines = shop.items.map(item => {
    const price = `${item.regionalPrice} gp`;
    const details = [];
    if (item.damage) details.push(item.damage);
    if (item.type) details.push(item.type);
    if (item.properties.length > 0) details.push(item.properties.join(', '));
    const detailStr = details.length > 0 ? ` (${details.join(' | ')})` : '';
    return `  ${item.name} — ${price}${detailStr}`;
  });
  return `${shop.typeName} — ${shop.shopkeeper.name} the ${shop.shopkeeper.personality}\n${lines.join('\n')}`;
}

export function formatPrice(price) {
  if (price >= 100) return `${Math.round(price)} gp`;
  if (price >= 1) return `${price.toFixed(1)} gp`;
  if (price >= 0.1) return `${Math.round(price * 10)} sp`;
  return `${Math.round(price * 100)} cp`;
}

export function canAfford(gold, price) {
  return (gold || 0) >= (price || 0);
}

// --- Item Lookup Helpers ---
export function getItemInfo(itemKey) {
  const priceData = ITEM_PRICES[itemKey];
  if (!priceData) return null;
  return {
    key: itemKey,
    name: itemKey.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
    ...priceData,
  };
}

export function getItemsByCategory(category) {
  return Object.entries(ITEM_PRICES)
    .filter(([, data]) => data.category === category)
    .map(([key, data]) => ({
      key,
      name: key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
      ...data,
    }));
}

export function searchItems(query) {
  const q = query.toLowerCase();
  return Object.entries(ITEM_PRICES)
    .filter(([key]) => key.replace(/_/g, ' ').includes(q))
    .map(([key, data]) => ({
      key,
      name: key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
      ...data,
    }));
}

export function buildPurchasedItem(item = {}) {
  const key = String(item.key || item.name || 'item').toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const armorType = /plate|chain.?mail|ring.?mail|splint/i.test(key) ? 'heavy'
    : /hide|chain.?shirt|scale|breastplate|half.?plate|nano/i.test(key) ? 'medium'
    : /padded|leather|studded/i.test(key) ? 'light'
    : 'none';
  return {
    id: `${key}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    key,
    name: item.name || 'Purchased Item',
    type: item.category === 'weapon' ? 'weapon'
      : item.category === 'armor' ? 'armor'
      : item.category === 'potion' || item.category === 'magic' ? 'consumable'
      : (item.type || 'misc'),
    slot: item.slot || (item.category === 'weapon' ? 'mainhand'
      : item.category === 'armor' && (item.ac || 0) > 2 ? 'chest'
      : key === 'shield' ? 'offhand'
      : 'none'),
    description: item.description || `${item.name || 'Purchased Item'} — ${item.damage || item.healing || item.ac ? `Stats: ${[item.damage ? `DMG ${item.damage}` : '', item.ac ? `AC ${item.ac}` : '', item.healing ? `Heal ${item.healing}` : ''].filter(Boolean).join(', ')}` : 'A purchased item.'}`,
    rarity: item.rarity || 'common',
    identified: true,
    value: item.regionalPrice || item.basePrice || item.value || 0,
    damageDie: item.damage || null,
    damageType: item.type || null,
    armorType: item.category === 'armor' ? armorType : undefined,
    shield: key === 'shield',
    stats: {
      damage: item.damage ? parseInt(item.damage.match(/\d+/)?.[0] || 0, 10) : (item.stats?.damage || 0),
      armor: item.ac || item.stats?.armor || 0,
      healing: item.healing ? parseInt(item.healing.match(/\d+/)?.[0] || 0, 10) : (item.stats?.healing || 0),
    },
  };
}
