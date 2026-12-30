// Deterministic Stage-2 Pre-Turn Brief Merger (zero LLM round-trip).
// Reconciles World & Rules bundle output with Minds & Continuity bundle output
// without contradictions, deduplicating overlapping cues cleanly.

function cleanLine(value, max = 180) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

export function mergePreTurnBriefs(worldBrief = null, mindsBrief = null, state = {}) {
  const sections = [];
  const seen = new Set();
  const conflicts = [];
  const isCalm = Boolean(worldBrief?.calmBeat || mindsBrief?.calmBeat);
  const inCombat = Boolean(state?.combat?.active);

  const pushUnique = (label, raw, max = 180) => {
    const val = cleanLine(raw, max);
    if (!val) return;
    const key = val.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    sections.push(`${label}: ${val}`);
  };

  pushUnique('Staging', worldBrief?.staging);
  pushUnique('Atmosphere', worldBrief?.ecology || worldBrief?.sensoryAnchor);
  if (worldBrief?.sensoryAnchor && worldBrief?.ecology) {
    pushUnique('Sensory Anchor', worldBrief.sensoryAnchor, 120);
  }
  pushUnique('Affordance', worldBrief?.affordanceHint, 140);
  pushUnique('Rules', worldBrief?.rulesNote);

  if (inCombat && worldBrief?.combatTempo) {
    pushUnique('Combat Tempo', worldBrief.combatTempo, 120);
  } else if (worldBrief?.telegraph && !isCalm) {
    pushUnique('Telegraph', worldBrief.telegraph);
  } else if (worldBrief?.telegraph && isCalm) {
    conflicts.push('suppressed_telegraph_on_calm_beat');
  }

  pushUnique('Player Tone', mindsBrief?.playerTone, 80);
  if (Array.isArray(mindsBrief?.npcNotes) && mindsBrief.npcNotes.length > 0) {
    const joined = mindsBrief.npcNotes.slice(0, 4).map(n => cleanLine(n, 110)).filter(Boolean).join(' | ');
    pushUnique('NPC Minds', joined, 320);
  }
  pushUnique('Voice Cadence', mindsBrief?.voiceCue, 140);
  pushUnique('Memory Recall', mindsBrief?.memoryRecall, 200);
  pushUnique('Form/Posture', mindsBrief?.morphCue, 140);
  if (mindsBrief?.spiritRule && (state?.deathSaves?.failures >= 3 || state?.character?.hp <= 0)) {
    pushUnique('Afterlife', mindsBrief.spiritRule, 160);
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
