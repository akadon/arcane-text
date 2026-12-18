import { CLASS_SKILLS, CLASS_SAVES, RACE_LANGUAGES, RACE_SENSES, getProficiencyBonus } from '../services/character-systems';
import { getSpellSlotsForLevel, getSpellsForClass } from '../services/class-spells';
import { getSpell } from '../services/spellbook';

export function startingSpells(charClass, level) {
  const names = new Set(getSpellsForClass(charClass, Math.min(3, level)));
  const pool = Array.from(names, name => {
    const data = getSpell(name);
    return { name, level: data?.level ?? 0, school: data?.school || 'evocation', prepared: true };
  });
  return [...pool.filter(spell => !spell.level).slice(0, 3), ...pool.filter(spell => spell.level).slice(0, 3)];
}

// The opening draft must see a complete character. Initializing via a second
// React effect let the first reply replace spells and proficiencies with defaults.
export function startingAbilities({ class: charClass, race }) {
  const skills = CLASS_SKILLS[charClass];
  const spellSlots = getSpellSlotsForLevel(charClass, 1);
  return {
    spellSlots,
    knownSpells: spellSlots.level1.max ? startingSpells(charClass, 1) : [],
    proficiencyBonus: getProficiencyBonus(1),
    skillProficiencies: skills ? skills.from.slice(0, skills.count) : [],
    saveProficiencies: [...(CLASS_SAVES[charClass] || [])],
    languages: [...new Set(['Common', ...(RACE_LANGUAGES[race] || [])])],
    senses: RACE_SENSES[race] || { darkvision: 0, special: null },
  };
}
