// CaveBridge-inspired multi-step benign command batching & danger-halted Auto-Advance delves.

const HOSTILE_STEP_RE = /\b(?:attack|strike|stab|shoot|cast|fight|ambush|kill|ignite|detonate)\b/i;

export function splitCompoundBenignCommands(command = '') {
  const raw = String(command || '').trim();
  if (!raw) return [];
  // Never split hostile/combat sentences or quoted dialogue
  if (HOSTILE_STEP_RE.test(raw) || /["“].*["”]/.test(raw)) return [raw];
  const parts = raw
    .split(/\s*(?:,\s*(?:then\s+|and\s+)?|\band then\b|\bthen\b|;)\s*/i)
    .map(s => s.trim())
    .filter(s => s.length >= 3);
  if (parts.length <= 1 || parts.length > 4) return [raw];
  return parts;
}

export function runAutoAdvanceStep(state = {}, { direction = 'forward', maxSteps = 5, hazards = [], random = Math.random } = {}) {
  const steps = Math.max(1, Math.min(8, Math.round(Number(maxSteps) || 5)));
  const log = [];
  let torch = Number.isFinite(Number(state.delveTorch)) ? Number(state.delveTorch) : 6;
  let haltedBy = null;
  let stepsTaken = 0;

  for (let i = 1; i <= steps; i += 1) {
    if (torch <= 1) {
      haltedBy = { kind: 'torch_low', step: i, reason: 'Your torch gutters low; advancing further risks total darkness.' };
      break;
    }
    const scripted = hazards.find(h => h.step === i);
    if (scripted) {
      haltedBy = { kind: scripted.kind || 'hazard', step: i, reason: scripted.reason || `Encountered ${scripted.kind} at step ${i}.` };
      break;
    }
    const encounterRoll = Math.floor(random() * 6) + 1;
    if (encounterRoll === 1) {
      haltedBy = { kind: 'threat', step: i, reason: 'Movement echoes ahead in the corridor.' };
      break;
    }
    torch = Math.max(0, torch - 1);
    stepsTaken += 1;
    log.push(`Step ${i} (${direction}): passage clear · torch ${torch}.`);
  }

  return {
    stepsTaken,
    remainingTorch: torch,
    haltedBy,
    completed: !haltedBy,
    log,
  };
}
