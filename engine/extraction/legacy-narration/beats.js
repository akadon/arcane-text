// Pure structural beat-pacing classifier & loop detector.
// Detects consecutive repeated mystery/warning beats (Day 2 Turn 94 failure mode)
// so the narrator advances consequences or answers instead of recycling clues.

export function classifySceneBeat(text = '', command = '') {
  const combined = `${command} ${text}`.toLowerCase();
  if (/\b(?:wake|sleep|rest|camp|tea|coffee|breakfast|lunch|dinner|bath|soak|sit quietly|quiet evening)\b/.test(combined)) return 'quiet_rest';
  if (/\b(?:attack|strike|slash|stab|ambush|clash|lunge|parry|blood)\b/.test(combined)) return 'conflict';
  if (/\b(?:ears prick|tail bursts|fur spreads|muzzle|scales spread|transform|morph|hex takes hold)\b/.test(combined)) return 'transformation_onset';
  if (/\b(?:offer|contract|terms|wage|bargain|deal|negotiate|sign|agree|decline)\b/.test(combined)) return 'negotiation';
  if (/\b(?:arrive|gate|dock|bridge|harbor|cross(?:es|ed)|step into|enter(?:s|ed))\b/.test(combined)) return 'travel_arrival';
  if (/\b(?:warning|omen|whisper|footsteps|shadow moves|unease|tremor|creak)\b/.test(combined)) return 'hazard_warning';
  if (/\b(?:clue|seal|wax|mark|cipher|manifest|ledger|crate|standing stone|rune|etched)\b/.test(combined)) return 'clue_found';
  if (/\b(?:ask|question|tell me|what|why|how|who|where)\b/.test(String(command || '').toLowerCase())) return 'inquiry';
  return 'exploration';
}

export function detectBeatLoop(history = []) {
  const recent = (Array.isArray(history) ? history : [])
    .filter(e => e && e.type === 'narration' && e.text)
    .slice(-3);
  if (recent.length < 3) return '';
  const beats = recent.map(e => classifySceneBeat(e.text, ''));
  const repetitive = beats.every(b => b === 'clue_found' || b === 'hazard_warning');
  if (!repetitive) return '';
  return 'Break the repeated mystery-cue loop: deliver a concrete answer, witness reaction, or resolved consequence before introducing another omen or clue.';
}

export function buildWitnessBoundaries(state = {}, activeText = '') {
  const textLower = String(activeText || '').toLowerCase();
  const events = (state.causalEvents || []).slice(-10);
  const currentLoc = String(state.currentLocation || '').toLowerCase();
  const absent = [];
  for (const npc of (state.codex?.npcs || [])) {
    const name = npc?.name;
    if (!name || !textLower.includes(name.toLowerCase())) continue;
    const memLoc = String(state.npcMemory?.[name]?.location || '').toLowerCase();
    if (memLoc && currentLoc && memLoc !== currentLoc) {
      const missed = events.find(ev => String(ev.location || '').toLowerCase() === currentLoc);
      if (missed) absent.push(name);
    }
    if (absent.length >= 2) break;
  }
  if (!absent.length) return '';
  return `Absent from earlier scene here: ${absent.join(', ')}. They only know what was told to them.`.slice(0, 140);
}
