// D&D 5e Core Character Systems
// Proficiency, skills, saving throws, AC, hit dice, exhaustion, damage types,
// concentration, cover, languages, senses, tool proficiencies, encumbrance

// --- Proficiency Bonus ---
export function getProficiencyBonus(level) {
  if (level >= 17) return 6;
  if (level >= 13) return 5;
  if (level >= 9) return 4;
  if (level >= 5) return 3;
  return 2;
}

// --- Skills (18 D&D 5e skills with associated ability) ---
export const SKILLS = {
  athletics:       { name: 'Athletics',       ability: 'str', armorPenalty: true },
  acrobatics:      { name: 'Acrobatics',      ability: 'dex', armorPenalty: true },
  sleight_of_hand: { name: 'Sleight of Hand', ability: 'dex', armorPenalty: false },
  stealth:         { name: 'Stealth',          ability: 'dex', armorPenalty: true },
  arcana:          { name: 'Arcana',           ability: 'int', armorPenalty: false },
  history:         { name: 'History',          ability: 'int', armorPenalty: false },
  investigation:   { name: 'Investigation',    ability: 'int', armorPenalty: false },
  nature:          { name: 'Nature',           ability: 'int', armorPenalty: false },
  religion:        { name: 'Religion',         ability: 'int', armorPenalty: false },
  animal_handling: { name: 'Animal Handling',  ability: 'wis', armorPenalty: false },
  insight:         { name: 'Insight',          ability: 'wis', armorPenalty: false },
  medicine:        { name: 'Medicine',         ability: 'wis', armorPenalty: false },
  perception:      { name: 'Perception',       ability: 'wis', armorPenalty: false },
  survival:        { name: 'Survival',         ability: 'wis', armorPenalty: false },
  deception:       { name: 'Deception',        ability: 'cha', armorPenalty: false },
  intimidation:    { name: 'Intimidation',     ability: 'cha', armorPenalty: false },
  performance:     { name: 'Performance',      ability: 'cha', armorPenalty: false },
  persuasion:      { name: 'Persuasion',       ability: 'cha', armorPenalty: false },
};

export function getSkillModifier(skillKey, stats, proficiencyBonus, proficiencies, expertise) {
  const skill = SKILLS[skillKey];
  if (!skill) return 0;
  const abilityMod = Math.floor(((stats[skill.ability] || 10) - 10) / 2);
  let profBonus = 0;
  if (expertise?.includes(skillKey)) profBonus = proficiencyBonus * 2;
  else if (proficiencies?.includes(skillKey)) profBonus = proficiencyBonus;
  return abilityMod + profBonus;
}

// Class-based skill proficiency choices
export const CLASS_SKILLS = {
  Warrior:   { count: 2, from: ['athletics', 'intimidation', 'survival', 'animal_handling', 'perception', 'acrobatics'] },
  Mage:      { count: 2, from: ['arcana', 'history', 'investigation', 'nature', 'religion', 'insight'] },
  Rogue:     { count: 4, from: ['acrobatics', 'athletics', 'deception', 'insight', 'intimidation', 'investigation', 'perception', 'performance', 'persuasion', 'sleight_of_hand', 'stealth'] },
  Cleric:    { count: 2, from: ['history', 'insight', 'medicine', 'persuasion', 'religion'] },
  Ranger:    { count: 3, from: ['animal_handling', 'athletics', 'insight', 'investigation', 'nature', 'perception', 'stealth', 'survival'] },
  Warlock:   { count: 2, from: ['arcana', 'deception', 'history', 'intimidation', 'investigation', 'nature', 'religion'] },
};

// --- Saving Throws ---
export const SAVING_THROWS = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

export function getSavingThrowMod(ability, stats, proficiencyBonus, saveProficiencies) {
  const abilityMod = Math.floor(((stats[ability] || 10) - 10) / 2);
  return abilityMod + (saveProficiencies?.includes(ability) ? proficiencyBonus : 0);
}

// Class saving throw proficiencies
export const CLASS_SAVES = {
  Warrior:   ['str', 'con'],
  Mage:      ['int', 'wis'],
  Rogue:     ['dex', 'int'],
  Cleric:    ['wis', 'cha'],
  Ranger:    ['str', 'dex'],
  Warlock:   ['wis', 'cha'],
};

// --- Armor Class ---
export const ARMOR_TYPES = {
  none:        { base: 10, dexMax: Infinity, stealthPenalty: false, category: 'none' },
  padded:      { base: 11, dexMax: Infinity, stealthPenalty: true, category: 'light' },
  leather:     { base: 11, dexMax: Infinity, stealthPenalty: false, category: 'light' },
  studded:     { base: 12, dexMax: Infinity, stealthPenalty: false, category: 'light' },
  hide:        { base: 12, dexMax: 2, stealthPenalty: false, category: 'medium' },
  chain_shirt: { base: 13, dexMax: 2, stealthPenalty: false, category: 'medium' },
  scale_mail:  { base: 14, dexMax: 2, stealthPenalty: true, category: 'medium' },
  breastplate: { base: 14, dexMax: 2, stealthPenalty: false, category: 'medium' },
  half_plate:  { base: 15, dexMax: 2, stealthPenalty: true, category: 'medium' },
  ring_mail:   { base: 14, dexMax: 0, stealthPenalty: true, category: 'heavy' },
  chain_mail:  { base: 16, dexMax: 0, stealthPenalty: true, category: 'heavy' },
  splint:      { base: 17, dexMax: 0, stealthPenalty: true, category: 'heavy' },
  plate:       { base: 18, dexMax: 0, stealthPenalty: true, category: 'heavy' },
};

export function computeAC(stats, equippedArmor, shield, miscBonus = 0) {
  const dexMod = Math.floor(((stats.dex || 10) - 10) / 2);
  if (!equippedArmor || equippedArmor === 'none') {
    return 10 + dexMod + (shield ? 2 : 0) + miscBonus;
  }
  const armor = ARMOR_TYPES[equippedArmor];
  if (!armor) return 10 + dexMod + miscBonus;
  const dexBonus = Math.min(dexMod, armor.dexMax);
  return armor.base + dexBonus + (shield ? 2 : 0) + miscBonus;
}

// --- Damage Types, Resistances, Vulnerabilities, Immunities ---
export const DAMAGE_TYPES = [
  'acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning',
  'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder',
];

export function applyDamageResistance(damage, type, resistances, vulnerabilities, immunities) {
  if (immunities?.includes(type)) return 0;
  if (vulnerabilities?.includes(type)) return damage * 2;
  if (resistances?.includes(type)) return Math.floor(damage / 2);
  return damage;
}

// --- Hit Dice ---
export function getHitDie(className) {
  const dice = { Warrior: 10, Mage: 6, Rogue: 8, Cleric: 8, Ranger: 10, Warlock: 8 };
  return dice[className] || 8;
}

export function getMaxHitDice(level) {
  return level;
}

// --- Exhaustion ---
export const EXHAUSTION_LEVELS = {
  1: 'Disadvantage on ability checks',
  2: 'Speed halved',
  3: 'Disadvantage on attack rolls and saving throws',
  4: 'Hit point maximum halved',
  5: 'Speed reduced to 0',
  6: 'Death',
};

export function applyExhaustionEffects(exhaustionLevel) {
  return {
    checkDisadvantage: exhaustionLevel >= 1,
    speedHalved: exhaustionLevel >= 2,
    attackSaveDisadvantage: exhaustionLevel >= 3,
    hpMaxHalved: exhaustionLevel >= 4,
    speedZero: exhaustionLevel >= 5,
    dead: exhaustionLevel >= 6,
    description: EXHAUSTION_LEVELS[exhaustionLevel] || null,
  };
}

// --- Concentration ---
export function concentrationCheck(stats, proficiencyBonus, saveProficiencies, damageTaken) {
  const dc = Math.max(10, Math.floor(damageTaken / 2));
  const conMod = getSavingThrowMod('con', stats, proficiencyBonus, saveProficiencies);
  return { dc, modifier: conMod, description: `DC ${dc} Constitution saving throw to maintain concentration` };
}

// --- Cover System ---
export const COVER = {
  none:         { ac: 0, dex: 0, description: 'No cover' },
  half:         { ac: 2, dex: 2, description: 'Half cover (+2 AC, +2 DEX saves)' },
  threeQuarter: { ac: 5, dex: 5, description: 'Three-quarters cover (+5 AC, +5 DEX saves)' },
  full:         { ac: Infinity, dex: Infinity, description: 'Full cover (cannot be targeted)' },
};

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

// --- Initiative ---
export function getInitiativeModifier(stats, feats, magicBonus = 0) {
  const dexMod = Math.floor(((stats.dex || 10) - 10) / 2);
  const alertBonus = feats?.includes('alert') ? 5 : 0;
  return dexMod + alertBonus + magicBonus;
}

// --- Passive Scores ---
export function getPassiveScore(skillMod) {
  return 10 + skillMod;
}

export function getPassivePerception(stats, proficiencyBonus, proficiencies, expertise) {
  const mod = getSkillModifier('perception', stats, proficiencyBonus, proficiencies, expertise);
  return 10 + mod;
}

export function getPassiveInvestigation(stats, proficiencyBonus, proficiencies, expertise) {
  const mod = getSkillModifier('investigation', stats, proficiencyBonus, proficiencies, expertise);
  return 10 + mod;
}

export function getPassiveInsight(stats, proficiencyBonus, proficiencies, expertise) {
  const mod = getSkillModifier('insight', stats, proficiencyBonus, proficiencies, expertise);
  return 10 + mod;
}

// --- Level-Up Benefits ---
export function getLevelUpBenefits(className, newLevel) {
  const profBonus = getProficiencyBonus(newLevel);
  const benefits = [`Proficiency bonus is now +${profBonus}`];

  // Ability score improvements
  if (newLevel === 4 || newLevel === 8 || newLevel === 12 || newLevel === 16 || newLevel === 19) {
    benefits.push('Ability Score Improvement: +2 to one stat or +1 to two stats (or choose a feat)');
  }

  // Class-specific features
  const classFeatures = {
    Warrior: {
      1: ['Fighting Style', 'Second Wind (1d10 + level HP, short rest)'],
      2: ['Action Surge (one extra action, short rest)'],
      5: ['Extra Attack (attack twice per action)'],
      9: ['Indomitable (reroll failed save, long rest)'],
      11: ['Extra Attack (attack three times per action)'],
      20: ['Extra Attack (attack four times per action)'],
    },
    Mage: {
      1: ['Arcane Recovery (recover spell slots, short rest)'],
      2: ['Arcane Tradition feature'],
      18: ['Spell Mastery (choose 1st and 2nd level spells to cast at will)'],
      20: ['Signature Spells (two 3rd level spells always prepared, cast once each free)'],
    },
    Rogue: {
      1: ['Expertise (double proficiency for 2 skills)', 'Sneak Attack (1d6 extra damage)'],
      2: ['Cunning Action (Dash, Disengage, or Hide as bonus action)'],
      5: ['Uncanny Dodge (half damage from attacker you can see, reaction)'],
      7: ['Evasion (no damage on successful DEX save, half on fail)'],
      11: ['Reliable Talent (treat d20 roll of 9 or lower as 10 for proficient skills)'],
      20: ['Stroke of Luck (turn miss into hit, or treat ability check as 20, short rest)'],
    },
    Cleric: {
      1: ['Divine Domain feature', 'Channel Divinity (1/rest)'],
      2: ['Channel Divinity (1/rest)', 'Divine Domain feature'],
      5: ['Destroy Undead (CR 1/2)'],
      10: ['Divine Intervention (d100, succeed on roll ≤ level)'],
      20: ['Divine Intervention auto-succeeds'],
    },
    Ranger: {
      1: ['Favored Enemy', 'Natural Explorer'],
      2: ['Fighting Style', 'Spellcasting'],
      5: ['Extra Attack (attack twice per action)'],
      14: ['Vanish (Hide as bonus action, can\'t be tracked non-magically)'],
      20: ['Foe Slayer (add WIS mod to attack or damage vs favored enemy, once per turn)'],
    },
    Warlock: {
      1: ['Otherworldly Patron feature', 'Pact Magic'],
      2: ['Eldritch Invocations (2)'],
      3: ['Pact Boon (Chain, Blade, or Tome)'],
      11: ['Mystic Arcanum (6th level spell, 1/long rest)'],
      20: ['Eldritch Master (regain all pact slots, 1/long rest, 1 minute)'],
    },
  };

  const levelFeatures = classFeatures[className]?.[newLevel] || [];
  levelFeatures.forEach(f => benefits.push(f));

  // Hit die increase
  const hitDie = getHitDie(className);
  benefits.push(`Hit Die: d${hitDie} (total: ${newLevel}d${hitDie})`);

  return { profBonus, benefits };
}

// --- Character Creation ---
export function getStartingHP(className, conMod) {
  const hitDie = getHitDie(className);
  return hitDie + conMod;
}

export function getHPOnLevelUp(className, conMod) {
  const hitDie = getHitDie(className);
  return Math.max(1, Math.ceil(hitDie / 2) + 1) + conMod; // average HP rounded up
}

// --- Weapon Mastery (D&D 2024) ---
export const WEAPON_MASTERY_PROPERTIES = {
  cleave: {
    name: 'Cleave',
    description: 'On hit, deal ability modifier damage to another enemy within 5 feet',
    weapons: ['greataxe', 'halberd'],
  },
  graze: {
    name: 'Graze',
    description: 'On miss, deal ability modifier minimum damage',
    weapons: ['glaive', 'greatsword'],
  },
  nick: {
    name: 'Nick',
    description: 'Make off-hand attack as part of Attack action',
    weapons: ['dagger', 'scimitar', 'light_hammer', 'sickle'],
  },
  push: {
    name: 'Push',
    description: 'On hit, push target up to 10 feet away',
    weapons: ['greatsword', 'maul', 'warhammer', 'heavy_crossbow', 'greatclub', 'pike', 'lance'],
  },
  sap: {
    name: 'Sap',
    description: "On hit, target has disadvantage on its next attack roll",
    weapons: ['mace', 'morningstar', 'flail', 'longsword', 'spear', 'quarterstaff'],
  },
  slow: {
    name: 'Slow',
    description: 'On hit, reduce target speed by 10 feet until your next turn',
    weapons: ['javelin', 'longbow', 'shortbow', 'sling', 'club', 'whip', 'light_crossbow'],
  },
  topple: {
    name: 'Topple',
    description: 'On hit, target makes CON save or falls prone',
    weapons: ['battleaxe', 'lance', 'maul', 'trident'],
  },
  vex: {
    name: 'Vex',
    description: 'On hit, gain advantage on next attack against that target',
    weapons: ['handaxe', 'rapier', 'shortsword', 'dart', 'blowgun'],
  },
};

// Simple weapon-to-mastery lookup for quick reference
export const WEAPON_MASTERY = Object.fromEntries(
  Object.entries(WEAPON_MASTERY_PROPERTIES).flatMap(([key, mastery]) =>
    mastery.weapons.map(w => [w, key])
  )
);

export function getWeaponMastery(weaponName) {
  if (!weaponName) return null;
  const name = weaponName.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  // Direct match
  const masteryKey = WEAPON_MASTERY[name];
  if (masteryKey) {
    const mastery = WEAPON_MASTERY_PROPERTIES[masteryKey];
    return mastery ? { key: masteryKey, ...mastery } : null;
  }
  // Partial match (e.g. "Steel Longsword" matches "longsword")
  for (const [wKey, mKey] of Object.entries(WEAPON_MASTERY)) {
    if (name.includes(wKey)) {
      const mastery = WEAPON_MASTERY_PROPERTIES[mKey];
      return mastery ? { key: mKey, ...mastery } : null;
    }
  }
  return null;
}

// --- Subclasses ---
export const SUBCLASSES = {
  warrior: {
    champion: {
      name: 'Champion',
      description: 'The archetypal Champion focuses on raw physical power honed to deadly perfection.',
      features: {
        3: { name: 'Improved Critical', description: 'Your weapon attacks score a critical hit on a roll of 19 or 20.' },
        7: { name: 'Remarkable Athlete', description: 'Add half your proficiency bonus (round up) to any STR/DEX/CON check that doesn\'t already use it.' },
        10: { name: 'Additional Fighting Style', description: 'Choose a second option from the Fighting Style class feature.' },
        15: { name: 'Superior Critical', description: 'Your weapon attacks score a critical hit on a roll of 18-20.' },
        18: { name: 'Survivor', description: 'At the start of each turn, regain 5+CON mod HP if below half HP (min 1).' },
      },
    },
    battle_master: {
      name: 'Battle Master',
      description: 'A student of martial techniques, using combat maneuvers to control the battlefield.',
      features: {
        3: [
          { name: 'Combat Superiority', description: 'Learn 3 Maneuvers. Gain 4 Superiority Dice (d8).' },
          { name: 'Student of War', description: 'Gain proficiency with one type of artisan\'s tools.' },
        ],
        7: { name: 'Know Your Enemy', description: 'Observe a creature for 1 minute to learn if it equals, exceeds, or is below you in two characteristics.' },
        10: { name: 'Improved Combat Superiority', description: 'Superiority dice become d10s. Learn 2 more Maneuvers.' },
        15: { name: 'Relentless', description: 'When you roll initiative with no superiority dice remaining, regain 1.' },
        18: { name: 'Improved Combat Superiority', description: 'Superiority dice become d12s.' },
      },
    },
    eldritch_knight: {
      name: 'Eldritch Knight',
      description: 'Combines martial mastery with arcane magic, weaving spells into combat.',
      features: {
        3: [
          { name: 'Spellcasting', description: 'Learn 2 Wizard cantrips and 3 Wizard spells (Abjuration/Evocation). Gain 2 level-1 spell slots.' },
          { name: 'Weapon Bond', description: 'Bond with up to 2 weapons. Summon bonded weapon as a bonus action.' },
        ],
        7: { name: 'War Magic', description: 'When you use your action to cast a cantrip, make one weapon attack as a bonus action.' },
        10: { name: 'Eldritch Strike', description: 'When you hit with a weapon attack, target has disadvantage on next save vs your spell.' },
        15: { name: 'Arcane Charge', description: 'After using Action Surge, teleport up to 30 feet.' },
        18: { name: 'Improved War Magic', description: 'When using action to cast a spell, make one weapon attack as a bonus action.' },
      },
    },
  },
  mage: {
    evoker: {
      name: 'Evoker (School of Evocation)',
      description: 'Focuses on the raw power of elemental magic, sculpting destructive spells to avoid allies.',
      features: {
        2: [
          { name: 'Evocation Savant', description: 'Time and gold spent to copy Evocation spells into your spellbook is halved.' },
          { name: 'Sculpt Spells', description: 'Create pockets of safety within your evocation spells. Choose 1+spell level creatures to automatically succeed their save and take no damage.' },
        ],
        6: { name: 'Potent Cantrip', description: 'Your damaging cantrips deal half damage even on a successful save (if the spell normally deals half on a save).' },
        10: { name: 'Empowered Evocation', description: 'Add your Intelligence modifier to one damage roll of any evocation spell you cast.' },
        14: { name: 'Overchannel', description: 'When you cast an evocation spell of 5th level or lower, you can deal maximum damage. The first use is free; each subsequent use before a long rest deals 2d12 necrotic damage per spell level.' },
      },
    },
    abjurer: {
      name: 'Abjurer (School of Abjuration)',
      description: 'Masters of protective magic, erecting wards and barriers to shield allies from harm.',
      features: {
        2: [
          { name: 'Abjuration Savant', description: 'Time and gold spent to copy Abjuration spells into your spellbook is halved.' },
          { name: 'Arcane Ward', description: 'Create a magical ward with HP equal to twice your wizard level + INT modifier. When you cast an abjuration spell of 1st level or higher, the ward regains HP equal to twice the spell\'s level.' },
        ],
        6: { name: 'Projected Ward', description: 'When a creature you can see within 30 feet takes damage, use your reaction to have your Arcane Ward absorb that damage instead. Remaining damage carries over if the ward breaks.' },
        10: { name: 'Improved Abjuration', description: 'When you cast an abjuration spell that requires an ability check (such as counterspell or dispel magic), add your proficiency bonus to that check.' },
        14: { name: 'Spell Resistance', description: 'You have advantage on saving throws against spells. You have resistance against damage from spells.' },
      },
    },
    diviner: {
      name: 'Diviner (School of Divination)',
      description: 'Seers who glimpse the future, using foreknowledge to shape fate and guide allies.',
      features: {
        2: [
          { name: 'Divination Savant', description: 'Time and gold spent to copy Divination spells into your spellbook is halved.' },
          { name: 'Portent', description: 'When you finish a long rest, roll 2d20 and record the results. You can replace any attack roll, saving throw, or ability check made by you or a creature you can see with one of these foretelling rolls before the roll is made. Each roll can be used only once.' },
        ],
        6: { name: 'Expert Divination', description: 'When you cast a divination spell of 2nd level or higher, you regain one expended spell slot of a level lower than the spell you cast. The regained slot cannot be higher than 5th level.' },
        10: { name: 'The Third Eye', description: 'Gain one of the following benefits until your next long rest: Darkvision 60 ft, Ethereal Sight 10 ft, See Invisibility 10 ft, or Comprehend Languages (read all languages).' },
        14: { name: 'Greater Portent', description: 'Roll 3d20 for your Portent feature instead of 2d20.' },
      },
    },
  },
  rogue: {
    thief: {
      name: 'Thief',
      description: 'The classic cutpurse and second-story expert, mastering agility, stealth, and the use of any magic item.',
      features: {
        3: [
          { name: 'Fast Hands', description: 'Use the bonus action from Cunning Action to make a Sleight of Hand check, disarm a trap/pick a lock with thieves\' tools, or take the Use an Object action.' },
          { name: 'Second-Story Work', description: 'Climbing no longer costs extra movement. Running jump distance increases by a number of feet equal to your DEX modifier.' },
        ],
        9: { name: 'Supreme Sneak', description: 'Advantage on Dexterity (Stealth) checks if you move no more than half your speed on the same turn.' },
        13: { name: 'Use Magic Device', description: 'You ignore all class, race, and level requirements on the use of magic items.' },
        17: { name: 'Thief\'s Reflexes', description: 'Take two turns during the first round of combat — one at your normal initiative and one at initiative minus 10.' },
      },
    },
    assassin: {
      name: 'Assassin',
      description: 'Masters of infiltration, disguise, and the deadly art of the surprise attack.',
      features: {
        3: [
          { name: 'Assassinate', description: 'Advantage on attack rolls against any creature that hasn\'t taken a turn in combat yet. Any hit against a surprised creature is a critical hit.' },
          { name: 'Bonus Proficiencies', description: 'Gain proficiency with the disguise kit and the poisoner\'s kit.' },
        ],
        9: { name: 'Infiltration Expertise', description: 'Create a false identity over 7 days and 25 gp, complete with history, profession, and affiliations. Others believe you are that person until given obvious proof otherwise.' },
        13: { name: 'Impostor', description: 'Mimic another person\'s speech, writing, and behavior after observing them for 3 hours. Advantage on Deception checks to avoid detection while impersonating them.' },
        17: { name: 'Death Strike', description: 'When you hit a surprised creature, it must make a CON save (DC 8 + DEX mod + prof bonus). On a failure, double the damage of your attack.' },
      },
    },
    arcane_trickster: {
      name: 'Arcane Trickster',
      description: 'Rogues who augment their skills with arcane magic, using an invisible mage hand to enhance their thievery.',
      features: {
        3: [
          { name: 'Spellcasting', description: 'Learn 3 Wizard cantrips (one must be Mage Hand) and 3 Wizard spells (Enchantment/Illusion only, except for certain level-up choices). Gain 2 level-1 spell slots.' },
          { name: 'Mage Hand Legerdemain', description: 'Your Mage Hand is invisible. Use it to pick pockets, disarm traps, or pick locks at range, and control it with your Cunning Action bonus action.' },
        ],
        9: { name: 'Magical Ambush', description: 'If you are hidden from a creature when you cast a spell on it, the creature has disadvantage on any saving throw it makes against the spell this turn.' },
        13: { name: 'Versatile Trickster', description: 'As a bonus action, designate a creature within 5 feet of your Mage Hand. Gain advantage on attack rolls against that creature until the end of your turn.' },
        17: { name: 'Spell Thief', description: 'When a creature casts a spell targeting you, use your reaction to force them to save using your spell DC. On a failure, negate the spell\'s effect against you and steal the knowledge of it for 8 hours (they cannot cast it during that time).' },
      },
    },
  },
  cleric: {
    life_domain: {
      name: 'Life Domain',
      description: 'The Life domain focuses on the vibrant positive energy that sustains all life. Gods of life promote vitality and health, healing the sick and protecting the weak.',
      features: {
        1: [
          { name: 'Disciple of Life', description: 'Your healing spells are more effective. When you use a spell of 1st level or higher to restore HP, the creature regains additional HP equal to 2 + the spell\'s level.' },
          { name: 'Bonus Proficiency', description: 'Gain proficiency with heavy armor.' },
        ],
        2: { name: 'Channel Divinity: Preserve Life', description: 'As an action, restore HP equal to 5 times your cleric level to creatures within 30 feet, divided among them as you choose. Cannot restore a creature above half its HP maximum.' },
        6: { name: 'Blessed Healer', description: 'When you cast a healing spell of 1st level or higher, you regain HP equal to 2 + the spell\'s level.' },
        8: { name: 'Divine Strike', description: 'Once per turn when you hit with a weapon attack, deal an extra 1d8 radiant damage. Increases to 2d8 at 14th level.' },
        17: { name: 'Supreme Healing', description: 'When you roll dice to restore HP with a spell, you always use the maximum possible result for each die.' },
      },
    },
    war_domain: {
      name: 'War Domain',
      description: 'War has many manifestations. Clerics of war gods channel martial prowess and divine fury to smite foes in battle.',
      features: {
        1: [
          { name: 'War Priest', description: 'When you take the Attack action, make one weapon attack as a bonus action. Usable WIS modifier times per long rest (minimum 1).' },
          { name: 'Bonus Proficiencies', description: 'Gain proficiency with martial weapons and heavy armor.' },
        ],
        2: { name: 'Channel Divinity: Guided Strike', description: 'When you make an attack roll, use Channel Divinity to gain a +10 bonus. You can choose to do so after seeing the roll but before the outcome is determined.' },
        6: { name: 'Channel Divinity: War God\'s Blessing', description: 'When an ally within 30 feet makes an attack roll, use your reaction to grant them a +10 bonus, expending your Channel Divinity.' },
        8: { name: 'Divine Strike', description: 'Once per turn when you hit with a weapon attack, deal an extra 1d8 damage of the weapon\'s type. Increases to 2d8 at 14th level.' },
        17: { name: 'Avatar of Battle', description: 'Gain resistance to non-magical bludgeoning, piercing, and slashing damage.' },
      },
    },
    knowledge_domain: {
      name: 'Knowledge Domain',
      description: 'Gods of knowledge value learning, understanding, and the pursuit of wisdom. Clerics of these deities study esoteric lore and collect ancient texts.',
      features: {
        1: [
          { name: 'Blessings of Knowledge', description: 'Learn two additional languages. Gain expertise (double proficiency) in two of: Arcana, History, Nature, or Religion.' },
          { name: 'Bonus Proficiencies', description: 'No additional armor or weapon proficiencies beyond base cleric.' },
        ],
        2: { name: 'Channel Divinity: Knowledge of the Ages', description: 'As an action, gain proficiency in one skill or tool of your choice for 10 minutes.' },
        6: { name: 'Channel Divinity: Read Thoughts', description: 'As an action, read the surface thoughts of a creature within 60 feet. You may also cast Suggestion on the target without expending a spell slot (WIS save negates).' },
        8: { name: 'Potent Spellcasting', description: 'Add your Wisdom modifier to the damage you deal with any cleric cantrip.' },
        17: { name: 'Visions of the Past', description: 'Spend 1 minute meditating near an object or location to see visions of past events there, extending back days, years, or centuries based on the time spent meditating.' },
      },
    },
  },
  ranger: {
    hunter: {
      name: 'Hunter',
      description: 'The Hunter specializes in fighting the threats of the wilds, from rampaging ogres to massing hordes of orcs to towering giants.',
      features: {
        3: { name: 'Hunter\'s Prey', description: 'Choose one: Colossus Slayer (1/turn, +1d8 damage to wounded creature), Giant Killer (reaction to attack Large+ creature that attacks or misses you), or Horde Breaker (extra attack against different adjacent creature 1/turn).' },
        7: { name: 'Defensive Tactics', description: 'Choose one: Escape the Horde (opportunity attacks vs you have disadvantage), Multiattack Defense (+4 AC against subsequent attacks from same creature), or Steel Will (advantage on saves vs frightened).' },
        11: { name: 'Multiattack', description: 'Choose one: Volley (ranged attack against any number of creatures in a 10-foot-radius, one attack per target) or Whirlwind Attack (melee attack against any number of creatures within 5 feet, one attack per target).' },
        15: { name: 'Superior Hunter\'s Defense', description: 'Choose one: Evasion (no damage on successful DEX saves, half on fail), Stand Against the Tide (redirect a missed melee attack to another creature), or Uncanny Dodge (reaction to halve damage from attacker you can see).' },
      },
    },
    beast_master: {
      name: 'Beast Master',
      description: 'The Beast Master forms a mystical bond with a loyal animal companion, fighting alongside it as a deadly pair.',
      features: {
        3: { name: 'Ranger\'s Companion', description: 'Gain a beast companion (CR 1/4 max, Medium or smaller). It obeys your commands and acts on your initiative. Sacrifice one of your attacks to command it to Attack. If it dies, bond with a new beast over 8 hours.' },
        7: { name: 'Exceptional Training', description: 'As a bonus action, command your companion to Dash, Disengage, Dodge, or Help. The companion\'s attacks count as magical for overcoming resistance and immunity.' },
        11: { name: 'Bestial Fury', description: 'When you command your beast companion to take the Attack action, it makes two attacks instead of one.' },
        15: { name: 'Share Spells', description: 'When you cast a spell targeting yourself, it also affects your beast companion if the companion is within 30 feet of you.' },
      },
    },
    gloom_stalker: {
      name: 'Gloom Stalker',
      description: 'Gloom Stalkers are at home in the darkest places, ambushing foes from the shadows with supernatural speed.',
      features: {
        3: [
          { name: 'Dread Ambusher', description: 'Add WIS modifier to initiative rolls. On your first turn of combat, your speed increases by 10 feet, and if you take the Attack action, make one additional weapon attack that deals an extra 1d8 damage on a hit.' },
          { name: 'Umbral Sight', description: 'Gain darkvision out to 60 feet (or extend existing darkvision by 30 feet). While in darkness, you are invisible to any creature that relies on darkvision to see you.' },
        ],
        7: { name: 'Iron Mind', description: 'Gain proficiency in Wisdom saving throws. If already proficient, gain proficiency in Intelligence or Charisma saves instead.' },
        11: { name: 'Stalker\'s Flurry', description: 'Once on each of your turns when you miss with a weapon attack, you can make another weapon attack as part of the same action.' },
        15: { name: 'Shadowy Dodge', description: 'When a creature you can see attacks you, use your reaction to impose disadvantage on the attack roll.' },
      },
    },
  },
  warlock: {
    fiend_patron: {
      name: 'The Fiend',
      description: 'You have made a pact with a fiend from the lower planes, a being whose aims are evil, even if you strive against those aims.',
      features: {
        1: { name: 'Dark One\'s Blessing', description: 'When you reduce a hostile creature to 0 HP, gain temporary HP equal to your CHA modifier + your warlock level (minimum 1).' },
        6: { name: 'Dark One\'s Own Luck', description: 'When you make an ability check or saving throw, add a d10 to the roll. Usable after seeing the initial roll but before the outcome is determined. Once per short or long rest.' },
        10: { name: 'Fiendish Resilience', description: 'Choose one damage type when you finish a short or long rest. Gain resistance to that damage type until you choose a different one. Magical/silvered weapons bypass this for bludgeoning, piercing, and slashing.' },
        14: { name: 'Hurl Through Hell', description: 'When you hit a creature with an attack, send it through the lower planes. The target vanishes (incapacitated) until the end of your next turn, then returns taking 10d10 psychic damage. Once per long rest.' },
      },
    },
    archfey_patron: {
      name: 'The Archfey',
      description: 'Your patron is a lord or lady of the fey, a being of legendary power and inscrutable motives who revels in trickery and charm.',
      features: {
        1: { name: 'Fey Presence', description: 'As an action, force creatures in a 10-foot cube originating from you to make a WIS save or be charmed or frightened (your choice) until the end of your next turn. Once per short or long rest.' },
        6: { name: 'Misty Escape', description: 'When you take damage, use your reaction to turn invisible and teleport up to 60 feet to an unoccupied space you can see. Remain invisible until the start of your next turn or until you attack or cast a spell. Once per short or long rest.' },
        10: { name: 'Beguiling Defenses', description: 'You are immune to being charmed. When another creature attempts to charm you, you can use your reaction to attempt to turn the charm back on that creature.' },
        14: { name: 'Dark Delirium', description: 'As an action, plunge a creature you can see within 60 feet into an illusory realm. It is incapacitated, perceiving only itself, illusory terrain, and a menacing creature. Lasts 1 minute (concentration), WIS save each turn to end. Once per short or long rest.' },
      },
    },
    great_old_one: {
      name: 'The Great Old One',
      description: 'Your patron is a mysterious entity from beyond reality — an inscrutable being from the Far Realm whose power warps minds and defies understanding.',
      features: {
        1: { name: 'Awakened Mind', description: 'Communicate telepathically with any creature you can see within 30 feet that understands at least one language. The creature can respond telepathically.' },
        6: { name: 'Entropic Ward', description: 'When a creature makes an attack roll against you, use your reaction to impose disadvantage. If the attack misses, your next attack against that creature has advantage. Once per short or long rest.' },
        10: { name: 'Thought Shield', description: 'Your thoughts cannot be read unless you allow it. You have resistance to psychic damage. When a creature deals psychic damage to you, it takes the same amount of damage.' },
        14: { name: 'Create Thrall', description: 'Touch an incapacitated humanoid. It is charmed by you indefinitely. You can communicate with it telepathically across any distance on the same plane. Once per long rest, or remove charm from an existing thrall to use again.' },
      },
    },
  },
};

// --- Fighting Styles ---
export const FIGHTING_STYLES = {
  archery: { name: 'Archery', description: '+2 bonus to attack rolls with ranged weapons', bonus: { rangedAttack: 2 } },
  defense: { name: 'Defense', description: '+1 bonus to AC while wearing armor', bonus: { ac: 1 } },
  dueling: { name: 'Dueling', description: '+2 damage when wielding one one-handed weapon', bonus: { oneHandDamage: 2 } },
  great_weapon_fighting: { name: 'Great Weapon Fighting', description: 'Reroll 1s and 2s on damage dice with two-handed weapons', bonus: { rerollOnes: true } },
  protection: { name: 'Protection', description: 'Use shield to impose disadvantage on attacks against adjacent allies', bonus: { protection: true } },
  two_weapon_fighting: { name: 'Two-Weapon Fighting', description: 'Add ability modifier to off-hand weapon damage', bonus: { offHandMod: true } },
  blind_fighting: { name: 'Blind Fighting', description: 'Blindsight 10 feet, see invisible creatures within that range', bonus: { blindsight: 10 } },
  interception: { name: 'Interception', description: 'Use reaction to reduce damage to ally within 5 feet by 1d10+prof', bonus: { interception: true } },
  superior_technique: { name: 'Superior Technique', description: 'Learn one Battle Master maneuver, gain 1d6 superiority die', bonus: { maneuver: 1 } },
  thrown_weapon_fighting: { name: 'Thrown Weapon Fighting', description: '+2 damage with thrown weapons, draw as part of attack', bonus: { thrownDamage: 2 } },
  unarmed_fighting: { name: 'Unarmed Fighting', description: 'Unarmed strikes deal 1d6+STR (1d8 if both hands free)', bonus: { unarmedDie: 6 } },
};

// --- Sneak Attack Scaling ---
export const SNEAK_ATTACK_DICE = {
  1: '1d6', 2: '1d6', 3: '2d6', 4: '2d6', 5: '3d6', 6: '3d6', 7: '4d6', 8: '4d6', 9: '5d6', 10: '5d6',
  11: '6d6', 12: '6d6', 13: '7d6', 14: '7d6', 15: '8d6', 16: '8d6', 17: '9d6', 18: '9d6', 19: '10d6', 20: '10d6',
};

// --- Channel Divinity Options ---
export const CHANNEL_DIVINITY = {
  turn_undead: { name: 'Turn Undead', description: 'Undead within 30 feet make WIS save or flee for 1 minute', uses: 'scaling' },
  preserve_life: { name: 'Preserve Life', description: 'Restore 5 x cleric level HP to creatures within 30 feet (max half HP each)', uses: 1 },
  guided_strike: { name: 'Guided Strike', description: '+10 bonus to an attack roll', uses: 1 },
  war_gods_blessing: { name: 'War God\'s Blessing', description: 'Grant +10 to an ally\'s attack roll as a reaction', uses: 1 },
  knowledge_of_the_ages: { name: 'Knowledge of the Ages', description: 'Gain proficiency in one skill or tool for 10 minutes', uses: 1 },
  read_thoughts: { name: 'Read Thoughts', description: 'Read surface thoughts of one creature, may cast Suggestion', uses: 1 },
};

// --- Ritual Spells ---
export const RITUAL_SPELLS = new Set([
  'alarm', 'comprehend_languages', 'detect_magic', 'detect_poison_and_disease', 'find_familiar', 'identify',
  'illusory_script', 'purify_food_and_drink', 'speak_with_animals', 'tensor\'s_floating_disk', 'unseen_servant',
  'animal_messenger', 'augury', 'beast_sense', 'gentle_repose', 'locate_animals_or_plants', 'magic_mouth',
  'silence', 'skywrite', 'feign_death', 'leomund\'s_tiny_hut', 'meld_into_stone', 'phantom_steed',
  'water_breathing', 'water_walk', 'divination', 'commune', 'commune_with_nature', 'contact_other_plane',
  'forbiddance', 'telepathic_bond', 'drawmij\'s_instant_summons',
]);

// --- Subclass Helper Functions ---
export function getSubclassForClass(className, subclassId) {
  const classKey = className.toLowerCase();
  const subclasses = SUBCLASSES[classKey];
  if (!subclasses) return null;
  return subclasses[subclassId] || null;
}

export function getSubclassFeature(className, subclassId, level) {
  const subclass = getSubclassForClass(className, subclassId);
  if (!subclass) return [];
  return Object.entries(subclass.features)
    .filter(([lvl]) => Number(lvl) <= level)
    .sort(([a], [b]) => Number(a) - Number(b))
    .flatMap(([lvl, feature]) =>
      (Array.isArray(feature) ? feature : [feature]).map(f => ({ level: Number(lvl), ...f }))
    );
}

export function getSubclassesForClass(className) {
  const classKey = className.toLowerCase();
  const subclasses = SUBCLASSES[classKey];
  if (!subclasses) return [];
  return Object.entries(subclasses).map(([id, data]) => ({ id, ...data }));
}

export function isRitualSpell(spellName) {
  if (!spellName) return false;
  return RITUAL_SPELLS.has(spellName.toLowerCase());
}

export function getFightingStyleBonus(styleName) {
  const style = FIGHTING_STYLES[styleName];
  return style ? style.bonus : null;
}

export function channelDivinityUses(level) {
  if (level >= 18) return 3;
  if (level >= 6) return 2;
  return 1;
}

// --- Eldritch Invocations ---
export const ELDRITCH_INVOCATIONS = {
  agonizing_blast: {
    name: 'Agonizing Blast',
    description: 'Add your Charisma modifier to the damage of your Eldritch Blast.',
    prerequisite: { cantrip: 'eldritch_blast' },
  },
  armor_of_shadows: {
    name: 'Armor of Shadows',
    description: 'Cast Mage Armor on yourself at will, without expending a spell slot or material components.',
  },
  ascendant_step: {
    name: 'Ascendant Step',
    description: 'Cast Levitate on yourself at will, without expending a spell slot or material components.',
    prerequisite: { level: 9 },
  },
  beast_speech: {
    name: 'Beast Speech',
    description: 'Cast Speak with Animals at will, without expending a spell slot.',
  },
  beguiling_influence: {
    name: 'Beguiling Influence',
    description: 'Gain proficiency in the Deception and Persuasion skills.',
  },
  bewitching_whispers: {
    name: 'Bewitching Whispers',
    description: 'Cast Compulsion once per long rest using a warlock spell slot.',
    prerequisite: { level: 7 },
  },
  book_of_ancient_secrets: {
    name: 'Book of Ancient Secrets',
    description: 'Learn 2 ritual spells from any class list. Add more ritual spells found during adventures. Cast them as rituals.',
    prerequisite: { pact: 'pact_of_the_tome' },
  },
  chains_of_carceri: {
    name: 'Chains of Carceri',
    description: 'Cast Hold Monster at will (targeting a celestial, fiend, or elemental) without expending a spell slot. Once per creature per long rest.',
    prerequisite: { level: 15, pact: 'pact_of_the_chain' },
  },
  cloak_of_flies: {
    name: 'Cloak of Flies',
    description: 'As a bonus action, surround yourself with a 5-foot aura of flies. Creatures in the aura take CHA mod poison damage, and you have advantage on Intimidation. Lasts until dismissed or incapacitated.',
    prerequisite: { level: 5 },
  },
  devils_sight: {
    name: 'Devil\'s Sight',
    description: 'See normally in darkness (both magical and non-magical) to a range of 120 feet.',
  },
  dreadful_word: {
    name: 'Dreadful Word',
    description: 'Cast Confusion once per long rest using a warlock spell slot.',
    prerequisite: { level: 7 },
  },
  eldritch_mind: {
    name: 'Eldritch Mind',
    description: 'You have advantage on Constitution saving throws to maintain concentration on a spell.',
  },
  eldritch_sight: {
    name: 'Eldritch Sight',
    description: 'Cast Detect Magic at will, without expending a spell slot.',
  },
  eldritch_spear: {
    name: 'Eldritch Spear',
    description: 'The range of your Eldritch Blast increases to 300 feet.',
    prerequisite: { cantrip: 'eldritch_blast' },
  },
  eldritch_smite: {
    name: 'Eldritch Smite',
    description: 'Once per turn when you hit a creature with your pact weapon, expend a warlock spell slot to deal +1d8 force per spell level and knock it prone (Huge or smaller, no save).',
    prerequisite: { level: 5, pact: 'pact_of_the_blade' },
  },
  eyes_of_the_rune_keeper: {
    name: 'Eyes of the Rune Keeper',
    description: 'You can read all writing in any language.',
  },
  far_scribe: {
    name: 'Far Scribe',
    description: 'Write names in your Book of Shadows. While on the same plane, you can cast Sending to a named creature without expending a spell slot or material components.',
    prerequisite: { level: 5, pact: 'pact_of_the_tome' },
  },
  fiendish_vigor: {
    name: 'Fiendish Vigor',
    description: 'Cast False Life on yourself at will as a 1st-level spell, without expending a spell slot or material components.',
  },
  gaze_of_two_minds: {
    name: 'Gaze of Two Minds',
    description: 'Use your action to touch a willing humanoid and perceive through their senses until the end of your next turn (extendable each turn). You are blinded and deafened to your own surroundings.',
  },
  ghostly_gaze: {
    name: 'Ghostly Gaze',
    description: 'As an action, gain the ability to see through solid objects to a range of 30 feet (as X-ray vision) until the end of your next turn. Once per short or long rest.',
    prerequisite: { level: 7 },
  },
  gift_of_the_depths: {
    name: 'Gift of the Depths',
    description: 'Breathe underwater. Gain a swimming speed equal to your walking speed. Cast Water Breathing once per long rest.',
    prerequisite: { level: 5 },
  },
  gift_of_the_ever_living_ones: {
    name: 'Gift of the Ever-Living Ones',
    description: 'When your familiar is within 100 feet of you, any healing dice rolled for you are treated as maximum.',
    prerequisite: { pact: 'pact_of_the_chain' },
  },
  gift_of_the_protectors: {
    name: 'Gift of the Protectors',
    description: 'Write names in your Book of Shadows. When a named creature drops to 0 HP but is not killed outright, they drop to 1 HP instead. Once per name per long rest.',
    prerequisite: { level: 9, pact: 'pact_of_the_tome' },
  },
  grasp_of_hadar: {
    name: 'Grasp of Hadar',
    description: 'When you hit with Eldritch Blast, you can pull the target up to 10 feet closer to you.',
    prerequisite: { cantrip: 'eldritch_blast' },
  },
  improved_pact_weapon: {
    name: 'Improved Pact Weapon',
    description: 'Your pact weapon counts as a +1 magic weapon (if not already magical with a +X bonus). You can use it as a spellcasting focus. You can summon a longbow, shortbow, light crossbow, or heavy crossbow as your pact weapon.',
    prerequisite: { pact: 'pact_of_the_blade' },
  },
  investment_of_the_chain_master: {
    name: 'Investment of the Chain Master',
    description: 'Your familiar gains: flying/swimming speed 40 ft, uses your spell DC for its abilities, damage resistance (reaction), bonus action to command it to Attack. It can attack as a bonus action for you.',
    prerequisite: { pact: 'pact_of_the_chain' },
  },
  lance_of_lethargy: {
    name: 'Lance of Lethargy',
    description: 'When you hit with Eldritch Blast, reduce the target\'s speed by 10 feet until the end of your next turn.',
    prerequisite: { cantrip: 'eldritch_blast' },
  },
  lifedrinker: {
    name: 'Lifedrinker',
    description: 'When you hit with your pact weapon, deal bonus necrotic damage equal to your CHA modifier (minimum 1).',
    prerequisite: { level: 12, pact: 'pact_of_the_blade' },
  },
  maddening_hex: {
    name: 'Maddening Hex',
    description: 'As a bonus action, cause psychic damage equal to your CHA modifier to a creature under your Hex or curse within 30 feet, and to each creature you choose within 5 feet of it.',
    prerequisite: { level: 5 },
  },
  mask_of_many_faces: {
    name: 'Mask of Many Faces',
    description: 'Cast Disguise Self at will, without expending a spell slot.',
  },
  master_of_myriad_forms: {
    name: 'Master of Myriad Forms',
    description: 'Cast Alter Self at will, without expending a spell slot.',
    prerequisite: { level: 15 },
  },
  minions_of_chaos: {
    name: 'Minions of Chaos',
    description: 'Cast Conjure Elemental once per long rest using a warlock spell slot.',
    prerequisite: { level: 9 },
  },
  mire_the_mind: {
    name: 'Mire the Mind',
    description: 'Cast Slow once per long rest using a warlock spell slot.',
    prerequisite: { level: 5 },
  },
  misty_visions: {
    name: 'Misty Visions',
    description: 'Cast Silent Image at will, without expending a spell slot or material components.',
  },
  one_with_shadows: {
    name: 'One with Shadows',
    description: 'In dim light or darkness, use your action to become invisible until you move, take an action, or use a reaction.',
    prerequisite: { level: 5 },
  },
  otherworldly_leap: {
    name: 'Otherworldly Leap',
    description: 'Cast Jump on yourself at will, without expending a spell slot or material components.',
    prerequisite: { level: 9 },
  },
  protection_of_the_talisman: {
    name: 'Protection of the Talisman',
    description: 'When the wearer of your talisman fails a saving throw, they can add a d4 to the roll. Usable a number of times equal to your proficiency bonus per long rest.',
    prerequisite: { level: 7, pact: 'pact_of_the_talisman' },
  },
  rebuke_of_the_talisman: {
    name: 'Rebuke of the Talisman',
    description: 'When the wearer of your talisman is hit by an attacker you can see within 30 feet, use your reaction to deal psychic damage equal to your proficiency bonus to the attacker and push them 10 feet.',
    prerequisite: { pact: 'pact_of_the_talisman' },
  },
  relentless_hex: {
    name: 'Relentless Hex',
    description: 'As a bonus action, teleport up to 30 feet to an unoccupied space you can see within 5 feet of a creature cursed by your Hex or a warlock feature (such as Hexblade\'s Curse or Sign of Ill Omen).',
    prerequisite: { level: 7 },
  },
  repelling_blast: {
    name: 'Repelling Blast',
    description: 'When you hit a creature with Eldritch Blast, you can push them 10 feet away from you in a straight line.',
    prerequisite: { cantrip: 'eldritch_blast' },
  },
  sculptor_of_flesh: {
    name: 'Sculptor of Flesh',
    description: 'Cast Polymorph once per long rest using a warlock spell slot.',
    prerequisite: { level: 7 },
  },
  shroud_of_shadow: {
    name: 'Shroud of Shadow',
    description: 'Cast Invisibility at will, without expending a spell slot.',
    prerequisite: { level: 15 },
  },
  sign_of_ill_omen: {
    name: 'Sign of Ill Omen',
    description: 'Cast Bestow Curse once per long rest using a warlock spell slot.',
    prerequisite: { level: 5 },
  },
  thief_of_five_fates: {
    name: 'Thief of Five Fates',
    description: 'Cast Bane once per long rest using a warlock spell slot.',
  },
  thirsting_blade: {
    name: 'Thirsting Blade',
    description: 'When you take the Attack action with your pact weapon, you can attack twice instead of once.',
    prerequisite: { level: 5, pact: 'pact_of_the_blade' },
  },
  tomb_of_levistus: {
    name: 'Tomb of Levistus',
    description: 'As a reaction when you take damage, entomb yourself in ice. Gain 10 temporary HP per warlock level, which takes as much of the triggering damage as possible. You are incapacitated and your speed is 0 until the end of your next turn. Once per short or long rest.',
    prerequisite: { level: 5 },
  },
  tricksters_escape: {
    name: 'Trickster\'s Escape',
    description: 'Cast Freedom of Movement once per long rest without expending a spell slot.',
    prerequisite: { level: 7 },
  },
  undying_servitude: {
    name: 'Undying Servitude',
    description: 'Cast Animate Dead once per long rest without expending a spell slot. You can only have one undead from this invocation at a time.',
    prerequisite: { level: 5 },
  },
  visions_of_distant_realms: {
    name: 'Visions of Distant Realms',
    description: 'Cast Arcane Eye at will, without expending a spell slot.',
    prerequisite: { level: 15 },
  },
  voice_of_the_chain_master: {
    name: 'Voice of the Chain Master',
    description: 'Communicate telepathically with your familiar and perceive through its senses as long as you are on the same plane. Speak in your own voice through your familiar.',
    prerequisite: { pact: 'pact_of_the_chain' },
  },
  whispers_of_the_grave: {
    name: 'Whispers of the Grave',
    description: 'Cast Speak with Dead at will, without expending a spell slot.',
    prerequisite: { level: 9 },
  },
  witch_sight: {
    name: 'Witch Sight',
    description: 'See the true form of any shapechanger or creature concealed by illusion or transmutation magic within 30 feet.',
    prerequisite: { level: 15 },
  },
};

// --- Eldritch Invocation Helpers ---
export function getInvocationsForLevel(level) {
  // Number of invocations known scales with Warlock level
  if (level >= 17) return 8;
  if (level >= 15) return 7;
  if (level >= 12) return 6;
  if (level >= 9) return 5;
  if (level >= 7) return 4;
  if (level >= 5) return 3;
  if (level >= 2) return 2;
  return 0;
}

export function getAvailableInvocations(character, level) {
  if (!character) return [];
  const hasBlast = character.knownSpells?.includes('eldritch_blast') || character.knownCantrips?.includes('eldritch_blast');
  const pactBoon = character.pactBoon || (character.subclass ? null : null);

  return Object.entries(ELDRITCH_INVOCATIONS).filter(([, inv]) => {
    if (inv.prerequisite) {
      if (inv.prerequisite.level && level < inv.prerequisite.level) return false;
      if (inv.prerequisite.cantrip && inv.prerequisite.cantrip === 'eldritch_blast' && !hasBlast) return false;
      if (inv.prerequisite.pact && inv.prerequisite.pact !== pactBoon) return false;
    }
    return true;
  }).map(([id, data]) => ({ id, ...data }));
}

export function getInvocation(invocationId) {
  return ELDRITCH_INVOCATIONS[invocationId] || null;
}
