import { SKILLS, getSkillModifier } from '../../services/character-systems';
import { getTransformationSkillBonus } from '../../services/transformations';
import { curseForCheck } from '../../services/curses';

export function getChoiceOddsLabel(choice, state = {}) {
  const rawCheck = String(choice?.check || '').toLowerCase().replace(/\s+/g, '_');
  if (!rawCheck) return '';
  const stats = state.character?.stats || {};
  const prof = state.proficiencyBonus || 2;
  const skillProfs = state.skillProficiencies || [];
  const expertise = state.skillExpertise || [];
  let bonus = null;
  if (SKILLS[rawCheck]) {
    bonus = getSkillModifier(rawCheck, stats, prof, skillProfs, expertise) + getTransformationSkillBonus(state.character, rawCheck);
  } else if (rawCheck === 'attack' || rawCheck === 'athletics') {
    bonus = Math.floor(((stats.str || 10) - 10) / 2) + prof + getTransformationSkillBonus(state.character, 'athletics');
  } else if (rawCheck === 'flee' || rawCheck === 'acrobatics') {
    bonus = Math.floor(((stats.dex || 10) - 10) / 2) + getTransformationSkillBonus(state.character, 'acrobatics');
  } else if (rawCheck === 'defense') {
    bonus = Math.floor(((stats.con || 10) - 10) / 2);
  }
  const cursed = Boolean(curseForCheck(state, rawCheck));
  const label = rawCheck.replace(/_/g, ' ');
  if (bonus === null) return cursed ? `${label} · Disadv` : label;
  const sign = bonus >= 0 ? `+${bonus}` : `${bonus}`;
  return `${label} ${sign}${cursed ? ' · Disadv' : ''}`;
}
