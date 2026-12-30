import { SKILLS } from './character-systems';

export const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

export const ABILITY_NAMES = {
  str: 'Strength', dex: 'Dexterity', con: 'Constitution',
  int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma',
};

export const SKILL_ABILITY = Object.fromEntries(
  Object.entries(SKILLS).map(([key, data]) => [key, data.ability])
);

export const SKILL_LABELS = Object.fromEntries(
  Object.entries(SKILLS).map(([key, data]) => [key, data.name])
);

// Standard 5e difficulty classes.
export const DCS = { very_easy: 5, easy: 10, medium: 15, hard: 20, very_hard: 25, nearly_impossible: 30 };

export function rollDie(sides = 20, random = Math.random) {
  return Math.floor(random() * sides) + 1;
}

export function abilityMod(score) {
  return Math.floor(((score ?? 10) - 10) / 2);
}

export function rollD20({ mode = 'normal', modifier = 0, random = Math.random } = {}) {
  const a = rollDie(20, random);
  const b = rollDie(20, random);
  let natural = a;
  if (mode === 'advantage') natural = Math.max(a, b);
  else if (mode === 'disadvantage') natural = Math.min(a, b);
  return {
    natural,
    rolls: mode === 'normal' ? [a] : [a, b],
    mode,
    modifier,
    total: natural + modifier,
    critical: natural === 20,
    fumble: natural === 1,
  };
}

// Parses and rolls dice expressions such as "2d6+3", "1d8 - 1", or "4".
export function rollExpression(expression, random = Math.random) {
  const raw = String(expression ?? '').replace(/\s+/g, '').toLowerCase();
  if (!raw) return { expression: '0', total: 0, rolls: [], modifier: 0, detail: '0' };
  const terms = raw.match(/[+-]?[^+-]+/g) || [];
  let total = 0;
  let modifier = 0;
  const rolls = [];
  const parts = [];
  for (const term of terms) {
    const sign = term.startsWith('-') ? -1 : 1;
    const body = term.replace(/^[+-]/, '');
    const dice = body.match(/^(\d*)d(\d+)$/);
    if (dice) {
      const count = Math.min(50, parseInt(dice[1] || '1', 10));
      const sides = Math.max(2, Math.min(1000, parseInt(dice[2], 10)));
      const values = Array.from({ length: count }, () => rollDie(sides, random));
      total += sign * values.reduce((a, b) => a + b, 0);
      rolls.push(...values.map(v => ({ sides, result: v, sign })));
      parts.push(`${sign < 0 ? '-' : '+'}${count}d${sides}`);
    } else if (/^\d+$/.test(body)) {
      const value = parseInt(body, 10);
      total += sign * value;
      modifier += sign * value;
      parts.push(`${sign < 0 ? '-' : '+'}${value}`);
    }
  }
  return {
    expression: raw,
    total,
    rolls,
    modifier,
    detail: `${parts.join(' ').replace(/^\+/, '')} = ${total}`,
  };
}

export function proficiencyFor(skill, { skillProficiencies = [], skillExpertise = [], proficiencyBonus = 2 }) {
  if (skillExpertise.includes(skill)) return proficiencyBonus * 2;
  if (skillProficiencies.includes(skill)) return proficiencyBonus;
  return 0;
}

export function skillModifier(character, skill, {
  proficiencyBonus = 2, skillProficiencies = [], skillExpertise = [],
} = {}) {
  const ability = SKILL_ABILITY[skill] || 'dex';
  const mod = abilityMod(character?.stats?.[ability] ?? 10);
  const prof = proficiencyFor(skill, { skillProficiencies, skillExpertise, proficiencyBonus });
  return { skill, ability, abilityMod: mod, proficiency: prof, modifier: mod + prof };
}

export function saveModifier(character, ability, {
  proficiencyBonus = 2, saveProficiencies = [],
} = {}) {
  const mod = abilityMod(character?.stats?.[ability] ?? 10);
  const proficiency = saveProficiencies.includes(ability) ? proficiencyBonus : 0;
  return { ability, abilityMod: mod, proficiency, modifier: mod + proficiency };
}

export function rollSkillCheck({ character, skill, dc = 15, mode = 'normal', bonus = 0, proficiencyBonus, skillProficiencies, skillExpertise, random = Math.random }) {
  const skillData = skillModifier(character, skill, { proficiencyBonus, skillProficiencies, skillExpertise });
  const roll = rollD20({ mode, modifier: skillData.modifier + bonus, random });
  return {
    ...roll,
    kind: 'skill',
    skill,
    label: SKILL_LABELS[skill] || skill,
    ability: skillData.ability,
    abilityMod: skillData.abilityMod,
    proficiency: skillData.proficiency,
    dc,
    success: roll.total >= dc,
    criticalSuccess: roll.natural === 20,
    criticalFailure: roll.natural === 1,
  };
}

export function rollSavingThrow({ character, ability, dc = 15, mode = 'normal', bonus = 0, proficiencyBonus, saveProficiencies, random = Math.random }) {
  const saveData = saveModifier(character, ability, { proficiencyBonus, saveProficiencies });
  const roll = rollD20({ mode, modifier: saveData.modifier + bonus, random });
  return {
    ...roll,
    kind: 'save',
    ability,
    label: `${ABILITY_NAMES[ability] || ability} save`,
    abilityMod: saveData.abilityMod,
    proficiency: saveData.proficiency,
    dc,
    success: roll.total >= dc,
    criticalSuccess: roll.natural === 20,
    criticalFailure: roll.natural === 1,
  };
}

export function rollContest({ attacker, defender, skill = 'athletics', ...rest }) {
  const a = rollSkillCheck({ character: attacker?.character, skill, dc: 0, ...rest });
  const b = rollSkillCheck({ character: defender?.character, skill, dc: 0, ...rest });
  return { ...a, opponent: b, success: a.total >= b.total, kind: 'contest' };
}

export function formatRoll(roll) {
  if (!roll) return '';
  const mode = roll.mode === 'advantage' ? ' (advantage)' : roll.mode === 'disadvantage' ? ' (disadvantage)' : '';
  const second = roll.rolls?.length > 1 ? ` of [${roll.rolls.join(', ')}]` : '';
  return `${roll.label || roll.kind}: d20(${roll.natural})${second} ${roll.modifier >= 0 ? '+' : ''}${roll.modifier} = ${roll.total} vs DC ${roll.dc} — ${roll.success ? 'Success' : 'Failure'}${mode}`;
}

export function describeCheck(check) {
  if (!check) return '';
  const first = formatRoll(check);
  if (check.criticalSuccess) return `${first} (natural 20 — critical success!)`;
  if (check.criticalFailure) return `${first} (natural 1 — critical failure!)`;
  return first;
}

// Infers the most likely 5e skill from free-text actions. Returns null for
// actions with no meaningful uncertain outcome.
const CHECK_RULES = [
  [/\b(animal handling|animal_handling|calm.*animal|ride|soothe.*beast)\b/, 'animal_handling'],
  [/\b(sleight of hand|sleight_of_hand|pickpocket|palm|sleight|pick (a )?lock|lockpick|disarm.*trap|thieves'? tools)\b/, 'sleight_of_hand'],
  [/\b(sneak|stealth|hide|quietly|shadow|slip past)\b/, 'stealth'],
  [/\b(perceive|perception|listen|look around|spot|notice|scan|watch|search the area)\b/, 'perception'],
  [/\b(investigate|investigation|examine|inspect|search (for )?clue|deduce|study)\b/, 'investigation'],
  [/\b(climb|jump|swim|lift|push|pull|athlet|athletics|grapple|force (open|the))\b/, 'athletics'],
  [/\b(balance|tumble|acrobat|acrobatics|flip|squeeze through|dodge.*trap)\b/, 'acrobatics'],
  [/\b(persuade|persuasion|convince|negotiate|plead|reason with|talk.*into)\b/, 'persuasion'],
  [/\b(lie|deceive|deception|bluff|disguise|trick|feign)\b/, 'deception'],
  [/\b(intimidate|intimidation|threaten|scare|menace|coerce)\b/, 'intimidation'],
  [/\b(insight|read (his|her|their|the).*(face|motive)|sense motive|tell if.*lying)\b/, 'insight'],
  [/\b(arcana|arcane|identify.*rune|magical.*nature|read.*rune)\b/, 'arcana'],
  [/\b(history|historical|remember.*lore|recall.*legend)\b/, 'history'],
  [/\b(nature|plant|animal|track|wilderness|forage)\b/, 'nature'],
  [/\b(religion|divine|pray|god|ritual)\b/, 'religion'],
  [/\b(medicine|bandage|heal|stabilize|treat.*wound)\b/, 'medicine'],
  [/\b(survival|navigate|camp|follow.*track|weather)\b/, 'survival'],
  [/\b(sing|dance|perform|performance|play.*instrument|entertain)\b/, 'performance'],
];

export function inferCheck(action, { difficulty = 'Medium' } = {}) {
  const lower = String(action || '').toLowerCase();
  if (!lower || lower.length < 3) return null;
  const match = CHECK_RULES.find(([pattern]) => pattern.test(lower));
  if (!match) return null;
  const base = difficulty === 'Easy' ? DCS.easy : difficulty === 'Hard' ? DCS.hard : DCS.medium;
  const adjust = /\b(carefully|slowly|methodically|steady|patiently)\b/.test(lower) ? -2
    : /\b(reckless|quickly|boldly|blindly|immediately)\b/.test(lower) ? 2 : 0;
  return {
    skill: match[1],
    dc: Math.max(DCS.very_easy, base + adjust),
    reason: `uncertain ${SKILL_LABELS[match[1]] || match[1]} action`,
  };
}

// Explicit "check stealth", "save dex", "roll 2d6+3" parsing for chat.
export function parseDiceCommand(input) {
  const text = String(input || '').trim();
  let m = text.match(/^(?:roll|r)\s+([0-9dD+\-*\s]+)$/i);
  if (m) return { type: 'expression', expression: m[1] };
  m = text.match(/^(?:check|skill check)\s+([a-z_ ]+?)(?:\s+(adv|advantage|dis|disadvantage))?$/i);
  if (m) {
    const skill = m[1].trim().toLowerCase().replace(/\s+/g, '_');
    if (SKILLS[skill]) {
      return { type: 'skill', skill, mode: /adv/i.test(m[2] || '') ? 'advantage' : /dis/i.test(m[2] || '') ? 'disadvantage' : 'normal' };
    }
  }
  m = text.match(/^roll\s+([a-z_ ]+?)(?:\s+(adv|advantage|dis|disadvantage))?$/i);
  if (m) {
    const skill = m[1].trim().toLowerCase().replace(/\s+/g, '_');
    if (SKILLS[skill]) {
      return { type: 'skill', skill, mode: /adv/i.test(m[2] || '') ? 'advantage' : /dis/i.test(m[2] || '') ? 'disadvantage' : 'normal' };
    }
  }
  m = text.match(/^save\s+(str|dex|con|int|wis|cha)(?:\s+(adv|advantage|dis|disadvantage))?$/i);
  if (m) return { type: 'save', ability: m[1].toLowerCase(), mode: /adv/i.test(m[2] || '') ? 'advantage' : /dis/i.test(m[2] || '') ? 'disadvantage' : 'normal' };
  m = text.match(/^(?:roll|r)\s+(?:dice|d20|dice d20)$/i);
  if (m) return { type: 'expression', expression: '1d20' };
  return null;
}
