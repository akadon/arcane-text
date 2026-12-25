// --- Session Stats -------------------------------------------------------

/**
 * Compute aggregate statistics from the current game-state object.
 *
 * @param {object} state A game-state shape (the schema depends on the
 *   consuming application).  This function uses safe optional chaining so
 *   it degrades gracefully when fields are absent.
 * @returns {{
 *   totalTurns: number,
 *   combatEncounters: number,
 *   npcsMet: number,
 *   locationsDiscovered: number,
 *   questsCompleted: number,
 *   goldEarned: number,
 *   achievementsUnlocked: number,
 *   playTime: string,
 *   wordsWritten: number,
 * }}
 */
export function computeSessionStats(state = {}) {
  const rawHistory = Array.isArray(state.history) ? state.history : [];
  const texts = rawHistory
    .map(entry => (typeof entry === 'string' ? entry : entry?.text || ''))
    .filter(Boolean);

  const historyText = texts.join(' ');
  const wordsWritten = historyText ? historyText.split(/\s+/).filter(Boolean).length : 0;

  const combatKeywords = /\b(attack|combat|initiative|roll|damage|hp|armor|weapon|slash|stab|shoot|spell|fireball)\b/i;
  const combatEncounters = texts.filter((turn) => combatKeywords.test(turn)).length;

  const npcPattern = /\b[A-Z][a-z]+ (?:the )?[A-Z][a-z]+\b/g;
  const npcs = new Set();
  for (const turn of texts) {
    const matches = turn.match(npcPattern) || [];
    for (const m of matches) npcs.add(m.toLowerCase());
  }
  const npcsMet = npcs.size;

  const locationPattern = /\b(?:in|at|to|from) the ([A-Z][a-z]+(?: [A-Z][a-z]+)*)\b/g;
  const locations = new Set();
  for (const turn of texts) {
    let m;
    while ((m = locationPattern.exec(turn)) !== null) {
      locations.add(m[1].toLowerCase());
    }
  }
  const locationsDiscovered = locations.size;

  const questPattern = /\b(quest|mission|task) (?:complete|finished|done|accomplished)\b/i;
  const questLinePattern = /\bcompleted (?:the |a )?(?:quest|mission|task)[:.]?\s*["']?([^"'.]+)/gi;
  const questSet = new Set();
  for (const turn of texts) {
    let m;
    while ((m = questLinePattern.exec(turn)) !== null) {
      questSet.add(m[1].toLowerCase().trim());
    }
  }
  const questsCompleted =
    questSet.size > 0
      ? questSet.size
      : texts.filter((t) => questPattern.test(t)).length;

  let goldEarned = 0;
  const goldPattern = /\b(?:earned?|received?|found|looted?|gained?|collected?|rewarded?)\s+(\d+)\s+(?:gold|gp|coins)\b/gi;
  for (const turn of texts) {
    let m;
    while ((m = goldPattern.exec(turn)) !== null) {
      goldEarned += parseInt(m[1], 10) || 0;
    }
  }

  const achievementPattern = /\bachievement (?:unlocked|earned|gained)[:.]?\s*["']?([^"'.]+)/gi;
  const achievementSet = new Set();
  for (const turn of texts) {
    let m;
    while ((m = achievementPattern.exec(turn)) !== null) {
      achievementSet.add(m[1].toLowerCase().trim());
    }
  }
  const achievementsUnlocked = achievementSet.size;

  const totalTurns = rawHistory.length;
  const secondsEstimate = totalTurns * 30;
  const minutes = Math.floor(secondsEstimate / 60);
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  const playTime =
    hours > 0
      ? `${hours}h ${remainingMinutes}m`
      : `${remainingMinutes}m`;

  return {
    totalTurns,
    combatEncounters,
    npcsMet,
    locationsDiscovered,
    questsCompleted,
    goldEarned,
    achievementsUnlocked,
    playTime,
    wordsWritten,
  };
}
