// Game systems: loot tables, encounter tables, crafting recipes, achievements, etc.
import { Dice } from './ai';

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

// --- Rest Mechanics (#3) ---
export function checkRestSafety(location, weather, timeOfDay) {
  const dangerousLocations = ['dungeon', 'wilderness', 'ruins', 'cave', 'forest'];
  const locationLower = (location || '').toLowerCase();
  const isDangerous = dangerousLocations.some(d => locationLower.includes(d));
  const badWeather = ['storm', 'rain', 'snow'].includes(weather);
  const isNight = timeOfDay === 'night';

  if (!isDangerous && !badWeather) return { safe: true, chance: 0 };
  if (isDangerous && badWeather) return { safe: false, chance: 0.6 };
  if (isDangerous || isNight) return { safe: false, chance: 0.35 };
  return { safe: true, chance: 0.1 };
}

// --- Random Encounter Tables (#25) ---
export const ENCOUNTER_TABLES = {
  forest: [
    'A hunting wolf circles your camp, eyes gleaming in the dark.',
    'An old hermit offers to share his fire in exchange for news.',
    'Strange lights dance between the trees — wisps, or something worse.',
    'You stumble upon an ancient stone altar, moss-covered and humming faintly.',
    'A merchant caravan is camped nearby. They seem wary but not hostile.',
    'A dryad steps from an old oak tree. She has a request.',
  ],
  dungeon: [
    'Dripping echoes in the darkness ahead. Something moves.',
    'A collapsed passage reveals a hidden chamber beyond.',
    'Skeletal remains lie against the wall. A journal is clutched in bony fingers.',
    'A gelatinous cube oozes around the corner, filled with floating debris.',
    'Ancient runes on the wall glow faintly blue when you approach.',
    'You hear chanting echoing from somewhere deep below.',
  ],
  town: [
    'A street urchin tugs at your sleeve with a tip.',
    'The town watch is conducting a search. They eye you suspiciously.',
    'A traveling minstrel is performing in the square. The crowd is rapt.',
    'A wanted poster bears a face that looks remarkably like yours.',
    'A merchant offers you a "special deal" from beneath his stall.',
  ],
  mountain: [
    'A rockslide blocks the path ahead. There might be another way around.',
    'An eagle circles overhead, watching you with unsettling intelligence.',
    'The bones of a large creature jut from the snow. They are not old.',
    'A cave mouth exhales warm air. Something large breathes within.',
  ],
  swamp: [
    'Bubbles rise from murky water. The stench is overwhelming.',
    'A hunched figure poles a raft through the mist. It beckons.',
    'Will-o\'-wisps dance over the bog, promising to lead you to safety.',
    'An abandoned hut tilts on stilts above the muck. A light burns inside.',
  ],
};

export function getRandomEncounter(biome = 'forest', random = Math.random) {
  const table = ENCOUNTER_TABLES[biome] || ENCOUNTER_TABLES.forest;
  return table[Math.floor(random() * table.length)];
}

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

// --- Passive Perception (#13) ---
export function computePassivePerception(stats) {
  const wis = stats?.wis || 10;
  const mod = Math.floor((wis - 10) / 2);
  return 10 + mod;
}

// --- DC Calculator with Transparency (#15) ---
export function computeDC(baseDifficulty, skillMod, circumstances = {}) {
  const diffMap = { Easy: -5, Medium: 0, Hard: 5 };
  let dc = 10 + (diffMap[baseDifficulty] || 0);

  if (circumstances.advantage) dc -= 2;
  if (circumstances.disadvantage) dc += 2;
  if (circumstances.rushed) dc += 3;
  if (circumstances.prepared) dc -= 3;

  return {
    dc: Math.max(5, Math.min(25, dc)),
    breakdown: `Base 10 ${diffMap[baseDifficulty] >= 0 ? '+' : ''}${diffMap[baseDifficulty] || 0} [${baseDifficulty}]${circumstances.advantage ? ' -2 [advantage]' : ''}${circumstances.disadvantage ? ' +2 [disadvantage]' : ''}${circumstances.rushed ? ' +3 [rushed]' : ''}${circumstances.prepared ? ' -3 [prepared]' : ''}`,
    modifier: skillMod,
    needed: Math.max(2, dc - skillMod),
  };
}

// --- Weather Effects (#22) ---
export function getWeatherEffects(weather) {
  switch (weather) {
    case 'storm': return { visibility: -5, movement: 0.5, combat: 'ranged attacks at disadvantage', description: 'Heavy rain and wind. Ranged attacks at disadvantage. Visibility severely limited.' };
    case 'rain': return { visibility: -2, movement: 1, combat: 'slick surfaces', description: 'Steady rain. Footing is treacherous. Tracks wash away.' };
    case 'fog': return { visibility: -8, movement: 1, combat: 'cannot see beyond 30 feet', description: 'Dense fog. Nearly blind beyond arm\'s reach. Sound carries strangely.' };
    case 'snow': return { visibility: -3, movement: 0.7, combat: 'cold damage over time', description: 'Snowfall and biting cold. Hypothermia risk without shelter or warm clothing.' };
    case 'overcast': return { visibility: 0, movement: 1, combat: 'dim light', description: 'Grey skies. No shadows. Good weather for stealth.' };
    case 'clear': return { visibility: 0, movement: 1, combat: 'normal', description: 'Clear skies. Good visibility. No penalties.' };
    default: return { visibility: 0, movement: 1, combat: 'normal', description: 'Normal conditions.' };
  }
}

// --- Calendar / Holiday (#23) ---
export const HOLIDAYS = {
  '1-1': 'New Year\'s Dawn — A day of fresh starts and resolutions.',
  '3-15': 'Festival of Blossoms — Spring planting begins. Flowers left at altars.',
  '6-21': 'Midsummer Night — The veil between worlds thins. Strange things walk abroad.',
  '9-30': 'Harvest\'s End — The last sheaf is cut. A feast is held. Thanks are given.',
  '10-31': 'Ancestors\' Eve — The dead are said to walk. Lanterns guide friendly spirits home.',
  '12-24': 'Long Night — The longest night of the year. Fires burn until dawn.',
};

export function checkHoliday(month, day) {
  const key = `${month}-${day}`;
  return HOLIDAYS[key] || null;
}

// --- Calendar System ---
export const CALENDAR_MONTHS = [
  { name: 'Deepwinter', days: 30, season: 'winter' },
  { name: 'Thawing', days: 30, season: 'winter' },
  { name: 'Firstbloom', days: 30, season: 'spring' },
  { name: 'Rainfall', days: 31, season: 'spring' },
  { name: 'Highsun', days: 31, season: 'summer' },
  { name: 'Firecrest', days: 31, season: 'summer' },
  { name: 'Harvestide', days: 30, season: 'autumn' },
  { name: 'Leafall', days: 30, season: 'autumn' },
  { name: 'Frostfall', days: 30, season: 'winter' },
  { name: 'Darkmorn', days: 30, season: 'winter' },
];

export const MOON_PHASES = ['new', 'waxing_crescent', 'first_quarter', 'waxing_gibbous', 'full', 'waning_gibbous', 'last_quarter', 'waning_crescent'];

export function getYearLength() {
  return CALENDAR_MONTHS.reduce((sum, m) => sum + m.days, 0);
}

export function getCurrentMonth(day) {
  const yearLength = getYearLength();
  let remaining = ((day % yearLength) + yearLength) % yearLength;
  for (const month of CALENDAR_MONTHS) {
    if (remaining < month.days) {
      return { name: month.name, dayOfMonth: remaining + 1, totalDays: month.days, season: month.season };
    }
    remaining -= month.days;
  }
  return { name: CALENDAR_MONTHS[0].name, dayOfMonth: 1, totalDays: CALENDAR_MONTHS[0].days, season: CALENDAR_MONTHS[0].season };
}

export function getCurrentSeason(day) {
  return getCurrentMonth(day).season;
}

export function getMoonPhase(day) {
  const phaseDay = ((day % 28) + 28) % 28;
  if (phaseDay === 0) return 'new';
  if (phaseDay < 7) return 'waxing_crescent';
  if (phaseDay === 7) return 'first_quarter';
  if (phaseDay < 14) return 'waxing_gibbous';
  if (phaseDay === 14) return 'full';
  if (phaseDay < 21) return 'waning_gibbous';
  if (phaseDay === 21) return 'last_quarter';
  return 'waning_crescent';
}

export function getMoonPhaseIcon(phase) {
  const icons = {
    new: '\u{1F311}',
    waxing_crescent: '\u{1F312}',
    first_quarter: '\u{1F313}',
    waxing_gibbous: '\u{1F314}',
    full: '\u{1F315}',
    waning_gibbous: '\u{1F316}',
    last_quarter: '\u{1F317}',
    waning_crescent: '\u{1F318}',
  };
  return icons[phase] || '';
}

export function formatCalendarDate(state) {
  const day = state.day || 0;
  const monthInfo = getCurrentMonth(day);
  const phase = getMoonPhase(day);
  const phaseIcon = getMoonPhaseIcon(phase);
  const phaseLabel = phase.replace(/_/g, ' ');
  const seasonMoonNames = { winter: 'Ice Moon', spring: 'Flower Moon', summer: 'Firecrest Moon', autumn: 'Harvest Moon' };
  const moonName = seasonMoonNames[monthInfo.season] || 'Wandering Moon';
  return `${monthInfo.name} ${monthInfo.dayOfMonth}, ${moonName} (${phaseIcon} ${phaseLabel})`;
}

export function isHoliday(state) {
  const day = state.day || 0;
  const monthInfo = getCurrentMonth(day);
  const monthIndex = CALENDAR_MONTHS.findIndex(m => m.name === monthInfo.name) + 1;
  return checkHoliday(monthIndex, monthInfo.dayOfMonth);
}

// --- Scene Framing presets (#14) ---
export const SCENE_FRAMES = [
  { id: 'confront', label: 'Confrontation', prompt: 'I want a tense confrontation scene.' },
  { id: 'investigate', label: 'Investigation', prompt: 'I want to investigate and uncover clues.' },
  { id: 'travel', label: 'Journey', prompt: 'I want a travel scene — the road, the weather, what we encounter.' },
  { id: 'social', label: 'Social', prompt: 'I want to meet people, talk, learn rumors and make connections.' },
  { id: 'camp', label: 'Campfire', prompt: 'I want a quiet campfire scene — rest, reflection, companion talk.' },
  { id: 'action', label: 'Action', prompt: 'I want pulse-pounding action and danger.' },
  { id: 'mystery', label: 'Mystery', prompt: 'I want something strange and unexplained to happen.' },
  { id: 'shopping', label: 'Market', prompt: 'I want to browse shops, trade, and equip for what is ahead.' },
];

// --- D&D 5e Conditions reference (#4) ---
export const CONDITIONS_REF = {
  blinded: 'Cannot see. Auto-fail checks requiring sight. Attacks against you have advantage. Your attacks have disadvantage.',
  charmed: 'Cannot harm the charmer. Charmer has advantage on social checks against you.',
  deafened: 'Cannot hear. Auto-fail checks requiring hearing.',
  frightened: 'Disadvantage on checks/attacks while source of fear is in sight. Cannot willingly move closer.',
  grappled: 'Speed is 0. Cannot move. Ends if grappler is incapacitated.',
  incapacitated: 'Cannot take actions or reactions.',
  invisible: 'Cannot be seen. Attacks against you have disadvantage. Your attacks have advantage.',
  paralyzed: 'Incapacitated. Auto-fail STR/DEX saves. Attacks against you have advantage and auto-crit within 5ft.',
  petrified: 'Turned to stone. Incapacitated. Resist all damage. Immune to poison/disease.',
  poisoned: 'Disadvantage on attack rolls and ability checks.',
  prone: 'Crawling (speed halved). Attacks against you within 5ft have advantage. Your attacks have disadvantage.',
  restrained: 'Speed is 0. Attacks against you have advantage. Your attacks have disadvantage. Disadvantage on DEX saves.',
  stunned: 'Incapacitated. Auto-fail STR/DEX saves. Attacks against you have advantage.',
  unconscious: 'Incapacitated. Auto-fail STR/DEX saves. Attacks against you have advantage and auto-crit within 5ft. Drop what you are holding.',
  exhausted: 'Stacking: 1=disadv on checks, 2=speed halved, 3=disadv on attacks/saves, 4=HP halved, 5=speed 0, 6=death.',
};

// --- Spell Lists by Class (#6) ---
export const SPELL_LISTS = {
  wizard: {
    cantrips: ['Fire Bolt', 'Ray of Frost', 'Mage Hand', 'Prestidigitation', 'Minor Illusion', 'Light', 'Mending', 'Message'],
    level1: ['Magic Missile', 'Shield', 'Detect Magic', 'Identify', 'Mage Armor', 'Burning Hands', 'Charm Person', 'Sleep', 'Feather Fall', 'Thunderwave'],
    level2: ['Invisibility', 'Misty Step', 'Scorching Ray', 'Mirror Image', 'Web', 'Darkness', 'Hold Person', 'Arcane Lock', 'Shatter'],
    level3: ['Fireball', 'Lightning Bolt', 'Fly', 'Counterspell', 'Dispel Magic', 'Haste', 'Slow', 'Major Image', 'Protection from Energy'],
  },
  cleric: {
    cantrips: ['Sacred Flame', 'Guidance', 'Light', 'Spare the Dying', 'Thaumaturgy', 'Resistance', 'Mending'],
    level1: ['Cure Wounds', 'Bless', 'Shield of Faith', 'Healing Word', 'Guiding Bolt', 'Sanctuary', 'Command', 'Detect Evil and Good'],
    level2: ['Spiritual Weapon', 'Lesser Restoration', 'Prayer of Healing', 'Hold Person', 'Silence', 'Zone of Truth', 'Aid', 'Augury'],
    level3: ['Spirit Guardians', 'Revivify', 'Mass Healing Word', 'Speak with Dead', 'Create Food and Water', 'Daylight', 'Remove Curse', 'Beacon of Hope'],
  },
  rogue: {
    cantrips: [],
    level1: ['Disguise Self', 'Silent Image', 'Charm Person'],
    level2: ['Invisibility', 'Pass Without Trace', 'Spider Climb'],
    level3: ['Major Image', 'Nondetection', 'Gaseous Form'],
  },
  fighter: {
    cantrips: [],
    level1: ['Compelled Duel', 'Heroism', 'Shield of Faith'],
    level2: ['Branding Smite', 'Magic Weapon', 'Warding Bond'],
    level3: ['Crusader\'s Mantle', 'Elemental Weapon', 'Revivify'],
  },
  warlock: {
    cantrips: ['Eldritch Blast', 'Minor Illusion', 'Prestidigitation', 'Mage Hand'],
    level1: ['Hex', 'Armor of Agathys', 'Witch Bolt', 'Hellish Rebuke', 'Charm Person'],
    level2: ['Misty Step', 'Darkness', 'Hold Person', 'Invisibility'],
    level3: ['Hunger of Hadar', 'Fly', 'Counterspell'],
  },
};

export function getSpellsForClass(className, casterLevel = 3) {
  const key = className?.toLowerCase();
  const aliases = { mage: 'wizard', warrior: 'fighter' };
  const cls = SPELL_LISTS[aliases[key] || key];
  if (!cls) return [];
  const spells = [...(cls.cantrips || [])];
  for (let i = 1; i <= Math.min(casterLevel, 9); i++) {
    const lvl = cls[`level${i}`];
    if (lvl) spells.push(...lvl);
  }
  return spells;
}

export function getSpellSlotsForLevel(className, characterLevel) {
  const fullCasters = ['wizard', 'mage', 'sorcerer', 'cleric', 'druid', 'bard', 'warlock'];
  const halfCasters = ['paladin', 'ranger', 'artificer'];
  const thirdCasters = ['rogue', 'fighter'];
  const cls = className?.toLowerCase();
  const isFull = fullCasters.includes(cls);
  const isHalf = halfCasters.includes(cls);
  const isThird = thirdCasters.includes(cls);
  const slots = { level1: { max: 0, used: 0 }, level2: { max: 0, used: 0 }, level3: { max: 0, used: 0 }, level4: { max: 0, used: 0 }, level5: { max: 0, used: 0 }, level6: { max: 0, used: 0 }, level7: { max: 0, used: 0 }, level8: { max: 0, used: 0 }, level9: { max: 0, used: 0 } };
  if (isThird && characterLevel < 3) return slots;
  if (isHalf && characterLevel < 2) return slots;
  if (!isFull && !isHalf && !isThird) return slots;

  const effectiveLevel = isFull ? characterLevel : isHalf ? Math.ceil(characterLevel / 2) : Math.floor(characterLevel / 3);
  if (effectiveLevel >= 1) slots.level1 = { max: 2, used: 0 };
  if (effectiveLevel >= 2) slots.level1 = { max: 3, used: 0 };
  if (effectiveLevel >= 3) { slots.level1 = { max: 4, used: 0 }; slots.level2 = { max: 2, used: 0 }; }
  if (effectiveLevel >= 5) { slots.level2 = { max: 3, used: 0 }; slots.level3 = { max: 2, used: 0 }; }
  if (effectiveLevel >= 7) { slots.level3 = { max: 3, used: 0 }; slots.level4 = { max: 1, used: 0 }; }
  if (effectiveLevel >= 9) { slots.level4 = { max: 3, used: 0 }; slots.level5 = { max: 1, used: 0 }; }
  return slots;
}

// --- NPC Voice Presets (#8) ---
export const NPC_VOICE_PRESETS = [
  { tone: 'gruff', vocabulary: 'short words, contractions, military terms', mannerisms: 'scratches chin, spits when annoyed, calls everyone "kid"', topics: ['war stories', 'honor', 'past battles'] },
  { tone: 'scholarly', vocabulary: 'precise, multisyllabic, academic references', mannerisms: 'adjusts spectacles, pauses mid-sentence, cites obscure texts', topics: ['ancient history', 'arcane theory', 'forgotten lore'] },
  { tone: 'mysterious', vocabulary: 'cryptic, elliptical, poetic', mannerisms: 'speaks in riddles, never gives a straight answer, vanishes mid-conversation', topics: ['prophecy', 'the old ways', 'hidden truths'] },
  { tone: 'cheerful', vocabulary: 'upbeat, folksy, rapid-fire', mannerisms: 'laughs easily, claps people on the back, offers food constantly', topics: ['local gossip', 'festivals', 'family'] },
  { tone: 'menacing', vocabulary: 'slow, deliberate, threatening subtext', mannerisms: 'never blinks, toys with a weapon, speaks too quietly', topics: ['power', 'loyalty', 'consequences'] },
  { tone: 'eccentric', vocabulary: 'nonsensical, inventive words, tangents', mannerisms: 'talks to inanimate objects, collects weird things, forgets personal space', topics: ['inventions', 'collections', 'conspiracies'] },
  { tone: 'noble', vocabulary: 'formal, eloquent, status-conscious', mannerisms: 'never speaks first, expects proper titles, turns away from rudeness', topics: ['lineage', 'politics', 'alliances'] },
  { tone: 'weary', vocabulary: 'resigned, minimal, dry humor', mannerisms: 'heavy sighs, thousand-yard stare, dark one-liners', topics: ['past failures', 'lost friends', 'the futility of it all'] },
];

export function getRandomVoice(name) {
  const idx = Math.abs(name.split('').reduce((a, c) => a + c.charCodeAt(0), 0)) % NPC_VOICE_PRESETS.length;
  return { ...NPC_VOICE_PRESETS[idx], name };
}

// --- Morale System (#10) ---
export const MORALE_THRESHOLDS = {
  confident: { min: 15, behavior: 'Fights aggressively, uses best abilities, taunts enemies' },
  steady: { min: 10, behavior: 'Fights normally, strategic decisions' },
  shaken: { min: 7, behavior: 'Hesitates, makes suboptimal choices, considers escape' },
  wavering: { min: 4, behavior: 'Looks for exit, may negotiate, half-hearted attacks' },
  fleeing: { min: 0, behavior: 'Panics, runs, surrenders, or begs for mercy' },
};

export function getMoraleBehavior(morale) {
  if (morale >= 15) return MORALE_THRESHOLDS.confident;
  if (morale >= 10) return MORALE_THRESHOLDS.steady;
  if (morale >= 7) return MORALE_THRESHOLDS.shaken;
  if (morale >= 4) return MORALE_THRESHOLDS.wavering;
  return MORALE_THRESHOLDS.fleeing;
}

export function computeInitialMorale(enemyCount, enemyPower, playerPower, difficulty) {
  const diffMod = { Easy: 3, Medium: 0, Hard: -3 };
  const base = 10 + (enemyCount > 3 ? -2 : 0) + (enemyPower > playerPower ? -2 : 2) + (diffMod[difficulty] || 0);
  return Math.max(2, Math.min(18, base));
}

export function checkMoraleBreak(enemyMorale, casualties, totalEnemies) {
  const casualtyThreshold = casualties / Math.max(1, totalEnemies);
  if (enemyMorale <= 4) return { broken: true, action: 'flee', description: 'The enemy breaks and runs for their lives.' };
  if (enemyMorale <= 7 && casualtyThreshold > 0.3) return { broken: true, action: 'retreat', description: 'The enemy begins a tactical retreat, covering their wounded.' };
  if (enemyMorale <= 10 && casualtyThreshold > 0.5) return { broken: true, action: 'surrender', description: 'The enemy throws down their weapons and raises their hands.' };
  return { broken: false };
}

// --- Social Combat Moves (#10) ---
export const SOCIAL_MOVES = {
  charm: { stat: 'cha', description: 'Win them over with warmth and charisma', vs: 'wis' },
  intimidate: { stat: 'cha', description: 'Instill fear to get what you want', vs: 'wis' },
  reason: { stat: 'int', description: 'Use logic and evidence to persuade', vs: 'int' },
  deceive: { stat: 'cha', description: 'Lie convincingly or misdirect', vs: 'wis' },
  bargain: { stat: 'cha', description: 'Offer something they want in exchange', vs: 'cha' },
  appeal: { stat: 'wis', description: 'Appeal to their better nature or values', vs: 'cha' },
  provoke: { stat: 'cha', description: 'Goad them into making a mistake', vs: 'wis' },
};

// --- Trap Types (#12) ---
export const TRAP_TYPES = {
  pit: { name: 'Pit Trap', type: 'mechanical', dc: 12, clues: ['Faint crack in the floor', 'Draft of cold air from below', 'Scattered leaves concealing an edge'], effect: 'Fall 10-20 feet, take falling damage' },
  poison_needle: { name: 'Poison Needle', type: 'mechanical', dc: 13, clues: ['Tiny hole in the lock', 'Faint residue around the mechanism', 'Discolored metal on the latch'], effect: 'Poisoned condition for 2 turns, 1d8 poison damage' },
  rune_trap: { name: 'Arcane Rune', type: 'magical', dc: 14, clues: ['Faintly glowing symbols', 'Smell of ozone in the air', 'Warmth radiating from the surface'], effect: 'Explosion of elemental energy, 2d8 damage' },
  collapsing_ceiling: { name: 'Collapsing Ceiling', type: 'mechanical', dc: 15, clues: ['Cracks in the ceiling arch', 'Dust falling from above', 'Creaking sounds when the room is entered'], effect: 'Rocks fall, 3d6 damage, room becomes difficult terrain' },
  gas_trap: { name: 'Poison Gas', type: 'alchemical', dc: 13, clues: ['Strange hissing sound', 'Faint green mist near vents', 'Dead insects near the floor grates'], effect: 'Poison gas fills the area, poisoned and blinded for 1d4 turns' },
  snare: { name: 'Snare Trap', type: 'mechanical', dc: 11, clues: ['Disturbed earth in a pattern', 'Fishing line glinting in torchlight', 'Tree branch bent at an unnatural angle'], effect: 'Hoisted into the air, restrained condition' },
  glyph: { name: 'Glyph of Warding', type: 'magical', dc: 16, clues: ['Intricate arcane circle on the floor', 'The air hums with stored energy', 'Dust motes dance in an invisible current'], effect: 'Stored spell releases, 5d8 damage or powerful control effect' },
  rolling_boulder: { name: 'Rolling Boulder', type: 'mechanical', dc: 14, clues: ['Worn grooves in the floor', 'Tripwire at ankle height', 'Distant rumbling when weight shifts'], effect: 'Boulder rolls down corridor, 4d6 damage, DEX save for half' },
};

export function generateTrapForArea(location, difficulty, random = Math.random) {
  const types = Object.entries(TRAP_TYPES);
  const idx = Math.floor(random() * types.length);
  const [id, trap] = types[idx];
  const diffMod = { Easy: -2, Medium: 0, Hard: 2 };
  const trapId = random !== Math.random
    ? `${id}_${Math.floor(random() * 0x7fffffff).toString(36)}`
    : `${id}_${Date.now().toString(36)}`;
  return {
    id: trapId,
    name: trap.name,
    type: trap.type,
    dc: Math.max(8, Math.min(20, trap.dc + (diffMod[difficulty] || 0))),
    detected: false,
    disarmed: false,
    clues: trap.clues,
    effect: trap.effect,
  };
}

// --- Downtime Activities (#9) ---
export const DOWNTIME_ACTIVITIES = [
  { activity: 'training', label: 'Weapon Training', target: 5, description: 'Practice to gain proficiency or a +1 bonus with a specific weapon' },
  { activity: 'research', label: 'Research', target: 4, description: 'Study at a library or archive to uncover lore, identify items, or find clues' },
  { activity: 'carousing', label: 'Carousing', target: 3, description: 'Drink, gamble, and socialize to build reputation and gather rumors' },
  { activity: 'crafting', label: 'Extended Crafting', target: 6, description: 'Spend significant time crafting a complex item or upgrading equipment' },
  { activity: 'meditation', label: 'Meditation', target: 4, description: 'Quiet reflection to gain insight, recover from trauma, or develop spiritual abilities' },
  { activity: 'business', label: 'Business Venture', target: 5, description: 'Start or manage a business to generate ongoing gold income' },
  { activity: 'teaching', label: 'Teaching', target: 4, description: 'Train a companion or apprentice to improve their abilities' },
  { activity: 'scouting', label: 'Reconnaissance', target: 3, description: 'Survey the area to reveal locations, threats, and opportunities' },
  { activity: 'performing', label: 'Performing', target: 3, description: 'Entertain crowds for gold, fame, and connections' },
  { activity: 'hunting', label: 'Hunting & Foraging', target: 4, description: 'Gather food, materials, and discover the local wildlife' },
];

// --- Lore Fragment Themes (#11) ---
export const LORE_THEMES = {
  ancient_empire: { theme: 'The Fallen Empire', pieces: 4, description: 'A great civilization collapsed long ago. Why?' },
  dark_prophecy: { theme: 'The Dark Prophecy', pieces: 3, description: 'An ancient text foretells a coming calamity.' },
  lost_artifact: { theme: 'The Lost Relic', pieces: 4, description: 'A powerful artifact was hidden. Its location is scattered across lore fragments.' },
  forbidden_knowledge: { theme: 'Forbidden Knowledge', pieces: 3, description: 'Some things were never meant to be known. The truth is dangerous.' },
  secret_society: { theme: 'The Hidden Hand', pieces: 4, description: 'A shadowy organization pulls the strings behind events.' },
  divine_conflict: { theme: 'War of the Gods', pieces: 3, description: 'The gods are not at peace. Their conflicts spill into the mortal realm.' },
  dragon_lore: { theme: 'The Age of Dragons', pieces: 4, description: 'Dragons once ruled this land. Their secrets remain.' },
  fey_mystery: { theme: 'The Feywild Crossing', pieces: 3, description: 'The veil between worlds is thin here. The fey have left their marks.' },
  elemental_crisis: { theme: 'The Unbalanced Elements', pieces: 3, description: 'The elemental planes are bleeding into the material world.' },
  royal_secret: { theme: 'Blood and Crown', pieces: 4, description: 'The royal family harbors a dark secret that could shatter the kingdom.' },
};

export function getLoreTheme(id) {
  return LORE_THEMES[id] || { theme: 'Mystery', pieces: 3, description: 'An unsolved mystery.' };
}

// --- Campaign Arc Milestones (#2) ---
export function getArcMilestones(act) {
  const milestones = {
    1: ['Introduce the central threat', 'Meet the key ally', 'Discover the first clue', 'Make a choice about involvement'],
    2: ['Suffer a setback or betrayal', 'Learn the true scope of the threat', 'Gain a crucial advantage or artifact', 'The antagonist responds directly'],
    3: ['Assemble allies for the final confrontation', 'Make a sacrifice or difficult choice', 'Confront the antagonist', 'Resolution and epilogue'],
  };
  return milestones[act] || milestones[1];
}

export function computeArcTension(act, turn, milestones = []) {
  const baseByAct = { 1: 2, 2: 5, 3: 7 };
  const base = baseByAct[act] || 2;
  const turnBonus = Math.min(4, Math.floor(turn / 10));
  const milestoneBonus = milestones.length;
  return Math.min(10, base + turnBonus + milestoneBonus);
}

// --- Reaction Triggers (#7) ---
export const REACTION_TRIGGERS = [
  { trigger: 'attack', description: 'When an enemy attacks me or an ally' },
  { trigger: 'spell', description: 'When someone casts a spell within sight' },
  { trigger: 'movement', description: 'When an enemy moves within range' },
  { trigger: 'door', description: 'When a door or container is opened' },
  { trigger: 'sound', description: 'When a specific sound or alarm is heard' },
  { trigger: 'signal', description: 'When an ally gives a predetermined signal' },
  { trigger: 'trap', description: 'When a trap is triggered nearby' },
  { trigger: 'threat', description: 'When someone draws a weapon or makes a threat' },
];

// --- Defined Puzzles (#3) ---
export const STRUCTURED_PUZZLES = [
  {
    id: 'mirror_room',
    name: 'Hall of Mirrors',
    description: 'A room lined with mirrors, each reflecting a different version of yourself. One mirror shows you holding a key.',
    solution: 'Touch the mirror that shows you holding the key — it is the real one, the rest are illusions.',
    hints: ['Some reflections move slightly out of sync', 'The real key is not in your reflection — look for the mirror where the key appears first', 'Break the correct mirror to reveal a hidden passage'],
    dc: 12,
  },
  {
    id: 'riddle_statues',
    name: 'The Three Statues',
    description: 'Three statues stand in a row. One always tells truth, one always lies, one answers randomly. A plaque reads: "Which of us holds the way forward?"',
    solution: 'Ask the left statue: "If I asked the middle statue which path is safe, what would it say?" Then do the opposite.',
    hints: ['The random one can be identified by asking the same question twice', 'The liar will always point you wrong — use them against themselves', 'Only one statue has worn hands from being touched'],
    dc: 13,
  },
  {
    id: 'alchemical_sequence',
    name: 'Alchemical Sequence',
    description: 'Seven vials of colored liquid sit in a rack. A note reads: "Red before blue, green after yellow, purple never with red, white between blue and green."',
    solution: 'Arrange the vials: Yellow, Green, White, Blue, Red, Purple. (Purple goes last since it cannot be with Red.)',
    hints: ['Write down each constraint and eliminate impossible positions', 'Start with the red-blue relationship — it locks two positions', 'The white vial is the anchor — it must sit between blue and green'],
    dc: 14,
  },
  {
    id: 'weight_puzzle',
    name: 'The Weighing Scales',
    description: 'Nine identical-looking coins. One is slightly heavier. You have a balance scale and two weighings.',
    solution: 'Weigh 3 vs 3. If equal, the heavy coin is in the remaining 3. If not, take the heavier group of 3. Second weighing: 1 vs 1 from the group of 3.',
    hints: ['Divide into groups of three — it is the only way with two weighings', 'The first weighing tells you which group of three has the heavy coin', 'If two coins balance, the third unweighed coin is the heavy one'],
    dc: 12,
  },
  {
    id: 'moonlight_puzzle',
    name: 'The Moonlight Chamber',
    description: 'A circular room with eight pillars. Each pillar has a rune that glows in moonlight. A shaft of moonlight from the ceiling only hits one pillar at a time. The door has eight symbols in a specific order.',
    solution: 'Use mirrors or reflective surfaces to redirect the moonlight to hit the pillars in the correct sequence.',
    hints: ['The shaft moves as the moon moves — you may need to wait or adjust mirrors', 'The sequence on the door matches a constellation visible through the ceiling', 'Your shield or a polished blade can serve as a mirror'],
    dc: 13,
  },
  {
    id: 'echo_chamber',
    name: 'The Echo Chamber',
    description: 'A cavern where sounds echo in strange patterns. Words spoken in one spot are repeated at another. A locked door has a mouth-shaped opening.',
    solution: 'Stand in different positions and speak the password fragments that echo back — the correct order is revealed by the echo pattern.',
    hints: ['Listen carefully to where echoes come from — each position reveals a different word', 'The echoes get louder when you are standing in the correct spot', 'Try singing or humming — the room responds to melody, not just words'],
    dc: 11,
  },
];

export function getPuzzle(id, random = Math.random) {
  return STRUCTURED_PUZZLES.find(p => p.id === id) || STRUCTURED_PUZZLES[Math.floor(random() * STRUCTURED_PUZZLES.length)];
}

export function getRandomPuzzle(random = Math.random) {
  return STRUCTURED_PUZZLES[Math.floor(random() * STRUCTURED_PUZZLES.length)];
}

// --- Scene Illustration Prompts (#15) ---
export function generateIllustrationPrompt(scene, character, location, weather) {
  const elements = [];
  if (character.name) elements.push(`${character.race} ${character.class} named ${character.name}`);
  if (location) elements.push(`in ${location}`);
  if (weather && weather !== 'clear') elements.push(`during ${weather} weather`);
  const context = elements.join(', ');
  return `Fantasy artwork, digital painting style, dramatic lighting: ${context}. Scene: ${scene || 'A lone adventurer stands at the threshold of an unknown journey.'}. Rich colors, painterly textures, atmospheric, high quality.`;
}

// ═══════════════════════════════════════════════════════════════
// BESTIARY — 50+ structured monsters with 5e-inspired stats
// ═══════════════════════════════════════════════════════════════
export const BESTIARY = {
  // CR 0–1
  goblin: { name: 'Goblin', cr: 0.25, hp: 7, ac: 13, stats: { str: 8, dex: 14, con: 10, int: 10, wis: 8, cha: 8 }, attacks: [{ name: 'Scimitar', hit: 4, damage: '1d6+2', type: 'slashing' }, { name: 'Shortbow', hit: 4, damage: '1d6+2', type: 'piercing', range: '80/320' }], abilities: ['Nimble Escape: Disengage or Hide as bonus action'], loot: 'common', biome: ['forest', 'dungeon', 'mountain'] },
  kobold: { name: 'Kobold', cr: 0.125, hp: 5, ac: 12, stats: { str: 7, dex: 15, con: 9, int: 8, wis: 7, cha: 8 }, attacks: [{ name: 'Dagger', hit: 4, damage: '1d4+2', type: 'piercing' }, { name: 'Sling', hit: 4, damage: '1d4+2', type: 'bludgeoning' }], abilities: ['Pack Tactics: Advantage if ally within 5ft', 'Sunlight Sensitivity'], loot: 'common', biome: ['dungeon', 'mountain', 'forest'] },
  skeleton: { name: 'Skeleton', cr: 0.25, hp: 13, ac: 13, stats: { str: 10, dex: 14, con: 15, int: 6, wis: 8, cha: 5 }, attacks: [{ name: 'Shortsword', hit: 4, damage: '1d6+2', type: 'piercing' }, { name: 'Shortbow', hit: 4, damage: '1d6+2', type: 'piercing' }], abilities: ['Vulnerable: bludgeoning', 'Immune: poison, exhaustion'], loot: 'common', biome: ['dungeon', 'ruins'] },
  zombie: { name: 'Zombie', cr: 0.25, hp: 22, ac: 8, stats: { str: 13, dex: 6, con: 16, int: 3, wis: 6, cha: 5 }, attacks: [{ name: 'Slam', hit: 3, damage: '1d6+1', type: 'bludgeoning' }], abilities: ['Undead Fortitude: DC 5+damage CON save to survive at 1 HP'], loot: 'common', biome: ['dungeon', 'swamp', 'ruins'] },
  wolf: { name: 'Wolf', cr: 0.25, hp: 11, ac: 13, stats: { str: 12, dex: 15, con: 12, int: 3, wis: 12, cha: 6 }, attacks: [{ name: 'Bite', hit: 4, damage: '2d4+2', type: 'piercing' }], abilities: ['Pack Tactics', 'Keen Hearing and Smell'], loot: 'common', biome: ['forest', 'mountain'] },
  bandit: { name: 'Bandit', cr: 0.125, hp: 11, ac: 12, stats: { str: 11, dex: 12, con: 12, int: 10, wis: 10, cha: 10 }, attacks: [{ name: 'Scimitar', hit: 3, damage: '1d6+1', type: 'slashing' }, { name: 'Light Crossbow', hit: 3, damage: '1d8+1', type: 'piercing' }], abilities: [], loot: 'common', biome: ['forest', 'town'] },
  giant_spider: { name: 'Giant Spider', cr: 1, hp: 26, ac: 14, stats: { str: 14, dex: 16, con: 12, int: 2, wis: 11, cha: 4 }, attacks: [{ name: 'Bite', hit: 5, damage: '1d8+3', type: 'piercing' }], abilities: ['Poison: DC 11 CON save or 2d8 poison', 'Web Walker', 'Spider Climb'], loot: 'uncommon', biome: ['forest', 'dungeon', 'swamp'] },
  giant_rat: { name: 'Giant Rat', cr: 0.125, hp: 7, ac: 12, stats: { str: 7, dex: 15, con: 11, int: 2, wis: 10, cha: 4 }, attacks: [{ name: 'Bite', hit: 4, damage: '1d4+2', type: 'piercing' }], abilities: ['Keen Smell', 'Pack Tactics'], loot: 'common', biome: ['dungeon', 'town', 'swamp'] },
  stirge: { name: 'Stirge', cr: 0.125, hp: 2, ac: 14, stats: { str: 4, dex: 16, con: 11, int: 2, wis: 8, cha: 6 }, attacks: [{ name: 'Blood Drain', hit: 5, damage: '1d4+3', type: 'piercing' }], abilities: ['Attaches on hit: auto 1d4+3 per turn until 10 damage dealt'], loot: 'common', biome: ['forest', 'swamp'] },
	  cockatrice: { name: 'Cockatrice', cr: 0.5, hp: 27, ac: 11, stats: { str: 6, dex: 12, con: 12, int: 2, wis: 13, cha: 5 }, attacks: [{ name: 'Bite', hit: 3, damage: '1d4+1', type: 'piercing' }], abilities: ['Petrifying Bite: DC 11 CON save or restrained; fail by 5+ becomes petrified for 24 hours'], loot: 'uncommon', biome: ['forest', 'swamp', 'mountain'] },
	  harpy: { name: 'Harpy', cr: 1, hp: 38, ac: 11, stats: { str: 12, dex: 13, con: 12, int: 7, wis: 10, cha: 13 }, attacks: [{ name: 'Claws', hit: 3, damage: '2d4+1', type: 'slashing' }, { name: 'Club', hit: 3, damage: '1d4+1', type: 'bludgeoning' }], abilities: ['Luring Song: 300ft radius, DC 11 WIS save or charmed and moves toward harpy', 'Fly 40ft'], loot: 'uncommon', biome: ['coastal', 'mountain'] },
	  ghoul: { name: 'Ghoul', cr: 1, hp: 22, ac: 12, stats: { str: 13, dex: 15, con: 10, int: 7, wis: 10, cha: 6 }, attacks: [{ name: 'Bite', hit: 2, damage: '2d6+2', type: 'piercing' }, { name: 'Claws', hit: 4, damage: '2d4+2', type: 'slashing' }], abilities: ['Paralyzing Claws: DC 10 CON save or paralyzed 1min (re-save each turn)', 'Turn Resistance'], loot: 'uncommon', biome: ['dungeon', 'swamp', 'ruins'] },
	  ochre_jelly: { name: 'Ochre Jelly', cr: 2, hp: 45, ac: 8, stats: { str: 15, dex: 6, con: 14, int: 2, wis: 6, cha: 1 }, attacks: [{ name: 'Pseudopod', hit: 4, damage: '1d6+2', type: 'bludgeoning' }], abilities: ['Split: Slashing/lightning damage splits into 2 smaller jellies (half HP each)', 'Amorphous: Can squeeze through 1-inch gaps', 'Spider Climb', 'Immune: lightning, slashing'], loot: 'uncommon', biome: ['dungeon', 'swamp'] },
	  rust_monster: { name: 'Rust Monster', cr: 0.5, hp: 27, ac: 14, stats: { str: 13, dex: 12, con: 13, int: 2, wis: 13, cha: 6 }, attacks: [{ name: 'Bite', hit: 3, damage: '1d8+2', type: 'piercing' }], abilities: ['Rust Metal: Nonmagical metal weapon hitting it corrodes (-1 damage per hit, destroyed at -5)', 'Iron Scent: Can smell ferrous metal within 60ft'], loot: 'uncommon', biome: ['dungeon', 'mountain'] },
	  shadow: { name: 'Shadow', cr: 0.5, hp: 16, ac: 12, stats: { str: 6, dex: 14, con: 13, int: 6, wis: 10, cha: 8 }, attacks: [{ name: 'Strength Drain', hit: 4, damage: '2d6+2', type: 'necrotic' }], abilities: ['Strength Drain: Hit reduces STR by 1d4 (dies at 0 STR, recovers after rest)', 'Amorphous', 'Incorporeal: Resist nonmagical B/P/S', 'Sunlight Weakness: Disadvantage in sunlight'], loot: 'uncommon', biome: ['dungeon', 'ruins'] },

  // CR 2–4
  ogre: { name: 'Ogre', cr: 2, hp: 59, ac: 11, stats: { str: 19, dex: 8, con: 16, int: 5, wis: 7, cha: 7 }, attacks: [{ name: 'Greatclub', hit: 6, damage: '2d8+4', type: 'bludgeoning' }, { name: 'Javelin', hit: 6, damage: '2d6+4', type: 'piercing', range: '30/120' }], abilities: [], loot: 'uncommon', biome: ['forest', 'mountain', 'dungeon'] },
  owlbear: { name: 'Owlbear', cr: 3, hp: 59, ac: 13, stats: { str: 20, dex: 12, con: 17, int: 3, wis: 12, cha: 7 }, attacks: [{ name: 'Beak', hit: 7, damage: '1d10+5', type: 'piercing' }, { name: 'Claws', hit: 7, damage: '2d8+5', type: 'slashing' }], abilities: ['Keen Sight and Smell'], loot: 'uncommon', biome: ['forest', 'mountain'] },
  mimic: { name: 'Mimic', cr: 2, hp: 58, ac: 12, stats: { str: 17, dex: 12, con: 15, int: 5, wis: 13, cha: 8 }, attacks: [{ name: 'Pseudopod', hit: 5, damage: '1d8+3', type: 'bludgeoning' }, { name: 'Bite', hit: 5, damage: '1d8+3', type: 'piercing' }], abilities: ['Adhesive: Grappled on hit, DC 13 escape', 'False Appearance: Indistinguishable from normal object', 'Grappler: Adv. vs grappled targets'], loot: 'uncommon', biome: ['dungeon', 'ruins'] },
  gelatinous_cube: { name: 'Gelatinous Cube', cr: 2, hp: 84, ac: 6, stats: { str: 14, dex: 3, con: 20, int: 1, wis: 6, cha: 1 }, attacks: [{ name: 'Engulf', hit: 4, damage: '3d6', type: 'acid' }], abilities: ['Transparent: DC 15 perception to notice', 'Engulfed: 3d6 acid/round, restrained'], loot: 'uncommon', biome: ['dungeon'] },
  wraith: { name: 'Wraith', cr: 5, hp: 67, ac: 13, stats: { str: 6, dex: 16, con: 16, int: 12, wis: 14, cha: 15 }, attacks: [{ name: 'Life Drain', hit: 6, damage: '4d8+3', type: 'necrotic' }], abilities: ['Incorporeal: Resist nonmagical B/P/S', 'Create Specter: Kills create new wraiths', 'Sunlight Sensitivity'], loot: 'rare', biome: ['dungeon', 'ruins', 'swamp'] },
  basilisk: { name: 'Basilisk', cr: 3, hp: 52, ac: 12, stats: { str: 16, dex: 8, con: 15, int: 2, wis: 8, cha: 7 }, attacks: [{ name: 'Bite', hit: 5, damage: '2d6+3', type: 'piercing' }], abilities: ['Petrifying Gaze: DC 12 CON or restrained→petrified'], loot: 'rare', biome: ['mountain', 'dungeon'] },
  displacer_beast: { name: 'Displacer Beast', cr: 3, hp: 85, ac: 13, stats: { str: 18, dex: 15, con: 16, int: 6, wis: 12, cha: 8 }, attacks: [{ name: 'Tentacle', hit: 6, damage: '1d6+4', type: 'bludgeoning' }], abilities: ['Displacement: Attacks have disadvantage', 'Avoidance: Adv. vs area effects'], loot: 'rare', biome: ['forest'] },

	  doppelganger: { name: 'Doppelganger', cr: 3, hp: 52, ac: 14, stats: { str: 11, dex: 18, con: 14, int: 11, wis: 12, cha: 14 }, attacks: [{ name: 'Slam', hit: 6, damage: '1d6+4', type: 'bludgeoning' }], abilities: ['Shapechanger: Polymorph into any humanoid (Medium/Small)', 'Read Thoughts: DC 11 WIS or surface thoughts revealed (60ft)', 'Surprise Attack: +3d6 damage vs surprised target (1st round)', 'Ambusher: Advantage on initiative'], loot: 'rare', biome: ['urban', 'dungeon'] },
	  phase_spider: { name: 'Phase Spider', cr: 3, hp: 32, ac: 13, stats: { str: 15, dex: 15, con: 12, int: 6, wis: 10, cha: 6 }, attacks: [{ name: 'Bite', hit: 4, damage: '1d10+2', type: 'piercing' }], abilities: ['Ethereal Jaunt: Bonus action to shift Ethereal/Material plane', 'Poison: DC 11 CON save or 4d8 poison and poisoned 1hr', 'Spider Climb'], loot: 'rare', biome: ['forest', 'dungeon'] },
	  banshee: { name: 'Banshee', cr: 4, hp: 58, ac: 12, stats: { str: 1, dex: 14, con: 10, int: 12, wis: 11, cha: 17 }, attacks: [{ name: 'Corrupting Touch', hit: 4, damage: '3d6+2', type: 'necrotic' }], abilities: ['Wail (1/day): All non-undead in 30ft DC 13 CON or drop to 0 HP', 'Horrifying Visage: DC 13 WIS or frightened 1min', 'Incorporeal: Resist nonmagical B/P/S, acid, fire', 'Detect Life: Sense living within 5 miles'], loot: 'rare', biome: ['coastal', 'ruins', 'swamp'] },
	  flameskull: { name: 'Flameskull', cr: 4, hp: 40, ac: 13, stats: { str: 1, dex: 17, con: 14, int: 16, wis: 10, cha: 11 }, attacks: [{ name: 'Fire Ray', hit: 5, damage: '3d6', type: 'fire', range: '30ft' }], abilities: ['Spellcasting: At-will mage hand; 3/day magic missile, shield; 1/day fireball (DC 13)', 'Rejuvenation: Returns in 1hr unless holy water/dispel magic/remove curse', 'Fly 40ft (hover)', 'Immune: fire, poison, necrotic, psychic', 'Magic Resistance'], loot: 'rare', biome: ['dungeon', 'ruins'] },
	  bulette: { name: 'Bulette', cr: 5, hp: 94, ac: 17, stats: { str: 19, dex: 11, con: 21, int: 2, wis: 10, cha: 5 }, attacks: [{ name: 'Bite', hit: 7, damage: '4d12+4', type: 'piercing' }], abilities: ['Deadly Leap: 30ft jump, 3d6+4 bludgeoning + prone, DC 16 DEX half (recharge 5-6)', 'Burrow 40ft', 'Standing Leap: High jump 15ft, long jump 30ft', 'Tremorsense 60ft'], loot: 'rare', biome: ['mountain', 'desert'] },
	  water_elemental: { name: 'Water Elemental', cr: 5, hp: 114, ac: 14, stats: { str: 18, dex: 14, con: 18, int: 5, wis: 10, cha: 8 }, attacks: [{ name: 'Slam (x2)', hit: 7, damage: '2d8+4', type: 'bludgeoning' }], abilities: ['Whelm: DC 15 STR or grappled + drowning; 2d8+4/round while grappled', 'Water Form: Can enter hostile space; move through 1-inch gaps', 'Freeze: Extra 1d6 cold damage and -15ft speed when hit by cold', 'Immune: poison, exhaustion, grappled, paralyzed, petrified, prone, restrained'], loot: 'rare', biome: ['coastal', 'swamp'] },
	  chimera: { name: 'Chimera', cr: 6, hp: 114, ac: 14, stats: { str: 19, dex: 11, con: 19, int: 3, wis: 14, cha: 10 }, attacks: [{ name: 'Bite', hit: 7, damage: '2d10+4', type: 'piercing' }, { name: 'Horns', hit: 7, damage: '1d12+4', type: 'bludgeoning' }, { name: 'Claws', hit: 7, damage: '2d6+4', type: 'slashing' }], abilities: ['Fire Breath: 15ft cone, 7d8 fire, DC 15 DEX half (recharge 5-6)', 'Fly 60ft', 'Three-Headed: Advantage on Perception checks'], loot: 'rare', biome: ['mountain'] },
	  invisible_stalker: { name: 'Invisible Stalker', cr: 6, hp: 104, ac: 14, stats: { str: 16, dex: 19, con: 14, int: 10, wis: 15, cha: 11 }, attacks: [{ name: 'Slam (x2)', hit: 6, damage: '2d6+3', type: 'bludgeoning' }], abilities: ['Permanent Invisibility: Always invisible, even when attacking', 'Faultless Tracker: Always knows direction and distance to quarry', 'Fly 50ft (hover)', 'Immune: poison, exhaustion, paralyzed, petrified, poisoned, prone'], loot: 'rare', biome: ['astral', 'urban'] },
	  cloaker: { name: 'Cloaker', cr: 8, hp: 78, ac: 14, stats: { str: 17, dex: 15, con: 12, int: 13, wis: 13, cha: 8 }, attacks: [{ name: 'Bite', hit: 6, damage: '2d6+3', type: 'piercing' }, { name: 'Tail', hit: 6, damage: '1d8+3', type: 'slashing' }], abilities: ['Moan: 60ft, DC 13 WIS or frightened 1min (1/creature per 24hr)', 'Phantasms: 3 illusory duplicates (AC 12), deal 2d8 psychic when destroyed', 'False Appearance: Looks like dark cloak while motionless', 'Fly 40ft'], loot: 'rare', biome: ['dungeon', 'mountain'] },
  // CR 5–8
  troll: { name: 'Troll', cr: 5, hp: 84, ac: 15, stats: { str: 18, dex: 13, con: 20, int: 7, wis: 9, cha: 7 }, attacks: [{ name: 'Bite', hit: 7, damage: '1d6+4', type: 'piercing' }, { name: 'Claw (x2)', hit: 7, damage: '2d6+4', type: 'slashing' }], abilities: ['Regeneration: 10 HP/round (acid/fire stops)', 'Keen Smell'], loot: 'rare', biome: ['forest', 'mountain', 'swamp'] },
  young_dragon: { name: 'Young Dragon', cr: 6, hp: 133, ac: 18, stats: { str: 21, dex: 10, con: 19, int: 14, wis: 11, cha: 16 }, attacks: [{ name: 'Bite', hit: 8, damage: '2d10+5', type: 'piercing' }, { name: 'Claw', hit: 8, damage: '2d6+5', type: 'slashing' }, { name: 'Breath Weapon', hit: 0, damage: '12d6', type: 'varies (DC 15 DEX)' }], abilities: ['Breath Weapon: 30ft cone, DC 15 DEX for half, recharge 5-6', 'Elemental Resistance (matching color)', 'Fly 80ft'], loot: 'epic', biome: ['mountain', 'forest'] },
  medusa: { name: 'Medusa', cr: 6, hp: 127, ac: 15, stats: { str: 10, dex: 15, con: 16, int: 12, wis: 13, cha: 15 }, attacks: [{ name: 'Snake Hair', hit: 5, damage: '1d4+2', type: 'piercing' }, { name: 'Shortsword', hit: 5, damage: '1d6+2', type: 'piercing' }], abilities: ['Petrifying Gaze: DC 14 CON save or petrified (30ft)', 'Snake Hair: 1d4+2 piercing + DC 14 CON or poisoned'], loot: 'rare', biome: ['dungeon', 'ruins'] },
  mind_flayer: { name: 'Mind Flayer', cr: 7, hp: 71, ac: 15, stats: { str: 11, dex: 12, con: 12, int: 19, wis: 17, cha: 17 }, attacks: [{ name: 'Tentacles', hit: 7, damage: '2d10+4', type: 'psychic' }, { name: 'Extract Brain', hit: 0, damage: '10d10', type: 'piercing' }], abilities: ['Mind Blast: 60ft cone, DC 15 INT or stunned 1min', 'Telepathy 120ft', 'Magic Resistance', 'Extract Brain: insta-kill stunned target at 0 HP'], loot: 'epic', biome: ['dungeon'] },
  golem_stone: { name: 'Stone Golem', cr: 10, hp: 178, ac: 17, stats: { str: 22, dex: 9, con: 20, int: 3, wis: 11, cha: 1 }, attacks: [{ name: 'Slam (x2)', hit: 10, damage: '3d8+6', type: 'bludgeoning' }], abilities: ['Immutable Form: Immune to form-changing spells', 'Magic Resistance', 'Immune: poison, psychic, nonmagical B/P/S not adamantine', 'Slow: 10ft radius, DC 17 WIS save or slowed 1min'], loot: 'epic', biome: ['dungeon', 'ruins'] },
  vampire_spawn: { name: 'Vampire Spawn', cr: 5, hp: 82, ac: 15, stats: { str: 16, dex: 16, con: 16, int: 11, wis: 10, cha: 12 }, attacks: [{ name: 'Claws', hit: 6, damage: '2d4+3', type: 'slashing' }, { name: 'Bite', hit: 6, damage: '1d6+3', type: 'piercing' }], abilities: ['Regeneration: 10HP (radiant/sunlight stops)', 'Vampire Weaknesses: sunlight, running water, invitation', 'Spider Climb'], loot: 'rare', biome: ['dungeon', 'ruins', 'town'] },

  // CR 9+
  dragon_adult: { name: 'Adult Dragon', cr: 14, hp: 225, ac: 19, stats: { str: 25, dex: 10, con: 23, int: 16, wis: 13, cha: 19 }, attacks: [{ name: 'Bite', hit: 11, damage: '2d10+7', type: 'piercing' }, { name: 'Claw (x2)', hit: 11, damage: '2d6+7', type: 'slashing' }, { name: 'Tail', hit: 11, damage: '2d8+7', type: 'bludgeoning' }, { name: 'Breath Weapon', hit: 0, damage: '18d6', type: 'varies (DC 19 DEX)' }], abilities: ['Frightful Presence: DC 16 WIS or frightened', 'Legendary Resistance: 3/day', 'Breath Weapon: 60ft cone, DC 19, recharge 5-6'], legendary: [{ name: 'Detect', cost: 1, description: 'Make a Wisdom (Perception) check' }, { name: 'Tail Attack', cost: 1, description: 'Make one tail attack' }, { name: 'Wing Attack', cost: 2, description: 'Beat wings, 15ft radius, DC 20 DEX or knocked prone, then fly 40ft' }], lair: [{ name: 'Regional Effects', description: '1-mile radius: water sources poisoned, fog lightly obscures, ambient temperature shifts +20/-20 degrees' }, { name: 'Lair Action: Magma Geyser', description: 'Erupts in 20ft radius, DC 16 DEX or 4d6 fire' }, { name: 'Lair Action: Tremors', description: '30ft radius, DC 16 DEX or knocked prone and can\'t concentrate' }], loot: 'epic', biome: ['mountain'] },
  lich: { name: 'Lich', cr: 21, hp: 135, ac: 17, stats: { str: 11, dex: 16, con: 16, int: 20, wis: 14, cha: 16 }, attacks: [{ name: 'Paralyzing Touch', hit: 12, damage: '3d6', type: 'cold' }], abilities: ['Spellcasting: 1x9th, 1x8th, 2x7th, 3x6th, 3x5th spells', 'Legendary Resistance: 3/day', 'Rejuvenation: Returns in 1d10 days unless phylactery destroyed', 'Turn Resistance', 'Damage Immunities: poison, nonmagical B/P/S'], legendary: [{ name: 'Cantrip', cost: 1, description: 'Cast a cantrip' }, { name: 'Paralyzing Touch', cost: 1, description: 'Make one Paralyzing Touch attack' }, { name: 'Disrupt Life', cost: 3, description: '20ft radius, 6d6 necrotic, DC 18 CON for half' }], lair: [{ name: 'Lair Action: Soul Drain', description: 'Target regains no HP until it leaves lair' }, { name: 'Lair Action: Apparition', description: 'Spectral form deals 4d10 necrotic in line' }], loot: 'epic', biome: ['dungeon'] },
  beholder: { name: 'Beholder', cr: 13, hp: 180, ac: 18, stats: { str: 10, dex: 14, con: 18, int: 17, wis: 15, cha: 17 }, attacks: [{ name: 'Bite', hit: 5, damage: '4d6', type: 'piercing' }], abilities: ['Eye Rays: 6 random rays (charm/paralyze/fear/slow/enervation/telekinetic/petrification/disintegration/death/sleep), DC 16 saves', 'Antimagic Cone: 150ft cone, no magic functions', 'Legendary Resistance: 3/day'], legendary: [{ name: 'Eye Ray', cost: 1, description: 'Use one random eye ray' }], lair: [{ name: 'Lair Action: Eye Opens', description: 'Slimy, difficult terrain in 50ft radius' }, { name: 'Lair Action: Grasping Appendages', description: 'DC 15 STR or restrained by walls' }], loot: 'epic', biome: ['dungeon'] },
  pit_fiend: { name: 'Pit Fiend', cr: 20, hp: 300, ac: 19, stats: { str: 26, dex: 14, con: 24, int: 22, wis: 18, cha: 24 }, attacks: [{ name: 'Bite', hit: 14, damage: '4d6+8', type: 'piercing' }, { name: 'Claw (x2)', hit: 14, damage: '2d8+8', type: 'slashing' }, { name: 'Mace', hit: 14, damage: '2d6+8', type: 'bludgeoning' }, { name: 'Tail', hit: 14, damage: '3d10+8', type: 'bludgeoning' }], abilities: ['Fear Aura: 20ft DC 21 WIS or frightened', 'Magic Resistance', 'Fire Immunity, Cold Resist', 'At-will: fireball, hold monster, wall of fire'], legendary: [{ name: 'Detect', cost: 1, description: 'Perception or Insight check' }, { name: 'Tail Attack', cost: 1, description: 'One tail attack' }], loot: 'epic', biome: ['dungeon'] },
  giant: { name: 'Fire Giant', cr: 9, hp: 162, ac: 18, stats: { str: 25, dex: 9, con: 23, int: 10, wis: 14, cha: 13 }, attacks: [{ name: 'Greatsword (x2)', hit: 11, damage: '6d6+7', type: 'slashing' }, { name: 'Rock', hit: 11, damage: '4d10+7', type: 'bludgeoning', range: '60/240' }], abilities: ['Fire Immunity', 'Tactical: Can reposition allies'], loot: 'rare', biome: ['mountain'] },
  roc: { name: 'Roc', cr: 11, hp: 248, ac: 15, stats: { str: 28, dex: 10, con: 20, int: 3, wis: 10, cha: 9 }, attacks: [{ name: 'Beak', hit: 13, damage: '4d8+9', type: 'piercing' }, { name: 'Talons', hit: 13, damage: '4d6+9', type: 'slashing' }], abilities: ['Keen Sight', 'Grapple: Grabs on talon hit, can carry Huge creatures', 'Fly 120ft'], loot: 'rare', biome: ['mountain'] },
	  young_shadow_dragon: { name: 'Young Shadow Dragon', cr: 13, hp: 178, ac: 18, stats: { str: 23, dex: 10, con: 21, int: 14, wis: 11, cha: 19 }, attacks: [{ name: 'Bite', hit: 10, damage: '2d10+6', type: 'piercing' }, { name: 'Claw (x2)', hit: 10, damage: '2d6+6', type: 'slashing' }, { name: 'Shadow Breath', hit: 0, damage: '12d8', type: 'necrotic' }], abilities: ['Shadow Breath: 30ft cone, 12d8 necrotic, DC 18 DEX half; kills create shadows', 'Living Shadow: In dim light/darkness, resistance to all except force/psychic/radiant', 'Sunlight Sensitivity: Disadvantage in bright light', 'Fly 80ft', 'Stealth Expertise: +8 in dim light or darkness'], legendary: [{ name: 'Detect', cost: 1, description: 'Perception check' }, { name: 'Shadow Shift', cost: 2, description: 'Teleport 60ft between areas of shadow' }], lair: [{ name: 'Lair Action: Shadow Meld', description: 'Merge with shadows, cannot be targeted until it emerges' }, { name: 'Lair Action: Grasping Shadows', description: 'DC 15 STR or restrained by shadow tendrils' }], loot: 'epic', biome: ['underdark', 'dungeon', 'mountain'] },
	  death_knight: { name: 'Death Knight', cr: 17, hp: 180, ac: 20, stats: { str: 20, dex: 11, con: 20, int: 12, wis: 16, cha: 18 }, attacks: [{ name: 'Longsword (x3)', hit: 11, damage: '1d8+5', type: 'slashing' }], abilities: ['Hellfire Orb: 120ft, 20ft radius, 10d6 fire + 10d6 necrotic, DC 18 DEX half (1/day)', 'Marshal Undead: All undead allies in 60ft get +2 attack and +1d6 damage', 'Magic Resistance', 'Spellcasting: 3/day command, hold person, dispel magic; 1/day banishment, wall of fire', 'Immune: poison, exhaustion; Resist: necrotic, nonmagical B/P/S'], legendary: [{ name: 'Cantrip', cost: 1, description: 'Cast a cantrip' }, { name: 'Longsword', cost: 1, description: 'Make one longsword attack' }, { name: 'Marshal Attack', cost: 2, description: 'An undead ally in 30ft makes one attack' }], loot: 'epic', biome: ['dungeon', 'ruins'] },
	  demilich: { name: 'Demilich', cr: 18, hp: 80, ac: 20, stats: { str: 1, dex: 20, con: 10, int: 20, wis: 17, cha: 20 }, attacks: [{ name: 'Soul Drain', hit: 0, damage: '10d8', type: 'necrotic' }], abilities: ['Soul Drain: 30ft, DC 19 CON or soul trapped in gem (death if all gems filled)', 'Howl: 30ft, DC 15 CON or frightened; fail by 5+ drop to 0 HP', 'Legendary Resistance: 3/day', 'Fly 30ft (hover)', 'Incorporeal: Resist nonmagical B/P/S; Immune: necrotic, poison, psychic, all conditions', 'Avoidance: Advantage vs area effects and spells', 'Turn Immunity'], legendary: [{ name: 'Cantrip', cost: 1, description: 'Cast a cantrip' }, { name: 'Energy Drain', cost: 1, description: 'Target loses highest-level spell slot' }, { name: 'Curse', cost: 2, description: 'DC 19 WIS or disadvantage on all rolls until end of next turn' }], lair: [{ name: 'Lair Action: Antimagic Field', description: '60ft antimagic field until next lair action' }, { name: 'Lair Action: Soul Wail', description: 'All non-undead 30ft DC 15 CON or 4d8 psychic + stunned 1 round' }], loot: 'epic', biome: ['dungeon', 'astral'] },
  // Biome & Sci-Fi encounter extensions
  dire_wolf: { name: 'Dire Wolf', cr: 1, hp: 37, ac: 14, stats: { str: 17, dex: 15, con: 15, int: 3, wis: 12, cha: 7 }, attacks: [{ name: 'Bite', hit: 5, damage: '2d6+3', type: 'piercing' }], abilities: ['Pack Tactics', 'Trip: DC 13 STR or prone'], loot: 'common', biome: ['forest', 'mountain'] },
  treant: { name: 'Treant', cr: 9, hp: 138, ac: 16, stats: { str: 23, dex: 8, con: 21, int: 12, wis: 16, cha: 12 }, attacks: [{ name: 'Slam', hit: 10, damage: '3d6+6', type: 'bludgeoning' }], abilities: ['Animate Trees (1/day)', 'Vulnerable: fire'], loot: 'rare', biome: ['forest'] },
  darkmantle: { name: 'Darkmantle', cr: 0.5, hp: 22, ac: 11, stats: { str: 16, dex: 12, con: 13, int: 2, wis: 10, cha: 5 }, attacks: [{ name: 'Crush', hit: 5, damage: '1d6+3', type: 'bludgeoning' }], abilities: ['Darkness Aura (1/day)'], loot: 'common', biome: ['cave', 'dungeon'] },
  black_pudding: { name: 'Black Pudding', cr: 4, hp: 85, ac: 7, stats: { str: 16, dex: 5, con: 16, int: 1, wis: 6, cha: 1 }, attacks: [{ name: 'Pseudopod', hit: 5, damage: '1d6+3', type: 'acid' }], abilities: ['Corrosive Form', 'Split on slashing/lightning'], loot: 'uncommon', biome: ['cave', 'dungeon'] },
  manticore: { name: 'Manticore', cr: 3, hp: 68, ac: 14, stats: { str: 17, dex: 16, con: 17, int: 7, wis: 12, cha: 8 }, attacks: [{ name: 'Tail Spike', hit: 5, damage: '1d8+3', type: 'piercing' }, { name: 'Claw', hit: 5, damage: '1d6+3', type: 'slashing' }], abilities: ['Fly 50ft', 'Tail Spike Volley'], loot: 'uncommon', biome: ['mountain'] },
  black_dragon: { name: 'Young Black Dragon', cr: 7, hp: 127, ac: 18, stats: { str: 19, dex: 14, con: 17, int: 12, wis: 11, cha: 15 }, attacks: [{ name: 'Bite', hit: 7, damage: '2d10+4', type: 'piercing' }, { name: 'Acid Breath', hit: 0, damage: '11d8', type: 'acid' }], abilities: ['Acid Immunity', 'Amphibious', 'Fly 80ft'], loot: 'rare', biome: ['swamp'] },
  hydra: { name: 'Hydra', cr: 8, hp: 172, ac: 15, stats: { str: 20, dex: 12, con: 20, int: 2, wis: 10, cha: 7 }, attacks: [{ name: 'Multi-Bite', hit: 8, damage: '1d10+5', type: 'piercing' }], abilities: ['Multiple Heads', 'Reactive Heads'], loot: 'rare', biome: ['swamp'] },
  will_o_wisp: { name: "Will-o'-Wisp", cr: 2, hp: 22, ac: 19, stats: { str: 1, dex: 28, con: 10, int: 13, wis: 14, cha: 11 }, attacks: [{ name: 'Shock', hit: 4, damage: '2d8', type: 'lightning' }], abilities: ['Invisibility', 'Consume Life'], loot: 'uncommon', biome: ['swamp'] },
  shambling_mound: { name: 'Shambling Mound', cr: 5, hp: 136, ac: 15, stats: { str: 18, dex: 8, con: 16, int: 5, wis: 10, cha: 5 }, attacks: [{ name: 'Slam', hit: 7, damage: '2d8+4', type: 'bludgeoning' }], abilities: ['Lightning Absorption', 'Engulf'], loot: 'rare', biome: ['swamp', 'forest'] },
  green_hag: { name: 'Green Hag', cr: 3, hp: 82, ac: 17, stats: { str: 18, dex: 12, con: 16, int: 13, wis: 14, cha: 14 }, attacks: [{ name: 'Claws', hit: 6, damage: '2d8+4', type: 'slashing' }], abilities: ['Illusory Appearance', 'Mimicry'], loot: 'uncommon', biome: ['swamp', 'forest'] },
  lizardfolk: { name: 'Lizardfolk Stalker', cr: 0.5, hp: 22, ac: 15, stats: { str: 15, dex: 10, con: 13, int: 7, wis: 12, cha: 7 }, attacks: [{ name: 'Bite', hit: 4, damage: '1d6+2', type: 'piercing' }], abilities: ['Hold Breath', 'Heavy Armor Scale'], loot: 'common', biome: ['swamp', 'coastal'] },
  fire_elemental: { name: 'Fire Elemental', cr: 5, hp: 102, ac: 13, stats: { str: 10, dex: 17, con: 16, int: 6, wis: 10, cha: 7 }, attacks: [{ name: 'Touch', hit: 6, damage: '2d6+3', type: 'fire' }], abilities: ['Fire Form: Ignites targets', 'Immune: fire, poison'], loot: 'rare', biome: ['desert', 'mountain'] },
  young_blue_dragon: { name: 'Young Blue Dragon', cr: 9, hp: 152, ac: 18, stats: { str: 21, dex: 10, con: 19, int: 14, wis: 13, cha: 17 }, attacks: [{ name: 'Bite', hit: 9, damage: '2d10+5', type: 'piercing' }, { name: 'Lightning Breath', hit: 0, damage: '10d10', type: 'lightning' }], abilities: ['Lightning Immunity', 'Burrow 20ft', 'Fly 80ft'], loot: 'epic', biome: ['desert'] },
  mummy: { name: 'Mummy Guardian', cr: 3, hp: 58, ac: 11, stats: { str: 16, dex: 8, con: 15, int: 6, wis: 10, cha: 12 }, attacks: [{ name: 'Rotting Fist', hit: 5, damage: '2d6+3', type: 'bludgeoning' }], abilities: ['Mummy Rot: Curse blocks healing', 'Dreadful Glare'], loot: 'uncommon', biome: ['desert', 'ruins'] },
  assassin: { name: 'Shadow Assassin', cr: 8, hp: 78, ac: 15, stats: { str: 11, dex: 16, con: 14, int: 13, wis: 11, cha: 10 }, attacks: [{ name: 'Shortsword', hit: 6, damage: '1d6+3', type: 'piercing' }], abilities: ['Assassinate', 'Sneak Attack 4d6'], loot: 'rare', biome: ['urban'] },
  succubus: { name: 'Alluring Fiend', cr: 4, hp: 66, ac: 15, stats: { str: 8, dex: 17, con: 13, int: 15, wis: 12, cha: 20 }, attacks: [{ name: 'Claw', hit: 5, damage: '1d6+3', type: 'slashing' }], abilities: ['Charm (DC 15 WIS)', 'Draining Kiss', 'Shapechanger'], loot: 'rare', biome: ['urban', 'dungeon'] },
  rakshasa: { name: 'Rakshasa Syndicate Envoy', cr: 13, hp: 110, ac: 16, stats: { str: 14, dex: 17, con: 18, int: 13, wis: 16, cha: 20 }, attacks: [{ name: 'Claw', hit: 7, damage: '2d6+2', type: 'slashing' }], abilities: ['Limited Magic Immunity', 'Innately Enchanted'], loot: 'epic', biome: ['urban'] },
  vampire: { name: 'Crimson Vampire', cr: 13, hp: 144, ac: 16, stats: { str: 18, dex: 18, con: 18, int: 17, wis: 15, cha: 18 }, attacks: [{ name: 'Unarmed Strike', hit: 9, damage: '1d8+4', type: 'bludgeoning' }, { name: 'Bite', hit: 9, damage: '1d6+4', type: 'piercing' }], abilities: ['Regeneration', 'Shapechanger', 'Charm'], loot: 'epic', biome: ['urban', 'ruins'] },
  young_bronze_dragon: { name: 'Young Bronze Dragon', cr: 8, hp: 142, ac: 18, stats: { str: 21, dex: 10, con: 19, int: 14, wis: 13, cha: 17 }, attacks: [{ name: 'Bite', hit: 8, damage: '2d10+5', type: 'piercing' }, { name: 'Lightning Breath', hit: 0, damage: '10d10', type: 'lightning' }], abilities: ['Amphibious', 'Repulsion Breath', 'Fly 80ft'], loot: 'rare', biome: ['coastal'] },
  ghost_ship: { name: 'Specter Mariner', cr: 3, hp: 45, ac: 13, stats: { str: 10, dex: 16, con: 12, int: 10, wis: 12, cha: 14 }, attacks: [{ name: 'Spectral Sabre', hit: 5, damage: '2d6+3', type: 'necrotic' }], abilities: ['Incorporeal', 'Chilling Mist'], loot: 'rare', biome: ['coastal'] },
  golem: { name: 'Clay Golem', cr: 9, hp: 133, ac: 14, stats: { str: 20, dex: 9, con: 18, int: 3, wis: 8, cha: 1 }, attacks: [{ name: 'Slam', hit: 8, damage: '2d10+5', type: 'bludgeoning' }], abilities: ['Acid Absorption', 'Haste', 'Immutable Form'], loot: 'rare', biome: ['ruins', 'dungeon'] },
  stone_giant: { name: 'Stone Giant', cr: 7, hp: 126, ac: 17, stats: { str: 23, dex: 15, con: 20, int: 10, wis: 12, cha: 9 }, attacks: [{ name: 'Greatclub', hit: 9, damage: '3d8+6', type: 'bludgeoning' }, { name: 'Rock', hit: 9, damage: '4d10+6', type: 'bludgeoning' }], abilities: ['Stone Camouflage', 'Rock Catching'], loot: 'rare', biome: ['ruins', 'mountain'] },
  chrome_stalker: { name: 'Chrome Stalker Unit', cr: 2, hp: 44, ac: 15, stats: { str: 14, dex: 18, con: 14, int: 10, wis: 12, cha: 6 }, attacks: [{ name: 'Vibroblade', hit: 6, damage: '2d6+3', type: 'slashing' }], abilities: ['Cloaking Lattice', 'Nanite Bloom Risk'], loot: 'uncommon', biome: ['scifi'] },
  nanite_swarm: { name: 'Helios Nanite Swarm', cr: 1, hp: 28, ac: 13, stats: { str: 6, dex: 16, con: 12, int: 4, wis: 10, cha: 4 }, attacks: [{ name: 'Micro-Shear', hit: 5, damage: '2d4+2', type: 'lightning' }], abilities: ['Swarm', 'Infusion Exposure'], loot: 'common', biome: ['scifi'] },
  rift_automaton: { name: 'Rift-Core Automaton', cr: 4, hp: 74, ac: 17, stats: { str: 18, dex: 12, con: 18, int: 8, wis: 10, cha: 5 }, attacks: [{ name: 'Plasma Fist', hit: 7, damage: '2d8+4', type: 'lightning' }], abilities: ['Shield Matrix', 'Overcharge Pulse'], loot: 'rare', biome: ['scifi'] },
  cyber_hound: { name: 'Directorate Cyber-Hound', cr: 1, hp: 24, ac: 14, stats: { str: 14, dex: 16, con: 13, int: 6, wis: 14, cha: 6 }, attacks: [{ name: 'Arc Fang', hit: 5, damage: '1d8+3', type: 'piercing' }], abilities: ['Target Lock', 'Pack Pounce'], loot: 'common', biome: ['scifi'] },
  arcology_warden: { name: 'Arcology Warden Exosuit', cr: 6, hp: 112, ac: 18, stats: { str: 19, dex: 14, con: 17, int: 14, wis: 12, cha: 11 }, attacks: [{ name: 'Shock Glaive', hit: 8, damage: '2d8+4', type: 'lightning' }], abilities: ['Tactical Barrier', 'Stun Baton (DC 14 CON)'], loot: 'rare', biome: ['scifi'] },
};

export function getMonster(name) {
  return BESTIARY[name?.toLowerCase().replace(/[^a-z0-9]+/g, '_')] || null;
}

export function getMonstersByBiome(biome, crMax = 30) {
  return Object.entries(BESTIARY).filter(([, m]) => m.biome.includes(biome) && m.cr <= crMax).map(([k]) => k);
}

export function getRandomMonster(biome = 'forest', crMax = 5, random = Math.random) {
  const pool = getMonstersByBiome(biome, crMax);
  if (!pool.length) return BESTIARY.goblin;
  return BESTIARY[pool[Math.floor(random() * pool.length)]];
}

// ═══════════════════════════════════════════════════════════════
// SPELL COMPENDIUM — 100+ spells with full descriptions
// ═══════════════════════════════════════════════════════════════
export const SPELL_COMPENDIUM = {
  // Cantrips
  fire_bolt: { name: 'Fire Bolt', level: 0, school: 'evocation', castingTime: '1 action', range: '120ft', components: 'V, S', duration: 'Instantaneous', description: 'Hurl a mote of fire at a target. Ranged spell attack for 1d10 fire damage. Ignites flammable objects.', classes: ['wizard', 'sorcerer'] },
  ray_of_frost: { name: 'Ray of Frost', level: 0, school: 'evocation', castingTime: '1 action', range: '60ft', components: 'V, S', duration: 'Instantaneous', description: 'Frigid beam of blue-white light. Ranged spell attack for 1d8 cold damage. Target\'s speed reduced by 10ft for one round.', classes: ['wizard', 'sorcerer'] },
  mage_hand: { name: 'Mage Hand', level: 0, school: 'conjuration', castingTime: '1 action', range: '30ft', components: 'V, S', duration: '1 minute', description: 'Spectral floating hand. Can manipulate objects up to 10lbs, open containers, retrieve items. Cannot attack or activate magic items.', classes: ['wizard', 'sorcerer', 'bard'] },
  prestidigitation: { name: 'Prestidigitation', level: 0, school: 'transmutation', castingTime: '1 action', range: '10ft', components: 'V, S', duration: '1 hour', description: 'Minor magical trick: create a harmless sensory effect, light/snuff a candle, clean/soil an object, chill/warm/flavor material, make a mark appear.', classes: ['wizard', 'sorcerer', 'bard'] },
  minor_illusion: { name: 'Minor Illusion', level: 0, school: 'illusion', castingTime: '1 action', range: '30ft', components: 'S, M', duration: '1 minute', description: 'Create a sound or static image of an object. Investigation check (DC = spell DC) reveals it as illusion.', classes: ['wizard', 'sorcerer', 'bard'] },
  sacred_flame: { name: 'Sacred Flame', level: 0, school: 'evocation', castingTime: '1 action', range: '60ft', components: 'V, S', duration: 'Instantaneous', description: 'Flame-like radiance descends. Target must pass DEX save or take 1d8 radiant damage. No benefit from cover.', classes: ['cleric'] },
  guidance: { name: 'Guidance', level: 0, school: 'divination', castingTime: '1 action', range: 'Touch', components: 'V, S', duration: 'Concentration, 1 minute', description: 'Touch a willing creature. Once before the spell ends, target can add 1d4 to one ability check.', classes: ['cleric', 'druid'] },
  eldritch_blast: { name: 'Eldritch Blast', level: 0, school: 'evocation', castingTime: '1 action', range: '120ft', components: 'V, S', duration: 'Instantaneous', description: 'Beam of crackling energy. Ranged spell attack for 1d10 force damage. Multiple beams at higher levels (2 at 5th, 3 at 11th, 4 at 17th).', classes: ['warlock'] },
  vicious_mockery: { name: 'Vicious Mockery', level: 0, school: 'enchantment', castingTime: '1 action', range: '60ft', components: 'V', duration: 'Instantaneous', description: 'Unleash a string of insults. Target WIS save or 1d4 psychic damage and disadvantage on next attack roll.', classes: ['bard'] },
  thorn_whip: { name: 'Thorn Whip', level: 0, school: 'transmutation', castingTime: '1 action', range: '30ft', components: 'V, S, M', duration: 'Instantaneous', description: 'Vine whip lashes out. Melee spell attack for 1d6 piercing damage. Pull Large or smaller target 10ft toward you.', classes: ['druid'] },

  // Level 1
  magic_missile: { name: 'Magic Missile', level: 1, school: 'evocation', castingTime: '1 action', range: '120ft', components: 'V, S', duration: 'Instantaneous', description: 'Three glowing darts of magical force. Each dart deals 1d4+1 force damage. Unerring — they always hit. +1 dart per slot level above 1st.', classes: ['wizard', 'sorcerer'] },
  shield: { name: 'Shield', level: 1, school: 'abjuration', castingTime: '1 reaction', range: 'Self', components: 'V, S', duration: '1 round', description: 'Invisible barrier of magical force. +5 AC until start of next turn, including against the triggering attack. Also blocks magic missile.', classes: ['wizard', 'sorcerer'] },
  cure_wounds: { name: 'Cure Wounds', level: 1, school: 'evocation', castingTime: '1 action', range: 'Touch', components: 'V, S', duration: 'Instantaneous', description: 'Healing energy flows through your hands. Restore 1d8 + spellcasting modifier HP. +1d8 per slot level above 1st.', classes: ['cleric', 'druid', 'bard', 'paladin', 'ranger'] },
  bless: { name: 'Bless', level: 1, school: 'enchantment', castingTime: '1 action', range: '30ft', components: 'V, S, M', duration: 'Concentration, 1 minute', description: 'Bless up to 3 creatures. They add 1d4 to all attack rolls and saving throws while the spell lasts. +1 target per slot level above 1st.', classes: ['cleric', 'paladin'] },
  burning_hands: { name: 'Burning Hands', level: 1, school: 'evocation', castingTime: '1 action', range: 'Self (15ft cone)', components: 'V, S', duration: 'Instantaneous', description: 'Sheet of flame from your fingertips. Each creature in 15ft cone takes 3d6 fire damage (DEX save half). +1d6 per slot level above 1st.', classes: ['wizard', 'sorcerer'] },
  charm_person: { name: 'Charm Person', level: 1, school: 'enchantment', castingTime: '1 action', range: '30ft', components: 'V, S', duration: '1 hour', description: 'Target WIS save or charmed: regards you as friendly acquaintance, advantage on social checks against them. Ends if you or allies harm it.', classes: ['wizard', 'sorcerer', 'bard', 'druid'] },
  sleep: { name: 'Sleep', level: 1, school: 'enchantment', castingTime: '1 action', range: '90ft', components: 'V, S, M', duration: '1 minute', description: 'Roll 5d8. Creatures within 20ft radius fall unconscious in ascending HP order until the total equals the roll. +2d8 per slot level above 1st.', classes: ['wizard', 'sorcerer', 'bard'] },
  detect_magic: { name: 'Detect Magic', level: 1, school: 'divination', castingTime: '1 action', range: 'Self', components: 'V, S', duration: 'Concentration, 10 min', description: 'Sense magic within 30ft. See a faint aura around visible magic items/effects. Learn the school of magic if any.', classes: ['wizard', 'sorcerer', 'cleric', 'druid', 'bard'] },
  mage_armor: { name: 'Mage Armor', level: 1, school: 'abjuration', castingTime: '1 action', range: 'Touch', components: 'V, S, M', duration: '8 hours', description: 'Protective magical force surrounds willing creature. Base AC becomes 13 + DEX modifier. Ends if target dons armor.', classes: ['wizard', 'sorcerer'] },
  healing_word: { name: 'Healing Word', level: 1, school: 'evocation', castingTime: '1 bonus action', range: '60ft', components: 'V', duration: 'Instantaneous', description: 'Quick healing at range. Restore 1d4 + spellcasting modifier HP. Cannot heal constructs or undead. +1d4 per slot level above 1st.', classes: ['cleric', 'druid', 'bard'] },
  guiding_bolt: { name: 'Guiding Bolt', level: 1, school: 'evocation', castingTime: '1 action', range: '120ft', components: 'V, S', duration: '1 round', description: 'Flash of light streaks toward target. Ranged spell attack for 4d6 radiant damage. Next attack roll against target before end of next turn has advantage. +1d6 per slot level above 1st.', classes: ['cleric'] },
  command: { name: 'Command', level: 1, school: 'enchantment', castingTime: '1 action', range: '60ft', components: 'V', duration: '1 round', description: 'Speak one-word command: Approach, Drop, Flee, Grovel, Halt. Target must pass WIS save or obey on its next turn. +1 target per slot level above 1st.', classes: ['cleric', 'paladin'] },
  faerie_fire: { name: 'Faerie Fire', level: 1, school: 'evocation', castingTime: '1 action', range: '60ft', components: 'V', duration: 'Concentration, 1 minute', description: 'Outline objects/creatures in 20ft cube in colored light (DEX save negates). Affected targets shed dim light 10ft, attacks against them have advantage, they cannot benefit from invisibility.', classes: ['druid', 'bard'] },
  thunderwave: { name: 'Thunderwave', level: 1, school: 'evocation', castingTime: '1 action', range: 'Self (15ft cube)', components: 'V, S', duration: 'Instantaneous', description: 'Sweep of thunderous force. Each creature in 15ft cube takes 2d8 thunder (CON save half) and is pushed 10ft away. Audible 300ft. +1d8 per slot level above 1st.', classes: ['wizard', 'sorcerer', 'druid', 'bard'] },
  disguise_self: { name: 'Disguise Self', level: 1, school: 'illusion', castingTime: '1 action', range: 'Self', components: 'V, S', duration: '1 hour', description: 'Change appearance including clothing, armor, weapons. Must keep same body plan. Investigation check (DC = spell DC) reveals illusion.', classes: ['wizard', 'sorcerer', 'bard'] },

  // Level 2
  invisibility: { name: 'Invisibility', level: 2, school: 'illusion', castingTime: '1 action', range: 'Touch', components: 'V, S, M', duration: 'Concentration, 1 hour', description: 'Touch a creature, it becomes invisible. Ends if target attacks or casts a spell. +1 target per slot level above 2nd.', classes: ['wizard', 'sorcerer', 'bard'] },
  misty_step: { name: 'Misty Step', level: 2, school: 'conjuration', castingTime: '1 bonus action', range: 'Self', components: 'V', duration: 'Instantaneous', description: 'Silver mist envelops you, you teleport up to 30ft to an unoccupied space you can see.', classes: ['wizard', 'sorcerer'] },
  scorching_ray: { name: 'Scorching Ray', level: 2, school: 'evocation', castingTime: '1 action', range: '120ft', components: 'V, S', duration: 'Instantaneous', description: 'Three rays of fire. Each ray is a ranged spell attack for 2d6 fire damage. Can target the same or different creatures. +1 ray per slot level above 2nd.', classes: ['wizard', 'sorcerer'] },
  mirror_image: { name: 'Mirror Image', level: 2, school: 'illusion', castingTime: '1 action', range: 'Self', components: 'V, S', duration: '1 minute', description: 'Three illusory duplicates. Each has AC 10 + DEX mod. When attacked, roll d20 — on 6+ a duplicate is hit instead. Duplicate destroyed when hit.', classes: ['wizard', 'sorcerer'] },
  spiritual_weapon: { name: 'Spiritual Weapon', level: 2, school: 'evocation', castingTime: '1 bonus action', range: '60ft', components: 'V, S', duration: '1 minute', description: 'Floating spectral weapon. Melee spell attack for 1d8+mod force damage as bonus action each turn. Move it 20ft. +1d8 per 2 slot levels.', classes: ['cleric'] },
  lesser_restoration: { name: 'Lesser Restoration', level: 2, school: 'abjuration', castingTime: '1 action', range: 'Touch', components: 'V, S', duration: 'Instantaneous', description: 'End one disease or one condition: blinded, deafened, paralyzed, or poisoned.', classes: ['cleric', 'druid', 'bard', 'paladin', 'ranger'] },
  hold_person: { name: 'Hold Person', level: 2, school: 'enchantment', castingTime: '1 action', range: '60ft', components: 'V, S, M', duration: 'Concentration, 1 minute', description: 'Target WIS save or paralyzed. Re-save at end of each turn. +1 target per slot level above 2nd. No effect on non-humanoids.', classes: ['cleric', 'wizard', 'sorcerer', 'druid', 'bard'] },
  darkness: { name: 'Darkness', level: 2, school: 'evocation', castingTime: '1 action', range: '60ft', components: 'V, M', duration: 'Concentration, 10 min', description: '15ft radius sphere of magical darkness. Darkvision cannot penetrate it. Non-magical light is extinguished. Dispels light spells of 2nd level or lower.', classes: ['wizard', 'sorcerer'] },
  pass_without_trace: { name: 'Pass Without Trace', level: 2, school: 'abjuration', castingTime: '1 action', range: 'Self', components: 'V, S, M', duration: 'Concentration, 1 hour', description: 'Veil of shadow and silence. You and allies within 30ft get +10 to Stealth checks. Cannot be tracked except by magical means.', classes: ['druid', 'ranger'] },
  silence: { name: 'Silence', level: 2, school: 'illusion', castingTime: '1 action', range: '120ft', components: 'V, S', duration: 'Concentration, 10 min', description: '20ft radius sphere of utter silence. No sound can be created within or pass through. Creatures inside are immune to thunder damage and deafened condition. Verbal spell components impossible inside.', classes: ['cleric', 'bard', 'ranger'] },
  suggestion: { name: 'Suggestion', level: 2, school: 'enchantment', castingTime: '1 action', range: '30ft', components: 'V, M', duration: 'Concentration, 8 hours', description: 'Speak a reasonable-sounding course of action (1-2 sentences). Target WIS save or follows it to the best of its ability. Ends if task is completed or becomes impossible.', classes: ['wizard', 'sorcerer', 'bard'] },
  web: { name: 'Web', level: 2, school: 'conjuration', castingTime: '1 action', range: '60ft', components: 'V, S, M', duration: 'Concentration, 1 hour', description: '20ft cube of thick, sticky webbing. Difficult terrain, lightly obscures. Creatures in area or entering must pass DEX save or restrained (STR check to escape). Flammable — burns away in 1 round dealing 2d4 fire.', classes: ['wizard', 'sorcerer'] },
  aid: { name: 'Aid', level: 2, school: 'abjuration', castingTime: '1 action', range: '30ft', components: 'V, S, M', duration: '8 hours', description: 'Up to 3 creatures gain 5 max and current HP for duration. +5 HP per slot level above 2nd.', classes: ['cleric', 'paladin'] },

  // Level 3
  fireball: { name: 'Fireball', level: 3, school: 'evocation', castingTime: '1 action', range: '150ft', components: 'V, S, M', duration: 'Instantaneous', description: 'Bright streak flashes then erupts in 20ft radius explosion. 8d6 fire damage, DEX save half. Spreads around corners, ignites flammable objects. +1d6 per slot level above 3rd.', classes: ['wizard', 'sorcerer'] },
  lightning_bolt: { name: 'Lightning Bolt', level: 3, school: 'evocation', castingTime: '1 action', range: 'Self (100ft line)', components: 'V, S, M', duration: 'Instantaneous', description: 'Stroke of lightning 100ft long, 5ft wide. 8d6 lightning damage, DEX save half. +1d6 per slot level above 3rd.', classes: ['wizard', 'sorcerer'] },
  fly: { name: 'Fly', level: 3, school: 'transmutation', castingTime: '1 action', range: 'Touch', components: 'V, S, M', duration: 'Concentration, 10 min', description: 'Grant 60ft fly speed to willing creature. +1 target per slot level above 3rd.', classes: ['wizard', 'sorcerer'] },
  counterspell: { name: 'Counterspell', level: 3, school: 'abjuration', castingTime: '1 reaction', range: '60ft', components: 'S', duration: 'Instantaneous', description: 'Interrupt a creature casting a spell. If spell is 3rd level or lower, auto-counters. 4th+ requires DC 10+spell level spellcasting check. Higher slot auto-counters same level.', classes: ['wizard', 'sorcerer'] },
  dispel_magic: { name: 'Dispel Magic', level: 3, school: 'abjuration', castingTime: '1 action', range: '120ft', components: 'V, S', duration: 'Instantaneous', description: 'End one spell on a creature/object. 3rd or lower auto-dispels. 4th+ requires DC 10+spell level spellcasting check. Higher slot auto-dispels same level.', classes: ['wizard', 'sorcerer', 'cleric', 'druid', 'bard'] },
  haste: { name: 'Haste', level: 3, school: 'transmutation', castingTime: '1 action', range: '30ft', components: 'V, S, M', duration: 'Concentration, 1 minute', description: 'Target gains: double speed, +2 AC, advantage on DEX saves, one additional action per turn (Attack, Dash, Disengage, Hide, or Use Object only). When spell ends, target is stunned for one round.', classes: ['wizard', 'sorcerer'] },
  slow: { name: 'Slow', level: 3, school: 'transmutation', castingTime: '1 action', range: '120ft', components: 'V, S, M', duration: 'Concentration, 1 minute', description: 'Up to 6 creatures in 40ft cube (WIS save negates). Speed halved, -2 AC and DEX saves, can\'t take reactions, only 1 action OR bonus action per turn (not both), only 1 attack per round. Re-save end of each turn.', classes: ['wizard', 'sorcerer'] },
  spirit_guardians: { name: 'Spirit Guardians', level: 3, school: 'conjuration', castingTime: '1 action', range: 'Self (15ft radius)', components: 'V, S, M', duration: 'Concentration, 10 min', description: 'Spectral spirits swirl protectively. Creatures of your choice treat area as difficult terrain. Hostile creatures entering or starting turn in area take 3d8 radiant/necrotic (WIS save half). +1d8 per slot level above 3rd.', classes: ['cleric'] },
  revivify: { name: 'Revivify', level: 3, school: 'conjuration', castingTime: '1 action', range: 'Touch', components: 'V, S, M (300gp diamond)', duration: 'Instantaneous', description: 'Return a creature that died within the last minute to life with 1 HP. Cannot restore missing body parts or cure non-magical diseases. Does not work on creatures that died of old age.', classes: ['cleric', 'paladin'] },
  speak_with_dead: { name: 'Speak With Dead', level: 3, school: 'necromancy', castingTime: '1 action', range: '10ft', components: 'V, S, M', duration: '10 minutes', description: 'Grant a corpse a semblance of life. It can answer up to 5 questions using what it knew in life. Answers are often cryptic. Corpse cannot speculate about the future. Must still have a mouth.', classes: ['cleric', 'bard'] },
  major_image: { name: 'Major Image', level: 3, school: 'illusion', castingTime: '1 action', range: '120ft', components: 'V, S, M', duration: 'Concentration, 10 min', description: 'Create a sound, image, or both — or a sequence of them. Includes smell, temperature, and other sensory effects. Physical interaction reveals it. 6th+ slot: permanent until dispelled.', classes: ['wizard', 'sorcerer', 'bard'] },
  protection_from_energy: { name: 'Protection from Energy', level: 3, school: 'abjuration', castingTime: '1 action', range: 'Touch', components: 'V, S', duration: 'Concentration, 1 hour', description: 'Touch a creature, grant resistance to acid, cold, fire, lightning, or thunder damage (choose one) for the duration.', classes: ['cleric', 'druid', 'wizard', 'sorcerer'] },

  // Level 4+
  dimension_door: { name: 'Dimension Door', level: 4, school: 'conjuration', castingTime: '1 action', range: '500ft', components: 'V', duration: 'Instantaneous', description: 'Teleport yourself and one willing creature (within 5ft) up to 500ft to a place you can visualize or describe by distance and direction. Arrive exactly at the spot desired or the nearest unoccupied space.', classes: ['wizard', 'sorcerer', 'bard'] },
  polymorph: { name: 'Polymorph', level: 4, school: 'transmutation', castingTime: '1 action', range: '60ft', components: 'V, S, M', duration: 'Concentration, 1 hour', description: 'Transform target into a beast of CR ≤ target\'s level (max CR 7). Target uses beast\'s stats (mental stats retained). Reverts at 0 beast HP. Unwilling target WIS save negates.', classes: ['wizard', 'sorcerer', 'druid', 'bard'] },
  greater_invisibility: { name: 'Greater Invisibility', level: 4, school: 'illusion', castingTime: '1 action', range: 'Touch', components: 'V, S', duration: 'Concentration, 1 minute', description: 'Target becomes invisible for the duration. Attacking or casting spells does NOT break invisibility.', classes: ['wizard', 'sorcerer', 'bard'] },
  wall_of_fire: { name: 'Wall of Fire', level: 4, school: 'evocation', castingTime: '1 action', range: '120ft', components: 'V, S, M', duration: 'Concentration, 1 minute', description: 'Create a wall of fire 60ft long, 20ft high, 1ft thick, or a ringed wall 20ft diameter. Creatures in area when it appears take 5d8 fire (DEX half). Creatures within 10ft of one side take 5d8 fire when they enter or end turn there. +1d8 per slot level above 4th.', classes: ['wizard', 'sorcerer', 'druid'] },
  cone_of_cold: { name: 'Cone of Cold', level: 5, school: 'evocation', castingTime: '1 action', range: 'Self (60ft cone)', components: 'V, S, M', duration: 'Instantaneous', description: 'Blast of cold air. 8d8 cold damage, CON save half. Creatures killed become frozen statues until thawed. +1d8 per slot above 5th.', classes: ['wizard', 'sorcerer'] },
  teleportation_circle: { name: 'Teleportation Circle', level: 5, school: 'conjuration', castingTime: '1 minute', range: '10ft', components: 'V, M (50gp chalk)', duration: '1 round', description: 'Draw a 10ft circle linked to a permanent teleportation circle you know. Portal opens and remains until end of your next turn. Any creature entering the portal instantly arrives within 5ft of the destination circle.', classes: ['wizard', 'sorcerer', 'bard'] },
  heal: { name: 'Heal', level: 6, school: 'evocation', castingTime: '1 action', range: '60ft', components: 'V, S', duration: 'Instantaneous', description: 'Flood a creature with healing energy. Restore 70 HP. Also cures blindness, deafness, and any diseases. No effect on constructs or undead.', classes: ['cleric', 'druid'] },
  chain_lightning: { name: 'Chain Lightning', level: 6, school: 'evocation', castingTime: '1 action', range: '150ft', components: 'V, S, M', duration: 'Instantaneous', description: 'Bolt of lightning arcs to up to 3 additional targets within 30ft of the primary target. 10d8 lightning damage, DEX save half. +1d8 per slot above 6th.', classes: ['wizard', 'sorcerer'] },
  disintegrate: { name: 'Disintegrate', level: 6, school: 'transmutation', castingTime: '1 action', range: '60ft', components: 'V, S, M', duration: 'Instantaneous', description: 'Thin green ray. Target takes 10d6+40 force damage (DEX negates). If reduced to 0 HP, target is disintegrated to dust. Automatically destroys Large or smaller nonmagical objects and creations of magical force.', classes: ['wizard', 'sorcerer'] },
  teleport: { name: 'Teleport', level: 7, school: 'conjuration', castingTime: '1 action', range: '10ft', components: 'V', duration: 'Instantaneous', description: 'Transport yourself and up to 8 willing creatures or one vehicle to a destination you know. Roll d100: permanent circle=auto, very familiar=01-05 off-target, seen casually=01-33 off-target/01-06 mishap, viewed once=01-43 off/01-12 mishap, description only=01-80 off/01-24 mishap, false destination=mishap or similar area.', classes: ['wizard', 'sorcerer', 'bard'] },
  power_word_kill: { name: 'Power Word Kill', level: 9, school: 'enchantment', castingTime: '1 action', range: '60ft', components: 'V', duration: 'Instantaneous', description: 'Speak a word of death. If target has ≤ 100 HP, it dies instantly. No save. No attack roll.', classes: ['wizard', 'sorcerer', 'bard'] },
  meteor_swarm: { name: 'Meteor Swarm', level: 9, school: 'evocation', castingTime: '1 action', range: '1 mile', components: 'V, S', duration: 'Instantaneous', description: 'Four 40ft-radius spheres plummet from the sky. Each deals 20d6 fire + 20d6 bludgeoning damage (DEX save half). A creature in overlapping spheres only rolls once.', classes: ['wizard', 'sorcerer'] },
  wish: { name: 'Wish', level: 9, school: 'conjuration', castingTime: '1 action', range: 'Self', components: 'V', duration: 'Instantaneous', description: 'Alter reality itself. Can duplicate any 8th-level or lower spell without components or cost. Can create one object worth ≤25,000gp, grant 20 creatures full healing + greater restoration, grant 10 creatures resistance to one damage type, or make 10 creatures immune to one spell/magical effect. Using Wish for anything else carries a 33% chance of never being able to cast Wish again and severe strength drain for 2d4 days.', classes: ['wizard', 'sorcerer'] },
  time_stop: { name: 'Time Stop', level: 9, school: 'transmutation', castingTime: '1 action', range: 'Self', components: 'V', duration: 'Instantaneous', description: 'Time stops for everyone but you. You take 1d4+1 additional turns. Cannot affect other creatures or objects worn/carried by them during stopped time. Ends if you move more than 1,000ft from your starting position or affect another creature.', classes: ['wizard', 'sorcerer'] },
};

export function getSpell(name) {
  return SPELL_COMPENDIUM[name?.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/\s+/g, '_')] || null;
}

export function getSpellsByLevel(level) {
  return Object.values(SPELL_COMPENDIUM).filter(s => s.level === level);
}

export function getSpellsByClass(className, maxLevel = 9) {
  return Object.values(SPELL_COMPENDIUM).filter(s => s.classes.includes(className?.toLowerCase()) && s.level <= maxLevel);
}

// ═══════════════════════════════════════════════════════════════
// LEGENDARY / LAIR ACTIONS
// ═══════════════════════════════════════════════════════════════
export function hasLegendaryActions(monsterName) {
  const monster = BESTIARY[monsterName?.toLowerCase().replace(/[^a-z0-9]+/g, '_')];
  return monster?.legendary?.length > 0 || false;
}

export function getLegendaryActions(monsterName) {
  const monster = BESTIARY[monsterName?.toLowerCase().replace(/[^a-z0-9]+/g, '_')];
  return monster?.legendary || [];
}

export function getLairActions(monsterName) {
  const monster = BESTIARY[monsterName?.toLowerCase().replace(/[^a-z0-9]+/g, '_')];
  return monster?.lair || [];
}

// ═══════════════════════════════════════════════════════════════
// INITIATIVE / COMBAT ROUND SYSTEM
// ═══════════════════════════════════════════════════════════════
export function rollInitiative(participants, dexMods = {}, random = Math.random) {
  return participants.map((name) => ({
    name,
    roll: Math.floor(random() * 20) + 1 + (dexMods[name] || 0),
    dexMod: dexMods[name] || 0,
  })).sort((a, b) => b.roll - a.roll);
}

export function getCombatRoundSummary(initiativeOrder, currentIndex, round) {
  return {
    round,
    currentTurn: initiativeOrder[currentIndex]?.name,
    order: initiativeOrder.map((p, i) => ({ ...p, isCurrent: i === currentIndex, hasGone: i < currentIndex })),
  };
}

// ═══════════════════════════════════════════════════════════════
// NPC SCHEDULES & TIME AWARENESS
// ═══════════════════════════════════════════════════════════════
export const NPC_SCHEDULE_TEMPLATES = {
  blacksmith: { morning: 'at forge', afternoon: 'at forge', evening: 'at tavern', night: 'at home sleeping' },
  merchant: { morning: 'opening shop', afternoon: 'at market stall', evening: 'counting coin at home', night: 'at home sleeping' },
  guard: { morning: 'at gate post', afternoon: 'patrolling streets', evening: 'at gate post', night: 'at watchtower' },
  priest: { morning: 'tending shrine', afternoon: 'counseling visitors', evening: 'evening prayers', night: 'at cloister sleeping' },
  innkeeper: { morning: 'preparing meals', afternoon: 'tending bar', evening: 'serving crowd', night: 'locking up' },
  noble: { morning: 'at estate', afternoon: 'at court', evening: 'attending dinner', night: 'at estate sleeping' },
  farmer: { morning: 'in fields', afternoon: 'in fields', evening: 'at home', night: 'at home sleeping' },
  hunter: { morning: 'checking traps', afternoon: 'tracking game', evening: 'skinning at camp', night: 'at camp' },
  scholar: { morning: 'in library', afternoon: 'in library', evening: 'writing by candlelight', night: 'sleeping at desk' },
  thief: { morning: 'sleeping', afternoon: 'scouting marks', evening: 'at tavern', night: 'working' },
};

export function getNpcLocation(npcRole, timeOfDay) {
  const template = NPC_SCHEDULE_TEMPLATES[npcRole] || NPC_SCHEDULE_TEMPLATES.merchant;
  return template[timeOfDay] || 'somewhere nearby';
}

// ═══════════════════════════════════════════════════════════════
// ALIGNMENT / MORAL AXIS SYSTEM
// ═══════════════════════════════════════════════════════════════
export const ALIGNMENTS = {
  lawful_good: { name: 'Lawful Good', lawChaos: 8, goodEvil: 9, description: 'Acts with honor, compassion, and respect for order. Crusader.' },
  neutral_good: { name: 'Neutral Good', lawChaos: 5, goodEvil: 8, description: 'Does good without bias toward or against order. Benefactor.' },
  chaotic_good: { name: 'Chaotic Good', lawChaos: 2, goodEvil: 8, description: 'Acts on conscience regardless of rules. Rebel.' },
  lawful_neutral: { name: 'Lawful Neutral', lawChaos: 8, goodEvil: 5, description: 'Follows the letter of the law above all. Judge.' },
  true_neutral: { name: 'True Neutral', lawChaos: 5, goodEvil: 5, description: 'Seeks balance. Acts naturally. Undecided.' },
  chaotic_neutral: { name: 'Chaotic Neutral', lawChaos: 2, goodEvil: 5, description: 'Follows whims. Values personal freedom. Free spirit.' },
  lawful_evil: { name: 'Lawful Evil', lawChaos: 8, goodEvil: 2, description: 'Uses order to exploit and dominate. Tyrant.' },
  neutral_evil: { name: 'Neutral Evil', lawChaos: 5, goodEvil: 2, description: 'Selfish and amoral. Does whatever they can get away with. Malefactor.' },
  chaotic_evil: { name: 'Chaotic Evil', lawChaos: 2, goodEvil: 1, description: 'Destructive, cruel, and unpredictable. Destroyer.' },
};

export function computeAlignment(lawChaosScore, goodEvilScore) {
  const lc = Math.max(1, Math.min(10, lawChaosScore));
  const ge = Math.max(1, Math.min(10, goodEvilScore));
  let alignment = 'true_neutral';
  if (lc >= 7 && ge >= 7) alignment = 'lawful_good';
  else if (lc >= 4 && lc <= 6 && ge >= 7) alignment = 'neutral_good';
  else if (lc <= 3 && ge >= 7) alignment = 'chaotic_good';
  else if (lc >= 7 && ge >= 4 && ge <= 6) alignment = 'lawful_neutral';
  else if (lc >= 4 && lc <= 6 && ge >= 4 && ge <= 6) alignment = 'true_neutral';
  else if (lc <= 3 && ge >= 4 && ge <= 6) alignment = 'chaotic_neutral';
  else if (lc >= 7 && ge <= 3) alignment = 'lawful_evil';
  else if (lc >= 4 && lc <= 6 && ge <= 3) alignment = 'neutral_evil';
  else if (lc <= 3 && ge <= 3) alignment = 'chaotic_evil';
  return { alignment, ...ALIGNMENTS[alignment], scores: { lawChaos: lc, goodEvil: ge } };
}

export function alignmentShift(currentLc, currentGe, action) {
  const shifts = {
    help_stranger: { lc: 0, ge: 1 },
    keep_promise: { lc: 1, ge: 1 },
    break_promise: { lc: -1, ge: -1 },
    kill_innocent: { lc: 0, ge: -2 },
    protect_innocent: { lc: 0, ge: 2 },
    steal: { lc: -1, ge: -1 },
    respect_authority: { lc: 1, ge: 0 },
    defy_tyranny: { lc: -1, ge: 1 },
    betray_ally: { lc: -1, ge: -2 },
    sacrifice_for_others: { lc: 0, ge: 2 },
    follow_law: { lc: 1, ge: 0 },
    cheat: { lc: -1, ge: -1 },
    show_mercy: { lc: 0, ge: 1 },
    torture: { lc: -2, ge: -2 },
    uphold_oath: { lc: 1, ge: 1 },
  };
  const shift = shifts[action] || { lc: 0, ge: 0 };
  return { lawChaos: Math.max(1, Math.min(10, currentLc + shift.lc)), goodEvil: Math.max(1, Math.min(10, currentGe + shift.ge)) };
}

// ═══════════════════════════════════════════════════════════════
// ECONOMY SIMULATION
// ═══════════════════════════════════════════════════════════════
export const ECONOMY = {
  regions: {
    farmlands: { basePrices: 1.0, exports: ['grain', 'livestock', 'cloth'], imports: ['metal', 'luxuries'], wealth: 'moderate' },
    mining_town: { basePrices: 1.2, exports: ['ore', 'gems', 'metal'], imports: ['grain', 'cloth'], wealth: 'prosperous' },
    port_city: { basePrices: 1.3, exports: ['fish', 'imported goods', 'spices'], imports: ['ore', 'grain'], wealth: 'wealthy' },
    frontier: { basePrices: 1.5, exports: ['furs', 'timber', 'monster parts'], imports: ['everything'], wealth: 'poor' },
    capital: { basePrices: 0.9, exports: ['crafted goods', 'luxuries', 'culture'], imports: ['raw materials'], wealth: 'opulent' },
    swamp_village: { basePrices: 1.4, exports: ['herbs', 'monster parts', 'peat'], imports: ['metal', 'grain'], wealth: 'poor' },
    mountain_hold: { basePrices: 1.1, exports: ['stone', 'gems', 'armor'], imports: ['grain', 'fish'], wealth: 'prosperous' },
    forest_outpost: { basePrices: 1.3, exports: ['timber', 'furs', 'herbs'], imports: ['metal', 'luxuries'], wealth: 'moderate' },
  },
  tradeGoods: {
    grain: { basePrice: 2, unit: 'sack', weight: '50lbs' },
    metal: { basePrice: 15, unit: 'ingot', weight: '10lbs' },
    gems: { basePrice: 100, unit: 'gem', weight: 'neg.' },
    furs: { basePrice: 20, unit: 'pelt', weight: '5lbs' },
    spices: { basePrice: 50, unit: 'pouch', weight: '1lb' },
    herbs: { basePrice: 10, unit: 'bundle', weight: '2lbs' },
    monster_parts: { basePrice: 30, unit: 'specimen', weight: '3lbs' },
    timber: { basePrice: 5, unit: 'log', weight: '100lbs' },
    cloth: { basePrice: 8, unit: 'bolt', weight: '10lbs' },
    fish: { basePrice: 3, unit: 'barrel', weight: '30lbs' },
    livestock: { basePrice: 25, unit: 'head', weight: 'varies' },
    luxuries: { basePrice: 200, unit: 'crate', weight: '20lbs' },
  },
};

export function getRegionPrices(regionName) {
  const region = ECONOMY.regions[regionName] || ECONOMY.regions.farmlands;
  const prices = {};
  for (const [good, def] of Object.entries(ECONOMY.tradeGoods)) {
    const isExport = region.exports.includes(good);
    const isImport = region.imports.includes(good);
    const scarcity = isImport ? 1.5 : isExport ? 0.7 : 1.0;
    prices[good] = Math.max(1, Math.floor(def.basePrice * scarcity * region.basePrices));
  }
  return prices;
}

export function simulatePriceFluctuation(basePrice, daysElapsed, random = Math.random) {
  const volatility = 0.15;
  const drift = (random() - 0.5) * volatility * Math.sqrt(daysElapsed);
  const shock = (random() < 0.05) ? (random() - 0.5) * 0.5 : 0;
  return Math.max(1, Math.floor(basePrice * (1 + drift + shock)));
}

// ═══════════════════════════════════════════════════════════════
// FACTION WARFARE SIMULATION
// ═══════════════════════════════════════════════════════════════
export const FACTION_ACTIONS = [
  { action: 'raid', description: 'Launch a raid against rival territory', aggressorBonus: 2, defenderPenalty: 1 },
  { action: 'fortify', description: 'Build defenses and prepare for attack', aggressorBonus: 0, defenderPenalty: -2 },
  { action: 'ally', description: 'Form an alliance with another faction', aggressorBonus: 0, defenderPenalty: 0, diplomatic: true },
  { action: 'espionage', description: 'Plant spies and gather intelligence', aggressorBonus: 1, defenderPenalty: 1 },
  { action: 'trade_war', description: 'Economic pressure and embargo', aggressorBonus: 1, defenderPenalty: 0, economic: true },
  { action: 'propaganda', description: 'Spread rumors to undermine reputation', aggressorBonus: 0, defenderPenalty: 1, social: true },
  { action: 'assassinate', description: 'Remove key leadership', aggressorBonus: 3, defenderPenalty: 2, risky: true },
  { action: 'recruit', description: 'Bolster forces with new members', aggressorBonus: -1, defenderPenalty: -1, internal: true },
  { action: 'expand', description: 'Expand territory into neutral ground', aggressorBonus: 0, defenderPenalty: 0, expansionist: true },
];

export function simulateFactionTurn(faction, allFactions, random = Math.random) {
  const action = FACTION_ACTIONS[Math.floor(random() * FACTION_ACTIONS.length)];
  const targetIdx = Math.floor(random() * allFactions.length);
  const target = allFactions[targetIdx];
  return {
    faction: faction.name,
    action: action.action,
    target: target.name !== faction.name ? target.name : null,
    description: target.name !== faction.name ? `${faction.name} ${action.description} against ${target.name}` : `${faction.name} focuses on ${action.action}`,
  };
}

// ═══════════════════════════════════════════════════════════════
// OVERLAND TRAVEL SYSTEM
// ═══════════════════════════════════════════════════════════════
export const TRAVEL = {
  paces: {
    fast: { speed: 1.33, perception: -5, stealth: false, description: 'Cover more ground quickly. -5 passive perception. No stealth.' },
    normal: { speed: 1.0, perception: 0, stealth: false, description: 'Steady travel pace. Normal perception.' },
    slow: { speed: 0.67, perception: 0, stealth: true, description: 'Move carefully. Can use stealth. Better foraging.' },
  },
  terrains: {
    road: { modifier: 1.0, difficulty: 'easy', milesPerDay: 24 },
    grassland: { modifier: 0.8, difficulty: 'moderate', milesPerDay: 18 },
    forest: { modifier: 0.6, difficulty: 'moderate', milesPerDay: 12 },
    hills: { modifier: 0.7, difficulty: 'moderate', milesPerDay: 14 },
    mountain: { modifier: 0.4, difficulty: 'hard', milesPerDay: 8 },
    swamp: { modifier: 0.3, difficulty: 'hard', milesPerDay: 6 },
    desert: { modifier: 0.5, difficulty: 'hard', milesPerDay: 10 },
    tundra: { modifier: 0.4, difficulty: 'hard', milesPerDay: 8 },
    water_river: { modifier: 1.2, difficulty: 'easy', milesPerDay: 30 },
    water_ocean: { modifier: 1.0, difficulty: 'moderate', milesPerDay: 48 },
  },
  foraging: {
    abundant: { dc: 10, rations: '2d6', water: 'plentiful' },
    moderate: { dc: 13, rations: '1d6', water: 'some sources' },
    scarce: { dc: 16, rations: '1d4', water: 'limited' },
    barren: { dc: 20, rations: '1', water: 'none' },
  },
};

export function getTravelDistance(pace, terrain, hours) {
  const paceMod = TRAVEL.paces[pace]?.speed || 1;
  const terrainMod = TRAVEL.terrains[terrain]?.modifier || 0.5;
  const baseSpeed = 3; // miles per hour base
  return Math.round(baseSpeed * paceMod * terrainMod * hours * 10) / 10;
}

export function getForagingDC(terrain) {
  const abundance = { road: 'moderate', grassland: 'abundant', forest: 'abundant', hills: 'moderate', mountain: 'scarce', swamp: 'moderate', desert: 'barren', tundra: 'scarce' };
  return TRAVEL.foraging[abundance[terrain] || 'moderate'];
}

export function checkNavigation(terrain, weather, hasMap) {
  let dc = 10;
  if (terrain === 'forest' || terrain === 'swamp') dc += 2;
  if (terrain === 'mountain') dc += 3;
  if (weather === 'fog' || weather === 'storm') dc += 3;
  if (hasMap) dc -= 5;
  return dc;
}

// ═══════════════════════════════════════════════════════════════
// CONTENT SAFETY / X-CARD SYSTEM
// ═══════════════════════════════════════════════════════════════
export const SAFETY_TOOLS = {
  xCard: { name: 'X-Card', description: 'Tap to immediately skip/rewind uncomfortable content. The AI will rewind to before the content and offer a different direction.', trigger: 'x-card' },
  openDoor: { name: 'Open Door', description: 'Players can leave or pause the game at any time with no explanation needed. Content boundaries are respected.', trigger: 'pause' },
  lines: { name: 'Lines & Veils', description: 'Lines: content that will never appear. Veils: content that can happen off-screen but not described in detail.', items: ['sexual violence', 'child harm', 'graphic torture', 'body horror', 'spiders'] },
  contentWarnings: { name: 'Content Warnings', description: 'The AI will warn before potentially disturbing content and offer to skip, veil, or proceed.', categories: ['horror', 'body horror', 'psychological horror', 'extreme violence', 'phobias'] },
};

export function isContentFlagged(narrative, flaggedTopics = []) {
  const lower = narrative.toLowerCase();
  const defaultFlags = ['sexual assault', 'rape', 'child abuse', 'torture of children'];
  const allFlags = [...defaultFlags, ...flaggedTopics];
  return allFlags.some(flag => lower.includes(flag));
}

export function getSafetyResponse(triggerType) {
  if (triggerType === 'x-card') return '✋ Content skipped. The story rewinds slightly. Let\'s go in a different direction.';
  if (triggerType === 'pause') return '⏸ Game paused. Take your time. Type "continue" when ready.';
  return 'Content boundary noted. Adjusting the narrative.';
}

// ═══════════════════════════════════════════════════════════════
// SESSION RECAP / AUTO-AUDIT
// ═══════════════════════════════════════════════════════════════
export function generateSessionRecap(history, turn, currentLocation, quests, character, companions) {
  let currentDay = 1;
  for (const entry of history.slice(-50)) {
    if (entry.type === 'day_break') currentDay++;
  }

  const recentActions = history.filter(h => h.type === 'action').slice(-8).map(h => h.text);
  const activeQuests = (quests?.active || []).map(q => q.title);
  const completedQuests = (quests?.completed || []).slice(-3).map(q => q.title);

  const recap = [];
  recap.push(`=== SESSION RECAP ===`);
  recap.push(`Character: ${character.name}, Level ${character.hp > 0 ? 'alive' : 'unconscious'}, HP ${character.hp}/${character.maxHp}`);
  recap.push(`Location: ${currentLocation} | Turn: ${turn} | Day: ${currentDay}`);
  if (companions?.length > 0) recap.push(`Companions: ${companions.map(c => c.name).join(', ')}`);
  if (activeQuests.length > 0) recap.push(`Active Quests: ${activeQuests.join('; ')}`);
  if (completedQuests.length > 0) recap.push(`Recently Completed: ${completedQuests.join('; ')}`);
  if (recentActions.length > 0) recap.push(`Recent Actions: ${recentActions.join(' > ')}`);
  recap.push(`========================`);

  return recap.join('\n');
}

export function generateWorldAudit(state) {
  const audit = [];
  audit.push('=== WORLD AUDIT ===');
  audit.push(`Act: ${state.act} | Tension: ${state.campaignArc?.tension || 0}/10`);
  if (state.campaignArc?.antagonistName) audit.push(`Antagonist: ${state.campaignArc.antagonistName}`);
  audit.push(`Factions: ${(state.factions || []).map(f => `${f.name}(${f.standing})`).join(', ') || 'none'}`);
  audit.push(`Weather: ${state.weather} | Time: ${state.timeOfDay}`);
  audit.push(`NPC Relations: ${Object.entries(state.npcMemory || {}).filter(([, m]) => Math.abs(m.relationship) >= 3).map(([n, m]) => `${n}(${m.relationship > 0 ? '+' : ''}${m.relationship})`).join(', ') || 'none significant'}`);
  audit.push(`Unresolved Choices: ${(state.playerChoices || []).filter(c => !c.resolved).length} pending`);
  audit.push(`Discovered Lore: ${(state.loreFragments || []).filter(l => l.found > 0).length} fragments`);
  if (Object.keys(state.legacyWorld || {}).length > 0) audit.push(`Legacy Events: ${Object.entries(state.legacyWorld).map(([k, v]) => `${k}=${v}`).join(', ')}`);
  audit.push('====================');
  return audit.join('\n');
}

// ═══════════════════════════════════════════════════════════════
// HOMEBREW TRANSPARENCY
// ═══════════════════════════════════════════════════════════════
export const OFFICIAL_RULES_SOURCES = ['PHB', 'DMG', 'MM', 'XGTE', 'TCE', 'FTOD', 'SCC', 'MPMM'];

export function isOfficialRule(ruleKey) {
  return OFFICIAL_RULES_SOURCES.some(src => ruleKey?.toUpperCase().includes(src));
}

export function markHomebrew(rule) {
  return { ...rule, homebrew: !isOfficialRule(rule.source), label: isOfficialRule(rule.source) ? 'RAW' : 'Homebrew' };
}
