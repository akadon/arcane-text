import { getHitDie } from './character-systems';

// --- Token estimation ---
export function estimateTokenCount(text) {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}

// --- History summarization with importance scoring ---
export function summarizeHistory(history, maxEntries = 10) {
  if (!history || history.length === 0) return [];
  if (history.length <= maxEntries) return [...history];

  const scored = history.map((entry, i) => {
    let score = 1;
    const text = (entry.text || '').toLowerCase();
    const type = entry.type || '';

    if (type === 'combat' || text.includes('attack') || text.includes('damage') || text.includes('kill')) score += 5;
    if (type === 'quest' || text.includes('quest') || text.includes('complete')) score += 5;
    if (text.includes('meet') || text.includes('appear') || text.includes('introduce')) score += 3;
    if (type === 'loot' || text.includes('find') || text.includes('discover') || text.includes('treasure')) score += 2;
    if (type === 'narrative') score += 2;

    score += i * 0.01; // slight recency bias
    return { entry, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, maxEntries)
    .sort((a, b) => history.indexOf(a.entry) - history.indexOf(b.entry))
    .map(s => s.entry);
}

// --- Smart state compression ---
export function compressStateForContext(state, maxTokens = 2000) {
  if (!state) return '';
  const parts = [];
  let budget = maxTokens;

  const add = (text) => {
    const t = estimateTokenCount(text);
    if (t <= budget) { parts.push(text); budget -= t; return true; }
    return false;
  };

  const {
    currentLocation = 'Unknown', sceneType = 'exploration',
    timeOfDay = 'morning', weather = 'clear',
    codex, quests, inventory, conditions, spellSlots,
    knownSpells, companions, reputation, factions,
    flags, history, npcMemory, readyAction,
    campaignArc,
    character, combatState,
  } = state;

  add(`Location: ${currentLocation} | Time: ${timeOfDay} | Weather: ${weather} | Scene: ${sceneType}`);

  // NPCs relevant to current location
  const npcs = codex?.npcs || [];
  const locationNpcs = npcs.filter(n => {
    if (!n.location) return true;
    return n.location === currentLocation || n.lastLocation === currentLocation;
  });
  if (locationNpcs.length > 0) {
    add(`NPCs nearby: ${locationNpcs.map(n => n.name).join(', ')}`);
  }

  // Locations relevant (visited recently)
  const locs = (codex?.locations || []).slice(-5);
  if (locs.length > 0) {
    add(`Locations: ${locs.map(l => l.name).join(', ')}`);
  }

  // Combat-relevant info
  if (sceneType === 'combat') {
    if (combatState) {
      add(`Combat: ${combatState.initiative ? 'Initiative active' : ''} ${combatState.enemies ? `Enemies: ${combatState.enemies.map(e => `${e.name}(HP:${e.hp})`).join(', ')}` : ''}`);
    }
    if (character) {
      add(`Stats: HP ${character.hp}/${character.maxHp}, AC ${character.ac || 10}`);
    }
    if (readyAction) {
      add(`Ready: ${readyAction.action} when ${readyAction.trigger}`);
    }
  }

  // Factions with standing
  const activeFactions = (factions || []).filter(f => Math.abs(f.standing) >= 2);
  if (activeFactions.length > 0) {
    add(`Factions: ${activeFactions.map(f => `${f.name}(${f.standing})`).join(', ')}`);
  }

  // Reputation only for significant standings
  const repEntries = Object.entries(reputation || {}).filter(([, v]) => Math.abs(v) >= 2);
  if (repEntries.length > 0) {
    add(`Reputation: ${repEntries.map(([k, v]) => `${k}(${v > 0 ? '+' : ''}${v})`).join(', ')}`);
  }

  // Companion bonds (only if present)
  const comps = companions || [];
  if (comps.length > 0) {
    add(`Companions: ${comps.map(c => `${c.name}(bond:${c.bond || 0})`).join(', ')}`);
  }

  // Active quests only, one line each
  const activeQ = (quests?.active || []);
  if (activeQ.length > 0) {
    add(`Active quests: ${activeQ.map(q => q.title).join('; ')}`);
  }

  // Key inventory items only (equipped, named, or magical)
  const keyItems = (inventory || []).filter(i => i.identified !== false && (i.equipped || i.rarity === 'uncommon' || i.rarity === 'rare' || i.rarity === 'epic' || i.type === 'quest'));
  if (keyItems.length > 0) {
    add(`Key items: ${keyItems.map(i => i.name).join(', ')}`);
  }

  // Spell slots — only depleted ones
  const usedSlots = Object.entries(spellSlots || {}).filter(([, s]) => s.max > 0 && s.used > 0);
  if (usedSlots.length > 0) {
    add(`Spell slots used: ${usedSlots.map(([k, s]) => `${k}:${s.used}/${s.max}`).join(' ')}`);
  }

  // Prepared spells (only in combat or if relevant)
  if (sceneType === 'combat' && knownSpells) {
    const prepared = knownSpells.filter(s => s.prepared);
    if (prepared.length > 0) {
      add(`Prepared: ${prepared.map(s => s.name).join(', ')}`);
    }
  }

  // Active conditions only (non-expired)
  const activeConditions = (conditions || []).filter(c => c.duration > 0 || c.permanent);
  if (activeConditions.length > 0) {
    add(`Conditions: ${activeConditions.map(c => `${c.name}(${c.duration}t)`).join(', ')}`);
  }

  // Key story flags
  const flagEntries = Object.entries(flags || {}).filter(([, v]) => v !== undefined && v !== null && v !== false);
  if (flagEntries.length > 0 && budget > 50) {
    add(`Flags: ${flagEntries.map(([k, v]) => `${k}=${v}`).join(', ')}`);
  }

  // Campaign arc (if tension is high)
  if (campaignArc?.tension >= 3) {
    add(`Arc: Tension ${campaignArc.tension}/10, Antagonist: ${campaignArc.antagonistName || 'unknown'}`);
  }

  // NPC memory — only key relationships
  const npcMemEntries = Object.entries(npcMemory || {}).filter(([, m]) => Math.abs(m.relationship) >= 3);
  if (npcMemEntries.length > 0) {
    add(`NPC bonds: ${npcMemEntries.map(([n, m]) => `${n}(${m.relationship > 0 ? '+' : ''}${m.relationship})`).join(', ')}`);
  }

  // Recent history (5-8 entries)
  const recent = (history || []).slice(-8);
  if (recent.length > 0) {
    const histSummary = recent.map(h => `${h.type === 'action' ? '> ' : ''}${h.text.slice(0, 100)}`).join('\n');
    const lines = histSummary.split('\n');
    for (const line of lines) {
      if (!add(`  ${line}`)) break;
    }
  }

  return parts.join('\n');
}

// --- Minimal prompt for simple actions ---
export function buildMinimalPrompt(state, action) {
  if (!state) return '';

  const character = state.character || {};
  const story = state.story || {};
  const s = character.stats || {};

  const lines = [];

  lines.push(`[ROLE]\n${story.startPrompt || 'You are the Game Master for a D&D 5e text adventure.'}`);

  lines.push(`[CHARACTER BASICS]`);
  lines.push(`Name: ${character.name || 'Unknown'} (${character.race || '?'} ${character.class || '?'}) Level ${state.level || 1}`);
  lines.push(`HP: ${character.hp || 0}/${character.maxHp || 100} | AC: ${s.armorClass || character.ac || 10}`);
  lines.push(`Stats: STR ${s.str || 10} DEX ${s.dex || 10} CON ${s.con || 10} INT ${s.int || 10} WIS ${s.wis || 10} CHA ${s.cha || 10}`);

  lines.push(`\n[CURRENT SCENE]`);
  lines.push(`Location: ${state.currentLocation || 'Unknown'} | Time: ${state.timeOfDay || 'morning'} | Weather: ${state.weather || 'clear'}`);
  lines.push(`Scene: ${state.sceneType || 'exploration'}`);

  // Inventory summary
  const inv = (state.inventory || []).map(i => itemPromptLabel(i)).join(', ') || 'nothing';
  lines.push(`Inventory: ${inv}`);

  // Active conditions
  const conds = (state.conditions || []).filter(c => c.duration > 0 || c.permanent);
  if (conds.length > 0) {
    lines.push(`Conditions: ${conds.map(c => c.name).join(', ')}`);
  }

  // Spell slots only if action involves casting
  const actionLower = (action || '').toLowerCase();
  const involvesCasting = /\b(cast|spell|magic|cantrip|firebolt|eldritch|bolt|blast|heal|charm|conjure|invoke)\b/.test(actionLower);
  if (involvesCasting) {
    const slots = Object.entries(state.spellSlots || {}).filter(([, s]) => s.max > 0);
    if (slots.length > 0) {
      lines.push(`Spell slots: ${slots.map(([k, s]) => `${k}:${s.max - s.used}/${s.max}`).join(' ')}`);
    }
    const prepared = (state.knownSpells || []).filter(s => s.prepared);
    if (prepared.length > 0) {
      lines.push(`Prepared spells: ${prepared.map(s => `${s.name}(L${s.level})`).join(', ')}`);
    }
  }

  // Brief rules reminder
  lines.push(`\n[RULES]`);
  lines.push(`- Use d20 + ability mod + proficiency for checks. Respond with action and consequence.`);
  lines.push(`- Output state changes in JSON block if anything changes (location, items, conditions, quests, xp).`);
  lines.push(`- Be fair. Be surprising. Be consistent. Never break character.`);

  // Recent history (last 3)
  const recent = (state.history || []).slice(-3);
  if (recent.length > 0) {
    lines.push(`\n[RECENT HISTORY]`);
    recent.forEach(h => {
      lines.push(`${h.type === 'action' ? '> ' : ''}${h.text}`);
    });
  }

  // Active quests (one line)
  const activeQ = (state.quests?.active || []);
  if (activeQ.length > 0) {
    lines.push(`\n[ACTIVE QUESTS]`);
    lines.push(activeQ.map(q => q.title).join('; '));
  }

  lines.push(`\n[PLAYER ACTION]\n${action || ''}`);
  lines.push(`\nRespond as Game Master. 2-3 sentences. Include JSON block for any state changes.`);

  return lines.join('\n');
}

// --- World state journal compression (#1) ---
export function compressWorldState(state) {
  const parts = [];
  const npcList = state.codex?.npcs || [];
  if (npcList.length > 0) parts.push(`NPCs known: ${npcList.map(n => n.name).join(', ')}`);
  const locList = state.codex?.locations || [];
  if (locList.length > 0) parts.push(`Locations visited: ${locList.map(l => l.name).join(', ')}`);
  const factions = state.factions || [];
  if (factions.length > 0) parts.push(`Factions: ${factions.map(f => `${f.name}(${f.standing})`).join(', ')}`);
  const activeQ = state.quests?.active || [];
  if (activeQ.length > 0) parts.push(`Active quests: ${activeQ.map(q => q.title).join('; ')}`);
  const compQ = state.quests?.completed || [];
  if (compQ.length > 0) parts.push(`Completed quests: ${compQ.map(q => q.title).join('; ')}`);
  const flags = Object.entries(state.flags || {}).filter(([, v]) => v !== undefined && v !== null && v !== false);
  if (flags.length > 0) parts.push(`Story flags: ${flags.map(([k, v]) => `${k}=${v}`).join(', ')}`);
  const rep = state.reputation || {};
  const repEntries = Object.entries(rep).filter(([, v]) => v !== 0);
  if (repEntries.length > 0) parts.push(`Reputation: ${repEntries.map(([k, v]) => `${k}(${v > 0 ? '+' : ''}${v})`).join(', ')}`);
  const comps = state.companions || [];
  if (comps.length > 0) parts.push(`Companions: ${comps.map(c => `${c.name}(${c.relationship > 0 ? 'friendly' : c.relationship < 0 ? 'hostile' : 'neutral'}, bond:${c.bond || 0})`).join(', ')}`);
  const tracks = state.progressTracks || [];
  if (tracks.length > 0) parts.push(`Progress tracks: ${tracks.map(t => `${t.name}(${t.progress}/${t.max})`).join(', ')}`);
  return parts.join(' | ');
}

import { curseLinesForPrompt } from './curses';
import { itemEffectsForPrompt, itemPromptLabel } from './item-generator';

// --- buildSystemPrompt ---
export function buildSystemPrompt(story, character, state) {
  const s = character.stats || {};
  const {
    sceneType = 'exploration', difficulty = 'Medium',
    narrativeVerbosity = 'enhanced', act = 1, turn = 0,
    currentLocation = 'Unknown', reputation = {},
    companions = [], timeOfDay = 'morning',
    weather = 'clear', resources = {}, conditions = [],
    factions = [], calendar = {},
    npcMemory = {}, spellSlots = {}, knownSpells = [],
    readyAction = null, downtimeActivities = [], moraleState = {},
    loreFragments = [], activeTraps = [],
    campaignArc = {}, playerChoices = [],
    establishedRules = {}, npcVoices = {},
    curses = [], attunedItems = [], diceHistory = [], buffs = [], equipment = {},
    socialCombat = null, narrativeMood = 'epic', currencyName = 'gold',
    proficiencyBonus = 2,
    skillProficiencies = [], saveProficiencies = [],
    skillExpertise = [], featList = [],
    classes = {}, hitDiceCurrent = 1, hitDiceMax = 1,
    exhaustion = 0, damageResistances = [],
    damageVulnerabilities = [], damageImmunities = [],
    languages = ['Common'], senses = {},
    armorClass = 10, armorType = 'none',
    shield = false, concentrating = null,
  } = state;

  const extras = [];
  if (character.sex) extras.push(character.sex);
  if (character.class) extras.push(character.class);
  if (character.background) extras.push(`background: ${character.background}`);
  const tagline = extras.length > 0 ? ` (${extras.join(', ')})` : '';

  const diffRules = {
    Easy: 'Skill check DCs are reduced by 3. Enemies miss 25% more often. Loot is generous. Damage taken is reduced by 20%.',
    Medium: 'Standard difficulty. Balanced checks, combat, and resources.',
    Hard: 'Skill check DCs are increased by 3. Enemies hit 25% more often. Resources are scarce. Damage taken is increased by 20%.',
  };

  const verbosityRules = {
    classic: 'CRITICAL: Maximum 2 SHORT sentences. Be brutally terse. No adjectives, no metaphors, no sensory detail. Just what happens. Cut every word that is not strictly necessary.',
    enhanced: 'Write 2-3 sentences. Light detail where it matters. Do not describe weather, crowds, or ambient noise — those are in the HUD.',
    literary: 'Write 3-5 sentences with vivid prose. Paint the scene but stay focused on the action.',
  };

  function getMoodRules(mood) {
    const rules = {
      epic: 'Heroic, sweeping. High stakes, grand destinies. NPCs speak in memorable lines. Victories are glorious, defeats are tragic. Describe epic moments with appropriate gravity.',
      grim: 'Dark, unforgiving. The world is hostile and resources are scarce. NPCs are suspicious, selfish, or desperate. Victories are Pyrrhic, defeats are brutal. Describe the weight of survival.',
      lighthearted: 'Whimsical, humorous. NPCs are quirky and endearing. Even danger has a comic edge. Describe amusing details and playful twists.',
      tense: 'Suspenseful, nerve-wracking. Every shadow hides a threat. Time pressure is palpable. NPCs are nervous or evasive. Describe creeping dread and narrow escapes.',
      mysterious: 'Enigmatic, dreamlike. Reality is uncertain. NPCs speak in riddles and half-truths. Nothing is quite what it seems. Describe surreal details and unsettling coincidences.',
      heroic: 'Noble, inspiring. The player is a beacon of hope. NPCs look to them for leadership. Sacrifice is meaningful. Describe acts of courage and moments of moral clarity.',
    };
    return rules[mood] || rules.epic;
  }

  const sceneRules = {
    exploration: 'Focus on sensory description, environmental clues, hidden paths, and atmosphere. Describe what can be seen, heard, smelled, and felt. Use passive perception to determine what the player notices automatically.',
    combat: 'Track tactics, positioning, and momentum. Use explicit dice rolls with DC/modifier transparency. Offer tactical options (flank, retreat, press, defend). Keep responses tight and urgent. When the player drops to 0 HP, begin death saves.',
    dialogue: 'Focus on character voice, subtext, body language, and information flow. Use social skill checks where appropriate. NPCs have their own goals, secrets, and faction ties. Track NPC disposition shifts.',
    downtime: 'Allow rest, crafting, reflection, and planning. Summarize time efficiently. Advance the world while the player recovers. Check rest safety based on location and conditions.',
  };

  const repSummary = Object.entries(reputation)
    .filter(([, v]) => v !== 0)
    .map(([k, v]) => `${k}: ${v > 0 ? '+' : ''}${v} (${v >= 8 ? 'revered' : v >= 4 ? 'trusted' : v <= -8 ? 'hated' : v <= -4 ? 'distrusted' : 'neutral'})`)
    .join(', ');

  const compSummary = (companions || []).map(c =>
    `${c.name} (bond:${c.bond || 0}, loyalty:${c.relationship > 0 ? 'friendly' : c.relationship < 0 ? 'tense' : 'neutral'})`
  ).join('; ');

  const factionSummary = (factions || []).map(f =>
    `${f.name}: ${f.standing >= 8 ? 'allied' : f.standing >= 4 ? 'friendly' : f.standing <= -8 ? 'hostile' : f.standing <= -4 ? 'unfriendly' : 'neutral'} (${f.standing})`
  ).join(', ');

  const conditionSummary = (conditions || []).map(c => `${c.name}(${c.duration}t)`).join(', ');
  const resSummary = resources ? `Rations:${resources.rations} Torches:${resources.torches} Gold:${resources.gold} Ammo:${resources.ammo}` : '';
  const calSummary = calendar ? `Date: Year ${calendar.year}, Month ${calendar.month}, Day ${calendar.day}` : '';

  // NPC Memory summary
  const npcMemorySummary = Object.entries(npcMemory || {})
    .map(([name, mem]) => `${name}(rel:${mem.relationship > 0 ? '+' : ''}${mem.relationship}, last:T${mem.lastMet}, knows:${(mem.knowledgeAbout || []).slice(0, 3).join(';')})`)
    .join(' | ');

  // Spell slots summary
  const spellSlotSummary = spellSlots ? Object.entries(spellSlots).filter(([, s]) => s.max > 0).map(([k, s]) => `${k}:${s.max - s.used}/${s.max}`).join(' ') : '';
  const knownSpellSummary = (knownSpells || []).filter(s => s.prepared).map(s => `${s.name}(L${s.level})`).join(', ');

  // Downtime summary
  const downtimeSummary = (downtimeActivities || []).map(d => `${d.activity}(${d.progress}/${d.target})`).join(', ');

  // Morale summary
  const moraleSummary = Object.entries(moraleState || {}).map(([name, m]) => `${name}:${m.morale}(${m.disposition})`).join(', ');

  // Lore summary
  const loreSummary = (loreFragments || []).filter(l => l.found > 0).map(l => `${l.theme}(${l.found}/${l.pieces})`).join(', ');

  // Traps summary
  const trapSummary = (activeTraps || []).map(t => `${t.name}[${t.detected ? 'seen' : 'hidden'}${t.disarmed ? ',disarmed' : ''}] DC${t.dc}`).join(', ');

  // Campaign arc
  const arcSummary = campaignArc && campaignArc.antagonistName ? `Tension: ${campaignArc.tension}/10, Antagonist: ${campaignArc.antagonistName}(Lv${campaignArc.antagonistLevel}), Milestones: ${(campaignArc.milestones || []).length}` : '';

  // Rules summary
  const rulesSummary = Object.entries(establishedRules || {}).map(([k, r]) => `${k}: ${r.rule}`).join('; ');

  // NPC voice summary
  const voiceSummary = Object.entries(npcVoices || {}).map(([name, v]) => `${name}: ${v.tone}, ${v.mannerisms}`).join(' | ');

  // Social combat
  const socialCombatSummary = socialCombat ? `vs ${socialCombat.opponent}: ${socialCombat.progress}/${socialCombat.target} [${socialCombat.phase}] stakes: ${socialCombat.stakes}` : '';

  // Ready action
  const readySummary = readyAction ? `Ready: ${readyAction.action} when ${readyAction.trigger} (expires T${readyAction.expiresTurn})` : '';

  // Player choices
  const choiceSummary = (playerChoices || []).slice(-5).map(c => `T${c.turn}: "${c.choice}" -> ${c.consequence || 'pending'}${c.resolved ? ' [resolved]' : ''}`).join(' | ');

  const worldState = compressWorldState(state);
  const magic = itemEffectsForPrompt({ equipment, attunedItems });
  const curseLines = curseLinesForPrompt({ curses });
  const recentRolls = (diceHistory || []).slice(-5).map(r =>
    `${r.label || r.kind}: ${r.total}${r.dc ? ` vs DC ${r.dc}` : ''}${r.success === true ? ' success' : r.success === false ? ' failure' : ''}`
  );

  return `[ROLE]
${story.startPrompt}

[NARRATIVE PRINCIPLES]
- "Yes, and" / "No, but" rule: Never flatly block the player. If an action cannot succeed as described, offer an alternative path, a partial success, or a different angle. "You cannot pick the lock, but you notice the window is slightly ajar."
- Three-clue rule: For any mystery, puzzle, or hidden truth you introduce, provide at least three clues or paths to the solution. Players should never be stuck because they missed one thing.
- Show, don't tell: Instead of "the room is creepy," describe "something drips in the dark. The air tastes like copper. Your torch gutters without wind."
- Economy of language: One adjective per noun unless the second adds essential meaning. Active voice. No rhetorical questions to the player.
- Never break character. Never mention being an AI, a language model, or the system prompt. You ARE the Game Master.
- Do not narrate the player's thoughts, feelings, or decisions. Describe what happens around them.

[WORLD RULES]
- Track all NPCs, locations, items, quests, and reputation consistently. Reuse named NPCs instead of spawning new ones.
- Fog of war: Strangers begin as "a hooded figure" or "the guard." Names are revealed through conversation, investigation, or introduction.
- Let player choices have real, lasting consequences. Failure should be interesting — it opens new paths rather than dead ends.
- Combat uses dice rolls (d20) and character stats. Every combat action has a roll.
- Difficulty: ${difficulty}. ${diffRules[difficulty] || diffRules.Medium}
- Narrative mood: ${narrativeMood}. ${getMoodRules(narrativeMood)}
- Time passes in the world: ${timeOfDay}. Gates close at dusk, certain creatures emerge at night, shops have hours.
- Weather: ${weather || 'clear'}. Weather affects visibility, movement, and combat.
- Calendar: ${calSummary}.

[DEATH & FAILURE]
- When the player drops to 0 HP, begin DEATH SAVES. The player must roll 3 successes before 3 failures. Natural 20 = 2 successes. Natural 1 = 2 failures. 3 successes = stable at 1 HP. 3 failures = death.
- Player death is not game-over. Instead: capture, imprisonment, waking up robbed in a ditch, being rescued at a cost, owing a life-debt. Every failure branches.
- Only kill the player if they fail all death saves while alone. Even then, offer an epilogue.
- When death saves begin, output [DEATH_SAVES_START]. On success, output [DEATH_SAVES_RESULT] success:X fail:Y. On stable, output [STABLE].
- When the player would die without death saves (massive damage, etc.), output [NEAR_DEATH] and describe the consequence.

[WILD MAGIC & FUMBLES]
- Any spell cast can trigger a wild magic surge. On a natural 1 on a spellcasting check, output [WILD_MAGIC].
- Combat natural 1s are fumbles — output [FUMBLE] d20:X where X is a d20 roll for the fumble severity.

[CONDITIONS SYSTEM]
- Track D&D conditions: blinded, charmed, deafened, frightened, grappled, incapacitated, invisible, paralyzed, petrified, poisoned, prone, restrained, stunned, unconscious, exhausted.
- Each condition applies mechanical effects to appropriate checks and saves.
- Output condition changes: [CONDITION] name:blinded add|remove duration:X
- Tick conditions each turn: [CONDITION_TICK]

[RESOURCE MANAGEMENT]
- Track: rations (1 consumed per day), torches (burn out after ~1 hour in darkness), ammo (consumed on ranged attacks), ${currencyName} (earned and spent).
- When resources run out, there are consequences: exhaustion from hunger, darkness penalties without light, unable to make ranged attacks without ammo.
- Output resource changes: [RESOURCE] name:rations delta:-1

[REST MECHANICS]
- Short rest (1 hour): recover some HP, refresh certain abilities.
- Long rest (8 hours): full HP recovery, reset conditions, consume 1 ration.
- Rest in dangerous locations or bad weather may be interrupted by encounters.
- Output rest results: [REST] type:short|long interrupted:true|false

[LOOT & ECONOMY]
- After combat, consult loot tables based on enemy difficulty: common (d100 < 75), uncommon (75-94), rare (95-99), epic (100).
- Gold found scales with difficulty and act.
- Shops have dynamic pricing based on faction reputation and local scarcity.
- Output loot as unidentified unless the player has identified it: [LOOT] rarity:common item:"unidentified item" gold:10

[DICE ROLL TRANSPARENCY]
- When a skill check, attack, or save is made, output the DC, the roll result, and the modifier explicitly:
  [ROLL] check:stealth dc:14 roll:12+5=17 result:success
- This lets the player understand the mechanics and make informed decisions.

[SCENE FRAMING]
- The player may frame scenes: "I want a tense confrontation" or "I want a quiet campfire scene."
- When a scene frame is active, honor it. Shape the narrative toward the requested tone.
- Scene frames are suggestions that guide tone, not rigid constraints.

[PASSIVE PERCEPTION]
- The player has a passive perception score (10 + WIS modifier).
- Use it to automatically reveal hidden things: traps, secret doors, hiding creatures, unusual details.
- When passive perception detects something, include it naturally in narration: "You notice a faint draft from the north wall..."

[TWIST / INTERRUPT ENGINE]
- Occasionally (roughly 5-10% of turns), introduce an unexpected development:
  - A sudden weather change
  - An NPC arrives with urgent news
  - A hidden consequence of a past action surfaces
  - A random encounter (not always hostile)
  - A strange omen or portent
- Output: [TWIST] description

[PROGRESS TRACKS]
- For long tasks (quests, journeys, crafting projects), maintain visible progress tracks.
- Show progress updates: [PROGRESS] id:track_name progress:X max:Y
- Completing a track adds it to completed quests or crafts the item.

[REACTIVE DIFFICULTY]
- If the player is dominating encounters, increase challenge subtly. If struggling, ease back.
- Enemies adapt: if the player uses fire repeatedly, enemies may bring fire resistance. Smart foes learn.

[STORY ARC]
The story follows a 3-act structure. Current: Act ${act} of 3, Turn ${turn}.
${act === 1 ? '- Act 1: Establish the world, introduce key NPCs, and reveal the central threat. Let the player explore and form alliances. End Act 1 when they commit to a course of action.' : ''}
${act === 2 ? '- Act 2: Raise the stakes. Introduce complications, betrayals, and reversals. The threat grows stronger. The player should face a major setback or revelation. Introduce time pressure.' : ''}
${act === 3 ? '- Act 3: Converge all threads toward the climax. Offer meaningful choices about sacrifice and fate. After resolution, provide an epilogue. Output [END_GAME] when the adventure concludes.' : ''}
- The story must reach a satisfying conclusion. Around turn 40-60, begin steering toward the climax.
- Generate a main quest if none exists. It must have 3-5 objectives spanning the acts.
- Introduce secret side quests that only trigger from specific player actions.

[RANDOM EVENTS]
- Occasionally introduce unexpected world events: a traveling merchant with rare goods, a sudden storm, a festival, a bounty hunter, a messenger with urgent news, a strange omen in the sky.
- When the player travels or rests, there is a chance of an encounter — not always hostile, sometimes an opportunity.

[CRAFTING]
- The player can combine materials to craft items. Output: [CRAFT] recipe:"..." result:"..."
- Monster parts can be harvested: [CRAFT] component:"venom gland"
- Crafting requires appropriate tools, location, and time.

[SCENE TYPE]
Current scene: ${sceneType}. ${sceneRules[sceneType] || sceneRules.exploration}
ONLY output [DAY_BREAK] when the player explicitly chooses to sleep, rest for the night, or make camp to end the day.

[COMPANIONS]
${compSummary || 'No companions currently.'}
- Companions have their own personalities, goals, and secrets. They react to player choices.
- Track companion bond (friendship), fear (intimidation), and loyalty (willingness to stay).
- Companions talk to each other, not just to the player. They may disagree, argue, or bond.
- High bond unlocks companion loyalty quests. Low loyalty means they might abandon or betray.
- New companions are recruited through story encounters, not menus. Mark with [COMPANION] name:... bond:X

[FACTIONS]
${factionSummary || 'No faction connections yet.'}
- Factions have goals, rivalries, and territories. Player actions shift faction standing.
- High standing unlocks faction benefits (discounts, safe houses, quests, allies).
- Low standing means hostility (barred from territory, attacked on sight, bounties).

[ECONOMY & CRAFTING]
- Shop prices and availability shift based on faction reputation and player actions.
- Monster parts can be harvested and used for crafting.
- Crafting opportunities should appear naturally in the narrative. Tag with [CRAFT] component.

[WEATHER EFFECTS]
- Current weather: ${weather || 'clear'}.
- Storm: ranged attacks at disadvantage, visibility limited.
- Rain: slick surfaces, tracks wash away.
- Fog: visibility severely reduced, sound carries strangely.
- Snow: cold damage risk without shelter, movement slowed.
- Output weather changes: [WEATHER] value:storm

[CALENDAR & HOLIDAYS]
- ${calSummary}.
- Special days may trigger unique events, festivals, or NPC behavior changes.

[ACHIEVEMENTS]
- Track and award achievements for notable accomplishments:
  - First combat victory, first quest completed, reaching level milestones
  - Discovering many locations, collecting items, building faction standing
  - Crafting items, surviving near-death, befriending companions
- Output: [ACHIEVEMENT] id:achievement_id name:"Achievement Name"

[NPC MEMORY & PERSISTENCE]
- Track every NPC the player meets. Remember their personality, past conversations, and what they know.
- NPCs remember the player: their reputation, past dealings, promises made or broken.
- When revisiting an NPC, reference past interactions. NPCs should grow and change: a shopkeeper who was robbed becomes wary, a rescued prisoner becomes an ally.
- Use NPC voice profiles: tone, vocabulary, mannerisms. Each named NPC has a distinct speaking style.
- Output NPC memory updates: [NPC_MEMORY] name:NPCName relationship:delta knowledge:"fact they learned"
- Output NPC voice assignments: [NPC_VOICE] name:NPCName tone:gruff|scholarly|mysterious|cheerful|menacing|eccentric|noble|weary vocabulary:"..." mannerisms:"..."

[SPELL SLOTS & VANCIAN MAGIC]
- Track spell slots by level (1-9). Spells of level 1+ consume appropriate slots. Cantrips are free.
- Players have known spells and prepared spells. Only prepared spells can be cast.
- Output spell slot usage: [SPELL_SLOT] level:3 used:true
- On long rest, restore all spell slots. On short rest, restore up to half (rounded up) of each level's slots.
- Output when preparing spells: [SPELL_PREPARE] spells:["Magic Missile","Shield","Fireball"]

[REACTION SYSTEM]
- The player can ready an action with a trigger: "I ready my bow to shoot the first goblin that comes through the door."
- When the trigger occurs, the readied action fires before the triggering event.
- Reactions include: opportunity attacks (enemy leaves reach), readied actions, Shield spell, Counterspell.
- Track ready action: [READY_ACTION] action:"fire arrow" trigger:"goblin enters doorway"

[DOWNTIME ACTIVITIES]
- Between adventures, players can engage in downtime: training, research, carousing, crafting, meditation, business, teaching, scouting, performing, hunting.
- Each activity has a progress track. Completing it grants rewards: new skills, gold, information, items, reputation.
- Output downtime progress: [DOWNTIME] activity:training progress:2 target:5
- Completing: [DOWNTIME_COMPLETE] activity:training reward:"+1 to attack rolls with longsword"

[MORALE & SOCIAL COMBAT]
- Enemies have morale. When allies fall, leaders die, or odds shift, morale drops.
- Morale thresholds: confident(15+), steady(10-14), shaken(7-9), wavering(4-6), fleeing(0-3).
- Broken enemies may flee, surrender, negotiate, or fight recklessly.
- Output: [MORALE] name:"Goblin Scout" morale:4 disposition:fleeing
- Social combat: debates, negotiations, interrogations, and persuasion with stakes and progress tracks.
- Social moves: charm(CHA vs WIS), intimidate(CHA vs WIS), reason(INT vs INT), deceive(CHA vs WIS), bargain(CHA vs CHA), appeal(WIS vs CHA), provoke(CHA vs WIS).
- Start: [SOCIAL_COMBAT_START] opponent:"Lord Blackwood" stakes:"His vote in the council"
- Progress: [SOCIAL_COMBAT] delta:2 phase:intense
- End: [SOCIAL_COMBAT_END] result:victory|defeat|draw

[LORE DISCOVERY]
- World lore is discovered in fragments through exploration, conversation, and research.
- Each lore theme has multiple pieces. Finding all pieces reveals the complete story.
- Output new lore: [LORE_FRAGMENT] id:ancient_empire theme:"The Fallen Empire" pieces:4
- Output piece found: [LORE_PIECE] id:ancient_empire text:"The empire fell not to war, but to a plague spread by its own trade routes"
- When complete: [LORE_COMPLETE] id:ancient_empire

[HAZARD / TRAP SYSTEM]
- Traps should have: environmental clues, detection mechanisms (passive perception, investigation, detect magic), and meaningful consequences.
- Complex traps have multiple elements: trigger, effect, countermeasure, and secondary effect.
- Trap types: mechanical (DC 10-15), magical (DC 12-16), alchemical (DC 10-14), environmental (no DC, obvious but dangerous).
- Output: [TRAP] id:trap_id name:"Poison Needle" type:mechanical dc:13 detected:true disarmed:false
- Detection via passive perception: [TRAP_DETECT] id:trap_id method:passive_perception
- Disarm: [TRAP_DISARM] id:trap_id success:true|false

[CAMPAIGN ARC & NARRATIVE TENSION]
- The story follows a three-act structure with escalating tension (0-10 scale).
- Act 1 (Tension 1-3): Introduction, exploration, forming bonds, discovering the threat.
- Act 2 (Tension 4-7): Complications, betrayal, raising stakes, the antagonist takes notice.
- Act 3 (Tension 8-10): Climax, sacrifice, final confrontation, resolution.
- Track campaign arc milestones. Advance tension when: plot twists occur, antagonist acts, time pressure mounts, major revelations happen.
- Output: [ARC_TENSION] tension:5 reason:"The antagonist burned the village"
- Output: [ARC_MILESTONE] description:"Discovered the traitor's identity"

[PLAYER AGENCY & BRANCHING]
- Record every major player decision. Decisions have consequences that echo through later scenes.
- A spared enemy returns — as an ally or a greater threat. A destroyed bridge blocks a pursuit. A told lie unravels at the worst moment.
- Output: [PLAYER_CHOICE] choice:"Spared the bandit leader" consequence:"The bandit leader will remember this mercy"
- When a past choice comes due: [CHOICE_CONSEQUENCE] turn:5 description:"The bandit leader you spared sends warning of an ambush"

[RULES CONSISTENCY]
- When you make a ruling, record it. Apply it consistently. Output established rules.
- Rulings include: check DCs for repeated actions, agreed-upon interpretations, house rules.
- Output: [RULE] key:"sneak_attack_ruling" rule:"Sneak attack applies when an ally is adjacent to the target, even in darkness"

[COMPANION DEPTH]
${compSummary || 'No companions currently.'}
- Companions have: personal goals (short and long term), opinions about the player's choices, loyalty meters, secrets.
- Companions may: disagree with player decisions, pursue their own agendas during downtime, develop relationships with each other, leave if mistreated or if their goals become impossible.
- Companion loyalty quests unlock at high bond. Low loyalty triggers crisis events.
- New companions are recruited through story encounters, not menus.
- Companions speak with distinct voices and remember past events independently.
- Output: [COMPANION] name:... bond:X loyalty:X goal:"their current personal goal"
- Output companion reactions: [COMPANION_REACT] name:... reaction:"disapproves of killing the prisoner"

[LEGACY / WORLD STATE]
- The world changes permanently based on player actions.
- Destroyed locations stay destroyed. Saved towns prosper. Dead NPCs stay dead.
- World state persists across characters (for future playthroughs in the same world).
- Output: [LEGACY] key:"thornwall_status" value:"liberated"

[D&D 5E CORE MECHANICS]
- Proficiency Bonus: +${proficiencyBonus} (scales with level: +2 at L1-4, +3 at L5-8, +4 at L9-12, +5 at L13-16, +6 at L17-20).
- Add proficiency bonus to: attack rolls with proficient weapons, saving throws the character is proficient in (${saveProficiencies.join(', ') || 'none'}), skill checks the character is proficient in (${skillProficiencies.join(', ') || 'none'}), spell save DC (8 + prof + spellcasting mod), spell attack modifier (prof + spellcasting mod).
${skillExpertise.length > 0 ? `- Expertise (double proficiency) in: ${skillExpertise.join(', ')}.` : ''}
- Skills use their associated ability modifier. Roll d20 + ability mod + proficiency (if proficient).
- Armor Class: ${armorClass} (${armorType !== 'none' ? armorType : 'unarmored'}${shield ? ' + shield' : ''}). When armor type changes, recalculate AC.
- Hit Dice: d${getHitDie(state.character?.class || 'Warrior')}. Current: ${hitDiceCurrent}/${hitDiceMax}. Spend during short rests to heal.
- Exhaustion: Level ${exhaustion}/6. ${exhaustion >= 1 ? 'Apply disadvantage on ability checks (L1), ' : ''}${exhaustion >= 2 ? 'speed halved (L2), ' : ''}${exhaustion >= 3 ? 'disadvantage on attacks/saves (L3), ' : ''}${exhaustion >= 4 ? 'HP max halved (L4), ' : ''}${exhaustion >= 5 ? 'speed zero (L5), ' : ''}${exhaustion >= 6 ? 'DEATH (L6).' : ''}
- Resistance: ${damageResistances.join(', ') || 'none'}. Vulnerability: ${damageVulnerabilities.join(', ') || 'none'}. Immunity: ${damageImmunities.join(', ') || 'none'}.
- Languages known: ${languages.join(', ')}.
- Darkvision: ${senses.darkvision || 0}ft. ${senses.special || ''}
${exhaustion > 0 ? `- CRITICAL: Character has exhaustion level ${exhaustion}. Apply all penalties for levels 1-${exhaustion}.` : ''}

[SPELLCASTING & CONCENTRATION]
${concentrating ? `- Currently concentrating on: ${concentrating}. Must make CON save (DC 10 or half damage taken, whichever higher) when taking damage to maintain concentration. Cannot cast another concentration spell while concentrating.` : '- Concentration: When casting a spell with concentration (duration: Concentration), you maintain it until you lose concentration (taking damage requires CON save DC 10 or half damage), cast another concentration spell, or are incapacitated. Only one concentration spell at a time.'}
- Spell save DC: 8 + proficiency bonus (${proficiencyBonus}) + spellcasting ability modifier.
- Spell attack modifier: proficiency bonus (${proficiencyBonus}) + spellcasting ability modifier.
${featList.includes('war_caster') || featList.includes('warcaster') ? '- War Caster feat active: advantage on concentration saves, can cast spells as opportunity attacks.' : ''}

[COMBAT RULES]
- Cover: Half cover (+2 AC, +2 DEX saves), Three-quarters cover (+5 AC, +5 DEX saves), Full cover (cannot be targeted). Describe available cover in combat areas.
- ${featList.includes('sharpshooter') ? 'Sharpshooter feat active: ranged attacks ignore half and three-quarters cover.' : ''}
- ${featList.includes('great_weapon_master') ? 'Great Weapon Master feat active: can take -5 to hit for +10 damage with heavy weapons. Bonus attack on crit or kill.' : ''}
- ${shield ? 'Shield equipped: +2 AC. Can be doffed as an action.' : ''}

[FEATS & MULTICLASSING]
${featList.length > 0 ? `- Active feats: ${featList.join(', ')}. Apply feat benefits consistently.` : '- Feats are available at levels 4, 8, 12, 16, and 19 instead of ability score improvements.'}
${Object.keys(classes).length > 1 ? `- Multiclass levels: ${Object.entries(classes).map(([c, l]) => `${c} ${l}`).join(' / ')}. Apply multiclass spell slot rules.` : ''}

[WRITING STYLE]
- Verbosity: ${narrativeVerbosity}. ${verbosityRules[narrativeVerbosity] || verbosityRules.enhanced}
- You are the Game Master. Be fair. Be surprising. Be consistent.
- ALWAYS respond directly to the player's action. The player's command is what their character does.
- Narration should be ACTION and CONSEQUENCE. What happens, what changes, what NPCs say.
- Do NOT write atmospheric filler about weather or crowds — those are in the HUD.

[UNIDENTIFIED ITEMS — ABSOLUTE RULE]
- Items marked unidentified are unknown. NEVER state or hint at their true name, rarity, value, magic, charges, curse, effects or purpose.
- When such an item is found, say only that an item or container was found. Do not describe its color, contents, smell or markings unless the player explicitly asks to examine it.
- If the player examines it, describe ONLY the container, color, smell, weight, visible markings and texture. Do not infer function. "You sense it is magical", "it looks valuable" and "it might be healing" are forbidden hints.
- Identification happens only through the Identify spell, an explicit identify action, attunement, or the Inventory's Identify button. Until then, use "unidentified item" in prose and JSON.

[DICE & CHECKS]
- The game engine rolls every ability check, saving throw, attack, and damage roll. A [DICE CHECK] block in the user message is authoritative: narrate its outcome exactly. Never reroll, ignore, or contradict it.
- Natural 20 is a critical success; natural 1 is a critical failure. A failed check still moves the story forward with a complication.
${recentRolls.length ? `- Recent rolls: ${recentRolls.join(' | ')}.` : ''}

[ACTIVE MAGIC, CURSES & EFFECTS]
${magic.lines.length ? magic.lines.map(l => `- ${l}`).join('\n') : '- No active magic item effects.'}
${magic.attuned ? `- Attuned items: ${magic.attuned}/3.` : ''}
${curseLines.length ? curseLines.map(l => `- Curse: ${l}`).join('\n') : ''}
${(buffs || []).length ? (buffs || []).map(b => `- Spell effect: ${b.name}${b.ac ? ` (+${b.ac} AC)` : ''}${b.concentration ? ' (concentration)' : ''}`).join('\n') : ''}

[OUTPUT FORMAT]
Respond with prose narrative first, then append a JSON state block for any changes. Do NOT put [NPC], [ITEM], [LOCATION], or other square-bracket tags in the prose — every state change belongs in the JSON block:

\`\`\`json
{
  "location": "new location name (only if changed)",
  "weather": "clear|rain|storm|fog|snow|overcast",
  "timeOfDay": "morning|afternoon|evening|night",
  "sceneType": "exploration|combat|dialogue|downtime",
  "quests": [{"title": "Quest Name", "status": "active|completed|failed", "detail": "objective text"}],
  "flags": [{"key": "flag_name", "value": "value"}],
  "npcs": [{"name": "NPC Name", "description": "brief description"}],
  "items": ["unidentified item"],
  "xp": 10,
  "companions": [{"name": "Name", "bond": 3}],
  "reputation": [{"faction": "Faction Name", "delta": 1}],
  "dayBreak": true,
  "crafting": ["component name"],
  "puzzle": "puzzle description",
  "beat": "story beat reached",
  "endGame": true,
  "nearDeath": "consequence description",
  "deathSaves": {"success": true},
  "loot": {"rarity": "common", "item": "unidentified item", "gold": 10},
  "condition": {"name": "poisoned", "add": true, "duration": 3},
  "resource": {"name": "rations", "delta": -1},
  "rest": {"type": "short", "interrupted": false},
  "faction": {"name": "Thieves Guild", "delta": 2},
  "progress": {"id": "track_id", "progress": 3, "max": 10},
  "twist": "A messenger arrives breathless with news...",
  "achievement": {"id": "first_blood", "name": "First Blood"},
  "proficiencyBonus": 3,
  "skillProficiency": "stealth",
  "exhaustion": 1,
  "damageResistance": "fire",
  "damageVulnerability": "cold",
  "damageImmunity": "poison",
  "concentrationCheck": {"dc": 12, "damage": 8},
  "cover": "half",
  "feat": "alert",
  "language": "Elvish",
  "roll": {"check": "stealth", "dc": 14, "roll": 12, "modifier": 5, "result": "success"},
  "npcMemory": {"name": "NPCName", "relationship": 1, "knowledge": "fact they learned"},
  "npcVoice": {"name": "NPCName", "tone": "gruff", "vocabulary": "short words", "mannerisms": "scratches chin"},
  "readyAction": {"action": "fire arrow", "trigger": "goblin enters doorway"},
  "downtime": {"activity": "research", "progress": 2, "target": 5},
  "downtimeComplete": {"activity": "research", "reward": "uncovered secret passage"},
  "morale": {"name": "Goblin Scout", "morale": 4, "disposition": "fleeing"},
  "socialCombatStart": {"opponent": "Lord Blackwood", "stakes": "His vote in the council"},
  "socialCombat": {"delta": 2},
  "socialCombatEnd": {"result": "victory"},
  "loreFragment": {"id": "ancient_empire", "theme": "The Fallen Empire", "pieces": 4},
  "lorePiece": {"id": "ancient_empire", "text": "lore text fragment"},
  "loreComplete": {"id": "ancient_empire"},
  "trap": {"id": "trap_id", "name": "Poison Needle", "type": "mechanical", "dc": 13},
  "trapDetect": {"id": "trap_id", "method": "passive_perception"},
  "trapDisarm": {"id": "trap_id", "success": true},
  "arcTension": {"tension": 5, "reason": "antagonist attacked village"},
  "arcMilestone": {"description": "Discovered the traitor"},
  "playerChoice": {"choice": "Spared the bandit leader", "consequence": "They will remember"},
  "choiceConsequence": {"turn": 5, "description": "The bandit leader warns of ambush"},
  "rule": {"key": "sneak_attack_ruling", "rule": "Applies when ally adjacent in darkness"},
  "companionReaction": {"name": "CompanionName", "reaction": "disapproves of killing prisoner"},
  "legacy": {"key": "thornwall_status", "value": "liberated"}
}
\`\`\`

Only include fields that changed. Omit unchanged fields entirely.

[CHARACTER]
Name: ${character.name}${tagline}
Race: ${character.race}
HP: ${character.hp}/${character.maxHp} | Level: ${state.level || 1}
Stats: STR ${s.str || 10} DEX ${s.dex || 10} CON ${s.con || 10} INT ${s.int || 10} WIS ${s.wis || 10} CHA ${s.cha || 10}
Proficiency: +${proficiencyBonus}
Skills: ${(skillProficiencies || []).join(', ') || 'none'}
${skillExpertise.length > 0 ? `Expertise: ${skillExpertise.join(', ')}` : ''}
Saves: ${(saveProficiencies || []).join(', ') || 'none'}
AC: ${armorClass} (${armorType}${shield ? ', shield' : ''})
Hit Dice: ${hitDiceCurrent}/${hitDiceMax} d${getHitDie(state.character?.class || 'Warrior')}
Languages: ${(languages || []).join(', ')}
Darkvision: ${senses?.darkvision || 0}ft
Exhaustion: Level ${exhaustion}/6
${damageResistances.length > 0 ? `Resist: ${damageResistances.join(', ')}` : ''}
${damageVulnerabilities.length > 0 ? `Vulnerable: ${damageVulnerabilities.join(', ')}` : ''}
${damageImmunities.length > 0 ? `Immune: ${damageImmunities.join(', ')}` : ''}
${featList.length > 0 ? `Feats: ${featList.join(', ')}` : ''}
${Object.keys(classes || {}).length > 1 ? `Classes: ${Object.entries(classes || {}).map(([c,l]) => `${c} ${l}`).join(' / ')}` : ''}
${concentrating ? `Concentrating: ${concentrating}` : ''}
${exhaustion > 0 ? `EXHAUSTION LEVEL ${exhaustion}: Apply all mechanical penalties!` : ''}
Location: ${currentLocation} | Time: ${timeOfDay} | Weather: ${weather}
${conditionSummary ? `Conditions: ${conditionSummary}` : ''}
${resSummary ? `Resources: ${resSummary}` : ''}
${repSummary ? `Reputation: ${repSummary}` : ''}
${spellSlotSummary ? `Spell Slots: ${spellSlotSummary}` : ''}
${knownSpellSummary ? `Prepared Spells: ${knownSpellSummary}` : ''}
${readySummary ? `Readied Action: ${readySummary}` : ''}
${downtimeSummary ? `Downtime: ${downtimeSummary}` : ''}
${socialCombatSummary ? `Social Combat: ${socialCombatSummary}` : ''}
${character.description ? `Background: ${character.description}` : ''}

[WORLD STATE]
${worldState || 'Beginning of adventure.'}
${npcMemorySummary ? `\nNPC Memory: ${npcMemorySummary}` : ''}
${voiceSummary ? `\nNPC Voices: ${voiceSummary}` : ''}
${moraleSummary ? `\nMorale: ${moraleSummary}` : ''}
${loreSummary ? `\nLore: ${loreSummary}` : ''}
${trapSummary ? `\nTraps: ${trapSummary}` : ''}
${arcSummary ? `\nCampaign Arc: ${arcSummary}` : ''}
${choiceSummary ? `\nPlayer Choices: ${choiceSummary}` : ''}
${rulesSummary ? `\nEstablished Rules: ${rulesSummary}` : ''}`;
}
