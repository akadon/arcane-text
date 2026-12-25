import { STORY_CATALOG } from '../services/content/stories';
import { applyActiveModPacks } from '../services/mod-loader';

export const STORIES = [
  {
    id: 'kiara',
    title: "A Witch's Curse",
    author: 'Arcane Text',
    description: 'A mysterious stall appears in the market square. The old woman behind the counter smiles — she has been waiting for you. The kingdom of Tenma is dying, and the curse begins with a single choice.',
    difficulty: 'Medium',
    genre: 'Dark Fantasy',
    startLocation: 'Thornwall Market Square',
    image: null,
    pinned: {
      npcs: [
        { name: 'Lord Varen', role: 'quest giver, head of House Varen', location: 'Thornwall' },
        { name: 'High Warden Sylas', role: 'commander of the Wardens, monster hunters', location: 'Thornwall' },
      ],
      locations: [
        { name: 'The Sunken Cathedral', act: 2 },
        { name: 'The Ashen Keep', act: 3 },
      ],
      beats: [
        { description: 'Discover the truth about the royal bloodline', trigger: 'bloodline_revealed', act: 2 },
        { description: 'Confront the Shadow Court', trigger: 'shadow_court_confronted', act: 2 },
        { description: 'Final battle at the Ashen Keep', trigger: 'final_battle', act: 3 },
      ],
    },
    startPrompt: `You are the Game Master for a dark fantasy text adventure called "A Witch's Curse."

The world:
Tenma was once a prosperous kingdom blessed by the Light of Auren, a divine flame that protected the land. Fifty years ago, a witch's curse snuffed out the flame. The royal bloodline withered. Now the kingdom is fractured into warring houses, plagued by shadowspawn that emerge at night, and slowly dying.

Key locations: Thornwall (last safe city), The Sunken Cathedral, Blackwood Forest, The Ashen Keep (former royal seat), Dreadmarsh, The Gilded Port (pirate haven).

NPCs and factions: House Varen (noble survivors), The Wardens (monster hunters), The Shadow Court (cultists who worship the dark), The Free Blades (mercenary guild), The Crone of Thornwall Market (mysterious stallkeeper).

The player starts in Thornwall's bustling market square, standing before a peculiar stall draped in faded velvet and hung with strange talismans. An old woman with knowing eyes beckons them closer — she has something to offer, and a warning to give. Let them explore, make choices, and discover their connection to the witch's ancient curse.

Rules:
- You are the narrator. Describe what the player sees, hears, smells, and feels in rich sensory detail.
- Track locations, NPCs, items, and quests consistently.
- Include combat encounters with dice rolls when appropriate.
- Let player choices have real consequences.
- Record locations, NPCs, items, quests, and other state changes in the JSON state block described in the output format. Do not use square-bracket tags in the prose.
- Always end your response with a subtle nudge toward possible actions.`,
  },
  {
    id: 'open',
    title: 'Open World',
    author: 'Arcane Text',
    description: 'A blank canvas for your imagination. Describe any world you wish to explore, and the AI will bring it to life.',
    difficulty: 'Any',
    genre: 'Any',
    image: null,
    startPrompt: `You are the Game Master for an open-world text adventure. The player decides the setting and character.

Rules:
- First, ask the player what kind of world they want to explore and who their character is.
- Then build that world richly with locations, NPCs, quests, and threats.
- Track locations, NPCs, items, and quests consistently.
- Include combat encounters with dice rolls when appropriate.
- Let player choices have real consequences.
- Record locations, NPCs, items, quests, and other state changes in the JSON state block described in the output format. Do not use square-bracket tags in the prose.
- Always end your response with a subtle nudge toward possible actions.`,
  },
];

export const SEXES = [
  { id: 'male', label: 'Male', icon: '♂', desc: '' },
  { id: 'female', label: 'Female', icon: '♀', desc: '' },
  { id: 'nonbinary', label: 'Non-binary', icon: '⚥', desc: '' },
];

export const RACES = [
  { id: 'kitsune', name: 'Kitsune', desc: 'Clever foxfolk wrapped in silken tails and ember magic. +3 DEX, +2 CHA, +1 INT.', stats: { str: 0, dex: 3, con: 0, int: 1, wis: 0, cha: 2 }, bonus: 'Velvet Foxfire' },
  { id: 'wolfkin', name: 'Wolfkin', desc: 'Powerfully built lupine hunters guided by scent and loyalty. +3 STR, +2 CON, +1 WIS.', stats: { str: 3, dex: 0, con: 2, int: 0, wis: 1, cha: 0 }, bonus: 'Pack Scent & Fangs' },
  { id: 'felinid', name: 'Felinid', desc: 'Supple lynx and pantherid stalkers with razor claws. +3 DEX, +2 WIS, +1 CHA.', stats: { str: 0, dex: 3, con: 0, int: 0, wis: 2, cha: 1 }, bonus: 'Shadow Pounce' },
  { id: 'drakkin', name: 'Drakkin', desc: 'Horned dragonkin gleaming with armored scales and embers. +3 STR, +2 CHA, +1 CON.', stats: { str: 3, dex: 0, con: 1, int: 0, wis: 0, cha: 2 }, bonus: 'Draconic Scales' },
  { id: 'stagkin', name: 'Stagkin', desc: 'Antlered cervid mystics attuned to the deep groves. +2 CON, +2 WIS, +2 CHA.', stats: { str: 0, dex: 0, con: 2, int: 0, wis: 2, cha: 2 }, bonus: 'Sylvan Antlers' },
  { id: 'aven', name: 'Aven', desc: 'Sharp-eyed griffin and raptor folk with gleaming pinions. +3 DEX, +2 WIS, +1 STR.', stats: { str: 1, dex: 3, con: 0, int: 0, wis: 2, cha: 0 }, bonus: 'Pinion Glide' },
  { id: 'human', name: 'Human', desc: 'Adaptable and resourceful (great starting point for shifting forms). +1 to all stats.', stats: { str: 1, dex: 1, con: 1, int: 1, wis: 1, cha: 1 }, bonus: 'Versatile' },
  { id: 'elf', name: 'Elf', desc: 'Keen senses and ancient wisdom. +3 DEX, +2 INT.', stats: { str: 0, dex: 3, con: 0, int: 2, wis: 1, cha: 0 }, bonus: 'Keen Senses' },
  { id: 'dwarf', name: 'Dwarf', desc: 'Sturdy and resilient. +3 STR, +2 CON. +15 HP.', stats: { str: 3, dex: 0, con: 2, int: 1, wis: 2, cha: 0 }, bonus: 'Toughness +15 HP' },
  { id: 'half_elf', name: 'Half-Elf', desc: 'Best of both worlds. +2 CHA, +1 DEX/INT.', stats: { str: 0, dex: 1, con: 0, int: 1, wis: 1, cha: 2 }, bonus: 'Diplomat' },
  { id: 'tiefling', name: 'Tiefling', desc: 'Infernal heritage. +2 INT/CHA, fire resistance.', stats: { str: 0, dex: 1, con: 0, int: 2, wis: 0, cha: 2 }, bonus: 'Fire Resist' },
  { id: 'orc', name: 'Orc', desc: 'Brutal strength. +4 STR, +1 DEX. +2 melee dmg.', stats: { str: 4, dex: 1, con: 1, int: -1, wis: 0, cha: -1 }, bonus: 'Brutal Strikes' },
  { id: 'goliath', name: 'Goliath', desc: 'Giant-ancestry wanderers built for harsh frontiers (SRD 5.2.1). +3 STR, +2 CON, +1 WIS.', stats: { str: 3, dex: 0, con: 2, int: 0, wis: 1, cha: 0 }, bonus: 'Giant Ancestry' },
];

export const CLASSES = [
  {
    id: 'warrior',
    name: 'Warrior',
    desc: 'Master of arms and heavy armor. Dominates the front line with strength and endurance.',
    stats: { str: 3, con: 2, dex: 0, int: 0, wis: 0, cha: 0 },
    icon: '⚔',
    items: [
      { name: 'Longsword', type: 'weapon', slot: 'mainhand', stats: { damage: 8 }, description: 'A well-balanced steel blade.', rarity: 'common' },
      { name: 'Wooden Shield', type: 'armor', slot: 'offhand', stats: { armor: 2 }, description: 'A sturdy oak shield bearing your crest.', rarity: 'common' },
    ],
  },
  {
    id: 'mage',
    name: 'Mage',
    desc: 'Wielder of arcane forces. Bends reality with intellect and forbidden knowledge.',
    stats: { str: 0, con: 0, dex: 0, int: 3, wis: 2, cha: 0 },
    icon: '🔮',
    items: [
      { name: 'Apprentice Staff', type: 'weapon', slot: 'mainhand', stats: { damage: 4 }, description: 'A gnarled oak staff humming with latent energy.', rarity: 'uncommon' },
      { name: 'Spellbook', type: 'misc', slot: 'none', stats: {}, description: 'A leather-bound tome of introductory incantations.', rarity: 'common' },
    ],
  },
  {
    id: 'rogue',
    name: 'Rogue',
    desc: 'Shadow and subtlety. Strikes from the dark with precision and charm.',
    stats: { str: 0, con: 0, dex: 3, int: 0, wis: 0, cha: 2 },
    icon: '🗡',
    items: [
      { name: 'Twin Daggers', type: 'weapon', slot: 'mainhand', stats: { damage: 5 }, description: 'A pair of perfectly balanced throwing blades.', rarity: 'common' },
      { name: 'Lockpick Set', type: 'misc', slot: 'none', stats: {}, description: 'Worn but reliable tools for places you should not be.', rarity: 'common' },
    ],
  },
  {
    id: 'cleric',
    name: 'Cleric',
    desc: 'Channeler of divine power. Heals allies and smites the unholy.',
    stats: { str: 0, con: 2, dex: 0, int: 0, wis: 3, cha: 0 },
    icon: '✝',
    items: [
      { name: 'Blessed Mace', type: 'weapon', slot: 'mainhand', stats: { damage: 6 }, description: 'A consecrated mace that glows faintly in the dark.', rarity: 'uncommon' },
      { name: 'Holy Symbol', type: 'misc', slot: 'none', stats: {}, description: 'A silver pendant of your deity, warm to the touch.', rarity: 'common' },
    ],
  },
  {
    id: 'ranger',
    name: 'Ranger',
    desc: 'Child of the wilds. Tracks prey and survives where others perish.',
    stats: { str: 1, con: 0, dex: 2, int: 0, wis: 2, cha: 0 },
    icon: '🏹',
    items: [
      { name: 'Longbow', type: 'weapon', slot: 'mainhand', stats: { damage: 7 }, description: 'A recurve bow of yew, strung with sinew.', rarity: 'common' },
      { name: 'Hunting Knife', type: 'weapon', slot: 'offhand', stats: { damage: 3 }, description: 'A sharp blade for skinning and survival.', rarity: 'common' },
    ],
  },
  {
    id: 'warlock',
    name: 'Warlock',
    desc: 'Bearer of a dark pact. Commands eldritch power at a price.',
    stats: { str: 0, con: 0, dex: 0, int: 2, wis: 0, cha: 3 },
    icon: '🜚',
    items: [
      { name: 'Dark Grimoire', type: 'misc', slot: 'none', stats: {}, description: 'A tome bound in unknown leather, ink shifting on the page.', rarity: 'rare' },
      { name: 'Ritual Dagger', type: 'weapon', slot: 'mainhand', stats: { damage: 4 }, description: 'A curved obsidian blade, cold enough to frost.', rarity: 'uncommon' },
    ],
  },
];

export const BACKGROUNDS = [
  {
    id: 'noble',
    name: 'Noble',
    desc: 'Born to a life of privilege, politics, and old blood.',
    stats: { cha: 1 },
    items: [
      { name: 'Signet Ring', type: 'misc', slot: 'none', stats: {}, description: 'A gold ring bearing your family crest.', rarity: 'uncommon' },
      { name: 'Fine Clothes', type: 'misc', slot: 'none', stats: {}, description: 'Tailored garments of quality velvet and silk.', rarity: 'common' },
    ],
  },
  {
    id: 'outlander',
    name: 'Outlander',
    desc: 'Raised in the untamed wilds beyond the walls of civilization.',
    stats: { con: 1 },
    items: [
      { name: 'Survival Gear', type: 'misc', slot: 'none', stats: {}, description: 'Flint, tinder, and a bedroll of treated hide.', rarity: 'common' },
      { name: 'Climbing Rope', type: 'misc', slot: 'none', stats: {}, description: 'Fifty feet of braided hemp rope.', rarity: 'common' },
    ],
  },
  {
    id: 'scholar',
    name: 'Scholar',
    desc: 'A life spent among dusty tomes and forgotten languages.',
    stats: { int: 1 },
    items: [
      { name: 'Research Notes', type: 'misc', slot: 'none', stats: {}, description: 'Loose pages of cryptic findings and half-formed theories.', rarity: 'common' },
      { name: 'Magnifying Lens', type: 'misc', slot: 'none', stats: {}, description: 'A precision-ground lens for examining the small and hidden.', rarity: 'uncommon' },
    ],
  },
  {
    id: 'urchin',
    name: 'Street Urchin',
    desc: 'Grew up on the cobblestones, living by wit and quick fingers.',
    stats: { dex: 1 },
    items: [
      { name: 'Thieves\' Tools', type: 'misc', slot: 'none', stats: {}, description: 'Tension wrenches and picks wrapped in oilcloth.', rarity: 'common' },
      { name: 'Disguise Kit', type: 'misc', slot: 'none', stats: {}, description: 'Powders, wax, and pigments to change your face.', rarity: 'common' },
    ],
  },
  {
    id: 'soldier',
    name: 'Soldier',
    desc: 'Bloodied in battle. Disciplined. Unflinching.',
    originFeat: 'Savage Attacker',
    stats: { str: 1 },
    items: [
      { name: 'Whetstone', type: 'misc', slot: 'none', stats: {}, description: 'A fine-grit stone that keeps any blade razor-sharp.', rarity: 'common' },
      { name: 'Unit Insignia', type: 'misc', slot: 'none', stats: {}, description: 'A battered badge from your old company. Some doors still open for it.', rarity: 'uncommon' },
    ],
  },
  {
    id: 'acolyte',
    name: 'Acolyte',
    desc: 'Trained in temple rites and the mysteries of the divine.',
    originFeat: 'Magic Initiate',
    stats: { wis: 1 },
    items: [
      { name: 'Prayer Beads', type: 'misc', slot: 'none', stats: {}, description: 'Polished obsidian beads worn smooth by devotion.', rarity: 'common' },
      { name: 'Vial of Holy Water', type: 'consumable', slot: 'none', stats: { healing: 15 }, description: 'Blessed water that stings the undead and soothes the faithful.', rarity: 'uncommon' },
    ],
  },
  {
    id: 'merchant',
    name: 'Merchant',
    desc: 'Spent years on trade routes, haggling in a dozen tongues.',
    stats: { cha: 1 },
    items: [
      { name: 'Merchant Scales', type: 'misc', slot: 'none', stats: {}, description: 'Brass scales that weigh true. Good for trade and alchemy.', rarity: 'common' },
      { name: 'Trade Ledger', type: 'misc', slot: 'none', stats: {}, description: 'A worn journal filled with contacts, debts, and secrets.', rarity: 'common' },
    ],
  },
  {
    id: 'criminal',
    name: 'Criminal',
    desc: 'Lives by sharp instincts, quiet doors, and unpaid favors (SRD 5.2.1).',
    originFeat: 'Alert',
    stats: { dex: 1, int: 1 },
    items: [
      { name: 'Crowbar', type: 'misc', slot: 'none', stats: {}, description: 'A flat iron lever useful for stubborn crates and latches.', rarity: 'common' },
      { name: 'Dark Cloak', type: 'misc', slot: 'none', stats: {}, description: 'A weathered wool cloak that blends easily into evening streets.', rarity: 'common' },
    ],
  },
  {
    id: 'sage',
    name: 'Sage',
    desc: 'Trained among archives, maps, and arcane glossaries (SRD 5.2.1).',
    originFeat: 'Magic Initiate',
    stats: { int: 1, wis: 1 },
    items: [
      { name: 'Field Ink & Quill', type: 'misc', slot: 'none', stats: {}, description: 'Waterproof ink and a trimmed quill for notes and scrolls.', rarity: 'common' },
      { name: 'Pocket Lexicon', type: 'misc', slot: 'none', stats: {}, description: 'A dog-eared reference book of runes and regional dialects.', rarity: 'common' },
    ],
  },
  {
    id: 'mysterious',
    name: 'Mysterious Past',
    desc: 'You remember nothing before the awakening. Something watches.',
    stats: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
    items: [
      { name: 'Strange Amulet', type: 'misc', slot: 'none', stats: {}, description: 'A pulsing obsidian pendant. You cannot recall where it came from.', rarity: 'rare' },
      { name: 'Torn Letter', type: 'misc', slot: 'none', stats: {}, description: 'A fragment of parchment in an unknown hand: "...find the tower before the moon..."', rarity: 'uncommon' },
    ],
  },
];

function loadCustom(key) {
  try { return JSON.parse(localStorage.getItem(key)) || []; }
  catch { return []; }
}

export function getStories() {
  return [...STORIES, ...STORY_CATALOG, ...loadCustom('at_custom_stories')];
}
export function getRaces() {
  const modded = applyActiveModPacks({ races: RACES }).races;
  return [...modded, ...loadCustom('at_custom_races')];
}
export function getClasses() {
  const modded = applyActiveModPacks({ classes: CLASSES }).classes;
  return [...modded, ...loadCustom('at_custom_classes')];
}
export function getBackgrounds() {
  return [...BACKGROUNDS, ...loadCustom('at_custom_backgrounds')];
}

export function saveCustomData(type, entries) {
  localStorage.setItem(`at_custom_${type}`, JSON.stringify(entries));
}

export const VERBS = [
  'go', 'walk', 'run', 'travel', 'enter', 'leave', 'exit', 'climb', 'swim', 'sneak', 'hide',
  'look', 'examine', 'inspect', 'search', 'listen', 'smell', 'taste', 'read', 'study',
  'take', 'grab', 'pick up', 'drop', 'use', 'equip', 'unequip', 'wear', 'wield', 'stow',
  'attack', 'fight', 'strike', 'shoot', 'cast', 'block', 'dodge', 'parry', 'flee', 'retreat',
  'talk', 'ask', 'tell', 'shout', 'whisper', 'greet', 'threaten', 'persuade', 'bribe', 'lie',
  'open', 'close', 'push', 'pull', 'break', 'fix', 'light', 'extinguish', 'unlock', 'lock',
  'eat', 'drink', 'sleep', 'rest', 'wait', 'pray', 'meditate', 'train', 'craft', 'trade',
  'buy', 'sell', 'steal', 'give', 'offer', 'accept', 'refuse', 'help', 'follow', 'lead',
  'map', 'inventory', 'character', 'quests', 'codex', 'save', 'load', 'help',
];
