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
