// --- Languages ---
export const LANGUAGES = [
  'Common', 'Dwarvish', 'Elvish', 'Giant', 'Gnomish', 'Goblin', 'Halfling',
  'Orcish', 'Abyssal', 'Celestial', 'Draconic', 'Deep Speech', 'Infernal',
  'Primordial', 'Sylvan', 'Undercommon', 'Thieves\' Cant', 'Druidic',
];

export const RACE_LANGUAGES = {
  Kitsune: ['Common', 'Sylvan'],
  Wolfkin: ['Common', 'Sylvan'],
  Felinid: ['Common', 'Elvish'],
  Drakkin: ['Common', 'Draconic'],
  Stagkin: ['Common', 'Sylvan'],
  Aven: ['Common', 'Auran'],
  Human: ['Common'],
  Elf: ['Common', 'Elvish'],
  Dwarf: ['Common', 'Dwarvish'],
  'Half-Elf': ['Common', 'Elvish'],
  Tiefling: ['Common', 'Infernal'],
  Orc: ['Common', 'Orcish'],
};

// --- Senses ---
export const RACE_SENSES = {
  Kitsune: { darkvision: 60, special: 'Foxfire & Keen Ears: advantage resisting illusions' },
  Wolfkin: { darkvision: 60, special: 'Keen Scent: +2 Perception & Survival tracking' },
  Felinid: { darkvision: 60, special: 'Nightstalker Reflexes: soft silent stride' },
  Drakkin: { darkvision: 60, special: 'Scaled Hide & Ember Breath Resistance' },
  Stagkin: { darkvision: 30, special: 'Forest Lore & Sylvan Empathy' },
  Aven: { darkvision: 30, special: 'Eagle-Eye Perception at long range' },
  Human: { darkvision: 0, special: null },
  Elf: { darkvision: 60, special: 'Keen Senses: proficiency in Perception' },
  Dwarf: { darkvision: 60, special: 'Stonecunning: +2 on History checks related to stonework' },
  'Half-Elf': { darkvision: 60, special: null },
  Tiefling: { darkvision: 60, special: 'Fire resistance' },
  Orc: { darkvision: 60, special: 'Relentless Endurance: drop to 1 HP instead of 0 once per long rest' },
};

// --- Tool Proficiencies ---
export const TOOLS = [
  { key: 'alchemist_supplies', name: "Alchemist's Supplies", ability: 'int' },
  { key: 'brewer_supplies', name: "Brewer's Supplies", ability: 'wis' },
  { key: 'carpenter_tools', name: "Carpenter's Tools", ability: 'str' },
  { key: 'cartographer_tools', name: "Cartographer's Tools", ability: 'int' },
  { key: 'cook_utensils', name: "Cook's Utensils", ability: 'wis' },
  { key: 'disguise_kit', name: 'Disguise Kit', ability: 'cha' },
  { key: 'forgery_kit', name: 'Forgery Kit', ability: 'int' },
  { key: 'herbalism_kit', name: 'Herbalism Kit', ability: 'wis' },
  { key: 'jeweler_tools', name: "Jeweler's Tools", ability: 'int' },
  { key: 'mason_tools', name: "Mason's Tools", ability: 'str' },
  { key: 'navigator_tools', name: "Navigator's Tools", ability: 'wis' },
  { key: 'poisoner_kit', name: "Poisoner's Kit", ability: 'int' },
  { key: 'thieves_tools', name: "Thieves' Tools", ability: 'dex' },
  { key: 'tinker_tools', name: "Tinker's Tools", ability: 'int' },
  { key: 'woodcarver_tools', name: "Woodcarver's Tools", ability: 'dex' },
];

// --- Encumbrance ---
export function getCarryingCapacity(stats) {
  return (stats.str || 10) * 15; // pounds
}

export function getEncumbranceLevel(currentWeight, stats) {
  const capacity = getCarryingCapacity(stats);
  if (currentWeight <= capacity / 3) return 'unencumbered';
  if (currentWeight <= capacity * 2 / 3) return 'lightly_encumbered';
  if (currentWeight <= capacity) return 'heavily_encumbered';
  return 'over_capacity';
}

export const ENCUMBRANCE_EFFECTS = {
  unencumbered: { speed: 1.0, description: 'No penalty' },
  lightly_encumbered: { speed: 1.0, description: 'No penalty (carrying up to 1/3 capacity)' },
  heavily_encumbered: { speed: 0.8, description: 'Speed reduced by 20%' },
  over_capacity: { speed: 0.5, description: 'Speed halved, disadvantage on STR/DEX/CON checks' },
};
