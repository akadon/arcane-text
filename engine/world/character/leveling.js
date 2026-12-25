import { getSkillModifier, getProficiencyBonus } from './skills.js';
import { getHitDie } from './defense.js';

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
