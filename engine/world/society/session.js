// ═══════════════════════════════════════════════════════════════
// CONTENT SAFETY / X-CARD SYSTEM
// ═══════════════════════════════════════════════════════════════
export const SAFETY_TOOLS = {
  xCard: { name: 'X-Card', description: 'Tap to immediately skip/rewind uncomfortable content. The AI will rewind to before the content and offer a different direction.', trigger: 'x-card' },
  openDoor: { name: 'Open Door', description: 'Players can leave or pause the game at any time with no explanation needed. Content boundaries are respected.', trigger: 'pause' },
  lines: { name: 'Lines & Veils', description: 'Lines: content that will never appear. Veils: content that can happen off-screen but not described in detail.', items: ['sexual violence', 'child harm', 'graphic torture', 'body horror', 'spiders'] },
  contentWarnings: { name: 'Content Warnings', description: 'The AI will warn before potentially disturbing content and offer to skip, veil, or proceed.', categories: ['horror', 'body horror', 'psychological horror', 'extreme violence', 'phobias'] },
};

export function isContentFlagged(narrative, flaggedTopics = []) {
  const lower = narrative.toLowerCase();
  const defaultFlags = ['sexual assault', 'rape', 'child abuse', 'torture of children'];
  const allFlags = [...defaultFlags, ...flaggedTopics];
  return allFlags.some(flag => lower.includes(flag));
}

export function getSafetyResponse(triggerType) {
  if (triggerType === 'x-card') return '✋ Content skipped. The story rewinds slightly. Let\'s go in a different direction.';
  if (triggerType === 'pause') return '⏸ Game paused. Take your time. Type "continue" when ready.';
  return 'Content boundary noted. Adjusting the narrative.';
}

// ═══════════════════════════════════════════════════════════════
// SESSION RECAP / AUTO-AUDIT
// ═══════════════════════════════════════════════════════════════
export function generateSessionRecap(history, turn, currentLocation, quests, character, companions) {
  let currentDay = 1;
  for (const entry of history.slice(-50)) {
    if (entry.type === 'day_break') currentDay++;
  }

  const recentActions = history.filter(h => h.type === 'action').slice(-8).map(h => h.text);
  const activeQuests = (quests?.active || []).map(q => q.title);
  const completedQuests = (quests?.completed || []).slice(-3).map(q => q.title);

  const recap = [];
  recap.push(`=== SESSION RECAP ===`);
  recap.push(`Character: ${character.name}, Level ${character.hp > 0 ? 'alive' : 'unconscious'}, HP ${character.hp}/${character.maxHp}`);
  recap.push(`Location: ${currentLocation} | Turn: ${turn} | Day: ${currentDay}`);
  if (companions?.length > 0) recap.push(`Companions: ${companions.map(c => c.name).join(', ')}`);
  if (activeQuests.length > 0) recap.push(`Active Quests: ${activeQuests.join('; ')}`);
  if (completedQuests.length > 0) recap.push(`Recently Completed: ${completedQuests.join('; ')}`);
  if (recentActions.length > 0) recap.push(`Recent Actions: ${recentActions.join(' > ')}`);
  recap.push(`========================`);

  return recap.join('\n');
}

export function generateWorldAudit(state) {
  const audit = [];
  audit.push('=== WORLD AUDIT ===');
  audit.push(`Act: ${state.act} | Tension: ${state.campaignArc?.tension || 0}/10`);
  if (state.campaignArc?.antagonistName) audit.push(`Antagonist: ${state.campaignArc.antagonistName}`);
  audit.push(`Factions: ${(state.factions || []).map(f => `${f.name}(${f.standing})`).join(', ') || 'none'}`);
  audit.push(`Weather: ${state.weather} | Time: ${state.timeOfDay}`);
  audit.push(`NPC Relations: ${Object.entries(state.npcMemory || {}).filter(([, m]) => Math.abs(m.relationship) >= 3).map(([n, m]) => `${n}(${m.relationship > 0 ? '+' : ''}${m.relationship})`).join(', ') || 'none significant'}`);
  audit.push(`Unresolved Choices: ${(state.playerChoices || []).filter(c => !c.resolved).length} pending`);
  audit.push(`Discovered Lore: ${(state.loreFragments || []).filter(l => l.found > 0).length} fragments`);
  if (Object.keys(state.legacyWorld || {}).length > 0) audit.push(`Legacy Events: ${Object.entries(state.legacyWorld).map(([k, v]) => `${k}=${v}`).join(', ')}`);
  audit.push('====================');
  return audit.join('\n');
}

// ═══════════════════════════════════════════════════════════════
// HOMEBREW TRANSPARENCY
// ═══════════════════════════════════════════════════════════════
export const OFFICIAL_RULES_SOURCES = ['PHB', 'DMG', 'MM', 'XGTE', 'TCE', 'FTOD', 'SCC', 'MPMM'];

export function isOfficialRule(ruleKey) {
  return OFFICIAL_RULES_SOURCES.some(src => ruleKey?.toUpperCase().includes(src));
}

export function markHomebrew(rule) {
  return { ...rule, homebrew: !isOfficialRule(rule.source), label: isOfficialRule(rule.source) ? 'RAW' : 'Homebrew' };
}
