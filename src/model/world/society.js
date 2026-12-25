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
