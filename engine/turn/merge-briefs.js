// Deterministic Stage-2 Pre-Turn Brief Merger (zero LLM round-trip).
// Reconciles World & Rules bundle output with Minds & Continuity bundle output without contradictions.

function cleanLine(value, max = 180) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

export function mergePreTurnBriefs(worldBrief = null, mindsBrief = null, state = {}) {
  const sections = [];
  const conflicts = [];
  const isCalm = Boolean(worldBrief?.calmBeat || mindsBrief?.calmBeat);
  const inCombat = Boolean(state?.combat?.active);

  if (worldBrief?.staging) sections.push(`Staging: ${cleanLine(worldBrief.staging)}`);
  if (worldBrief?.ecology) sections.push(`Atmosphere: ${cleanLine(worldBrief.ecology)}`);
  if (worldBrief?.rulesNote) sections.push(`Rules: ${cleanLine(worldBrief.rulesNote)}`);

  if (inCombat && worldBrief?.combatTempo) {
    sections.push(`Combat Tempo: ${cleanLine(worldBrief.combatTempo)}`);
  } else if (worldBrief?.telegraph && !isCalm) {
    sections.push(`Telegraph: ${cleanLine(worldBrief.telegraph)}`);
  } else if (worldBrief?.telegraph && isCalm) {
    conflicts.push('suppressed_telegraph_on_calm_beat');
  }

  if (mindsBrief?.playerTone) sections.push(`Player Tone: ${cleanLine(mindsBrief.playerTone, 80)}`);
  if (Array.isArray(mindsBrief?.npcNotes) && mindsBrief.npcNotes.length > 0) {
    sections.push(`NPC Minds: ${mindsBrief.npcNotes.slice(0, 4).map(n => cleanLine(n, 110)).join(' | ')}`);
  }
  if (mindsBrief?.memoryRecall) sections.push(`Memory Recall: ${cleanLine(mindsBrief.memoryRecall, 200)}`);
  if (mindsBrief?.morphCue) sections.push(`Form/Posture: ${cleanLine(mindsBrief.morphCue, 140)}`);
  if (mindsBrief?.spiritRule && (state?.deathSaves?.failures >= 3 || state?.character?.hp <= 0)) {
    sections.push(`Afterlife: ${cleanLine(mindsBrief.spiritRule, 160)}`);
  }

  const pace = isCalm ? 'calm' : cleanLine(worldBrief?.paceMode || 'steady', 24);
  if (pace) sections.push(`Pace: ${pace}`);

  return {
    briefsText: sections.join('\n').slice(0, 1400),
    paceMode: pace,
    conflicts,
    mergedDeterministically: true,
  };
}
