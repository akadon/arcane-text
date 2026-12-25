// Deterministic SimAdventurers and FFXII/Dragon-Age-style 2->5 slot Gambit Companion Tactics.

export const GUILD_RANKS = [
  { rank: 'Copper', minPoints: 0, slots: 2, perk: 'Starter bounties unlocked' },
  { rank: 'Iron', minPoints: 10, slots: 3, perk: '50% off Vanguard road tolls' },
  { rank: 'Silver', minPoints: 25, slots: 3, perk: 'Unlocks Rift Courier & Whispering Frontier contracts' },
  { rank: 'Gold', minPoints: 50, slots: 4, perk: 'Tax-free trade in Aurelia & Helios-9 transit access' },
  { rank: 'Mithril', minPoints: 90, slots: 5, perk: 'Restricted relic vendors & elite party dispatches' },
  { rank: 'Adamantite', minPoints: 150, slots: 5, perk: 'High Council voice & apex Rift expeditions' },
];

export function maxGambitSlotsForRank(rank = 'Copper') {
  return (GUILD_RANKS.find(r => r.rank === rank) || GUILD_RANKS[0]).slots;
}

export const GAMBIT_PRESETS = {
  vanguard: [
    { trigger: 'enemy_charging', condition: 'Enemy preparing strike or Intent high', action: 'Intercept Strike (+2 cover / taunts foe)' },
    { trigger: 'enemy_hexed', condition: 'Enemy casting or applying hex', action: 'Disrupt Focus (deal bonus stagger)' },
    { trigger: 'ally_low', condition: 'Hero HP <= 35%', action: 'Shield Wall (+3 AC until next round)' },
    { trigger: 'escalated', condition: 'Escalation Die >= +3', action: 'Finish Cleave (double dice attack)' },
    { trigger: 'any', condition: 'Always active', action: 'Coordinate Flank (+2 attack bonus)' },
  ],
  healer: [
    { trigger: 'ally_low', condition: 'Hero HP <= 45%', action: 'Cast Healing Word (restore 1d6+3 HP)' },
    { trigger: 'strain_high', condition: 'Any Strain >= 4', action: 'Soothing Aura (-1 Strain on Mind/Body)' },
    { trigger: 'hex_active', condition: 'Hero cursed or poisoned', action: 'Channel Cleanse (advantage on next save)' },
    { trigger: 'ally_ok', condition: 'Party HP > 60%', action: 'Guiding Bolt (set next Ally advantage)' },
    { trigger: 'any', condition: 'Always active', action: 'Keep Watch (+2 passive perception)' },
  ],
  trickster: [
    { trigger: 'enemy_guarding', condition: 'Enemy guarding (+AC)', action: 'Feint & Strip Guard (negate +AC)' },
    { trigger: 'enemy_hexed', condition: 'Hero mid-transformation', action: 'Exploit Distraction (+1d6 sneak damage)' },
    { trigger: 'ally_low', condition: 'Hero HP <= 30%', action: 'Smoke Vial (+1 Escape/Disengage ease)' },
    { trigger: 'negotiation', condition: 'Dialogue or Parley turn', action: 'Whisper Leverage (+2 Insight/Deception)' },
    { trigger: 'any', condition: 'Always active', action: 'Scavenge Edge (+2 bonus gold after clash)' },
  ],
};

export function evaluateCompanionGambit(companion = {}, state = {}) {
  if (!companion) return null;
  const preset = companion.gambits || GAMBIT_PRESETS[companion.preset] || GAMBIT_PRESETS.vanguard;
  const slots = maxGambitSlotsForRank(state.guildRank || 'Copper');
  const activeRules = preset.slice(0, slots);
  const hpPct = (state.character?.hp || 10) / Math.max(1, state.character?.maxHp || 10);
  const maxStrain = Math.max(...Object.values(state.strain || { body: 0 }));
  const escalation = state.combat?.escalation ?? Math.max(0, (state.combat?.round || 1) - 1);
  const hasTrait = Boolean(state.combat?.threatTrait);

  const inCombat = Boolean(state.combat?.active);
  const enemies = (state.combat?.enemies || []).filter(e => !e.defeated && e.hp > 0);
  const enemyCharging = enemies.some(e => (e.cr || 1) >= 2) || (state.combat?.round || 1) % 3 === 1;
  const enemyGuarding = inCombat && ((state.combat?.round || 1) % 3 === 0);
  const hexActive = (state.curses || []).some(c => !c.removed)
    || (state.conditions || []).some(c => /poison|hex|cursed/i.test(c?.name || ''))
    || Boolean(state.character?.form);
  const negotiation = state.sceneType === 'dialogue' || Boolean(state.socialCombat);

  for (const rule of activeRules) {
    if (rule.trigger === 'ally_low' && hpPct <= 0.45) return { companion: companion.name, rule };
    if (rule.trigger === 'strain_high' && maxStrain >= 4) return { companion: companion.name, rule };
    if (rule.trigger === 'enemy_hexed' && (hasTrait || Boolean(state.character?.form))) return { companion: companion.name, rule };
    if (rule.trigger === 'hex_active' && hexActive) return { companion: companion.name, rule };
    if (rule.trigger === 'enemy_charging' && inCombat && enemyCharging) return { companion: companion.name, rule };
    if (rule.trigger === 'enemy_guarding' && enemyGuarding) return { companion: companion.name, rule };
    if (rule.trigger === 'ally_ok' && hpPct > 0.6) return { companion: companion.name, rule };
    if (rule.trigger === 'negotiation' && negotiation) return { companion: companion.name, rule };
    if (rule.trigger === 'escalated' && escalation >= 3) return { companion: companion.name, rule };
    if (rule.trigger === 'any') return { companion: companion.name, rule };
  }
  return activeRules[0] ? { companion: companion.name, rule: activeRules[0] } : null;
}

/**
 * Resolve a companion's active Gambit into concrete deterministic combat effects
 * (HP healing, Strain relief, guard AC buff, or sneak/flank damage) instead of text-only logs.
 */
export function executeCompanionGambit(companion = {}, state = {}, random = Math.random) {
  const picked = evaluateCompanionGambit(companion, state);
  if (!picked?.rule) return null;
  const { rule } = picked;
  const preset = companion.preset || 'vanguard';
  const hp = state.character?.hp ?? 10;
  const maxHp = state.character?.maxHp ?? 10;
  const activeFoe = (state.combat?.enemies || []).find(e => !e.defeated && e.hp > 0);

  if (preset === 'healer' && rule.trigger === 'ally_low' && hp < maxHp) {
    const heal = Math.floor(random() * 6) + 3;
    return {
      companion: companion.name,
      rule,
      kind: 'heal',
      heal,
      summary: `${companion.name} casts Healing Word (+${heal} HP)!`,
    };
  }
  if (preset === 'healer' && rule.trigger === 'strain_high') {
    const entries = Object.entries(state.strain || {}).sort((a, b) => (b[1] || 0) - (a[1] || 0));
    const topTrack = entries[0]?.[0] || 'body';
    if ((entries[0]?.[1] || 0) > 0) {
      return {
        companion: companion.name,
        rule,
        kind: 'relieve_strain',
        track: topTrack,
        delta: -1,
        summary: `${companion.name} channels Soothing Aura (-1 ${topTrack} Strain).`,
      };
    }
  }
  if (preset === 'vanguard' && (rule.trigger === 'ally_low' || rule.trigger === 'enemy_charging')) {
    const dmg = activeFoe ? Math.floor(random() * 6) + Math.max(1, Math.min(4, state.level || 1)) : 0;
    return {
      companion: companion.name,
      rule,
      kind: 'guard_strike',
      acBonus: 2,
      damage: dmg,
      targetId: activeFoe?.id || null,
      targetName: activeFoe?.name || '',
      summary: `${companion.name} intercepts with Shield Wall (+2 AC${dmg > 0 ? `, ${dmg} dmg to ${activeFoe.name}` : ''})!`,
    };
  }
  if (activeFoe) {
    const dmg = Math.floor(random() * 6) + (preset === 'trickster' ? 2 : 1);
    return {
      companion: companion.name,
      rule,
      kind: 'strike',
      damage: dmg,
      stripGuard: preset === 'trickster' && rule.trigger === 'enemy_guarding',
      targetId: activeFoe.id,
      targetName: activeFoe.name,
      summary: `${companion.name} executes ${rule.action.split('(')[0].trim()} (${dmg} dmg to ${activeFoe.name})!`,
    };
  }
  return {
    companion: companion.name,
    rule,
    kind: 'assist',
    summary: `${companion.name}: ${rule.action}`,
  };
}

export function recordCompanionMemory(companions = [], note = '', turn = 0) {
  if (!Array.isArray(companions) || companions.length === 0 || !note) return companions;
  return companions.map(c => {
    const prev = Array.isArray(c.memories) ? c.memories : [];
    if (prev.some(m => m.note === note)) return c;
    return { ...c, memories: [...prev, { note, turn }].slice(-8) };
  });
}

export function advanceSimAdventurers(sims = [], worldGraph = {}, random = Math.random) {
  const nodes = Object.keys(worldGraph?.nodes || {});
  if (nodes.length === 0) return sims;
  return (sims || []).map(sim => {
    if (sim.recruited || random() > 0.55) return sim;
    const nextLoc = nodes[Math.floor(random() * nodes.length)];
    const leveled = random() < 0.15 ? (sim.level || 1) + 1 : (sim.level || 1);
    const deedPool = [
      `Cleared stray hexes near ${nextLoc}`,
      `Delivered guild dispatches to ${nextLoc}`,
      `Escorted a merchant convoy through ${nextLoc}`,
      `Logged fresh rumors in ${nextLoc}`,
    ];
    return {
      ...sim,
      location: nextLoc,
      level: leveled,
      lastDeed: deedPool[Math.floor(random() * deedPool.length)],
    };
  });
}

const CAMPFIRE_VIGNETTES = [
  '{name} sharpens gear beside the embers and shares a quiet rumor about old guild trails around {location}.',
  '{name} brews bitter herbal tea over the fire and checks your pack straps before dawn.',
  'Under a quiet watch, {name} trades stories of past contracts near {location}, leaving the party steadier (+1 Bond).',
  '{name} watches the perimeter until first light, nodding with newfound trust when you wake.',
];

export function pickCampfireVignette(companions = [], state = {}, random = Math.random) {
  if (!Array.isArray(companions) || companions.length === 0) return null;
  const comp = companions[Math.floor(random() * companions.length)];
  const tpl = CAMPFIRE_VIGNETTES[Math.floor(random() * CAMPFIRE_VIGNETTES.length)];
  const loc = state.currentLocation || 'Aurelia Crossing';
  return {
    companionName: comp.name,
    bondDelta: 1,
    text: tpl.replace('{name}', comp.name).replace('{location}', loc),
  };
}
