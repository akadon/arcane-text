import { getHitDie } from './character-systems';
import { analyzeStoryMomentum } from './action-choices';
import { buildChronicleMemory } from './chronicle-memory';
import { curseLinesForPrompt } from './curses';
import { itemEffectsForPrompt, itemPromptLabel } from './item-generator';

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
    if (type === 'narrative' || type === 'narration') score += 2;
    score += i * 0.01;
    return { entry, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, maxEntries)
    .sort((a, b) => history.indexOf(a.entry) - history.indexOf(b.entry))
    .map(s => s.entry);
}

// --- Smart state compression ---
export function compressStateForContext(state, maxTokens = 1600) {
  if (!state) return '';
  const parts = [];
  let budget = maxTokens;
  const add = (text) => {
    const t = estimateTokenCount(text);
    if (t <= budget) { parts.push(text); budget -= t; return true; }
    return false;
  };

  add(`Location: ${state.currentLocation || 'Aurelia Crossing'} | Time: ${state.timeOfDay || 'morning'} | Weather: ${state.weather || 'clear'} | Scene: ${state.sceneType || 'exploration'}`);
  const canon = buildChronicleMemory(state);
  if (canon) add(canon);
  const recent = (state.history || []).slice(-6);
  for (const h of recent) {
    if (!add(`${h.type === 'action' ? '> ' : ''}${String(h.text || '').slice(0, 120)}`)) break;
  }
  return parts.join('\n');
}

// --- Minimal prompt helper ---
export function buildMinimalPrompt(state, action) {
  if (!state) return '';
  const c = state.character || {};
  return [
    `[ROLE]\n${state.story?.startPrompt || 'You are the Game Master for an open-world text RPG.'}`,
    `[HERO] ${c.name || 'Wanderer'} (${c.race || 'Human'} ${c.class || 'Adventurer'}) Lv${state.level || 1} HP ${c.hp || 0}/${c.maxHp || 10} AC ${state.armorClass ?? 10}`,
    `[SCENE] ${state.currentLocation || 'Aurelia Crossing'} · ${state.timeOfDay || 'morning'} · ${state.weather || 'clear'}`,
    `[INVENTORY] ${(state.inventory || []).map(i => itemPromptLabel(i)).join(', ') || 'nothing'}`,
    `[ACTION] ${action || ''}`,
  ].join('\n');
}

// --- World state journal compression ---
export function compressWorldState(state) {
  const parts = [];
  const npcList = state.codex?.npcs || [];
  if (npcList.length > 0) parts.push(`NPCs known: ${npcList.slice(-8).map(n => n.name).join(', ')}`);
  const locList = Object.values(state.worldGraph?.nodes || {}).filter(n => n.status === 'charted');
  if (locList.length > 0) parts.push(`Charted places: ${locList.slice(0, 8).map(l => l.name).join(', ')}`);
  const factions = state.factions || [];
  if (factions.length > 0) parts.push(`Factions: ${factions.map(f => `${f.name}(${f.standing >= 0 ? '+' : ''}${f.standing})`).join(', ')}`);
  const activeQ = state.quests?.active || [];
  if (activeQ.length > 0) parts.push(`Active leads: ${activeQ.map(q => q.title).join('; ')}`);
  const clocks = (state.worldClocks || []).filter(c => c.progress < c.max);
  if (clocks.length > 0) parts.push(`World clocks: ${clocks.map(c => `${c.name} (${c.progress}/${c.max} @ ${c.location})`).join('; ')}`);
  return parts.join(' | ');
}

const VERBOSITY_RULES = {
  classic: 'Maximum 2 terse sentences. Pure action and consequence.',
  enhanced: 'Write 2–4 crisp, vivid sentences. Focus on action, dialogue, and sensory consequence—no repetitive weather filler.',
  literary: 'Write 4–6 richly textured sentences with strong character voice and atmosphere.',
};

const MOOD_RULES = {
  epic: 'High-stakes adventure, bold contrasts, memorable voices.',
  grim: 'Harsh, dangerous, scarce resources, sharp consequences.',
  lighthearted: 'Playful, witty, mischievous twists alongside real danger.',
  tense: 'Urgent, suspenseful, every shadow and delay matters.',
  mysterious: 'Enigmatic, uncanny, layered secrets and strange omens.',
  heroic: 'Courageous, inspiring, meaningful sacrifices and bold deeds.',
};

const DIFFICULTY_RULES = {
  Easy: 'Forgiving DCs (-3), generous loot, gentler setbacks.',
  Medium: 'Balanced checks, fair risks, earned rewards.',
  Hard: 'Punishing DCs (+3), scarce supplies, lethal hazards.',
};

// --- Lean, contradiction-free, scene-adaptive System Prompt ---
export function buildSystemPrompt(story, character, state = {}) {
  const s = character?.stats || {};
  const {
    sceneType = 'exploration', difficulty = 'Medium',
    narrativeVerbosity = 'enhanced', turn = 0,
    currentLocation = 'Aurelia Crossing',
    companions = [], timeOfDay = 'morning',
    weather = 'clear', resources = {}, conditions = [],
    spellSlots = {}, knownSpells = [],
    curses = [], attunedItems = [], diceHistory = [], buffs = [], equipment = {},
    narrativeMood = 'epic', currencyName = 'gold',
    proficiencyBonus = 2, skillProficiencies = [], saveProficiencies = [],
    skillExpertise = [], featList = [],
    hitDiceCurrent = 1, hitDiceMax = 1, exhaustion = 0,
    armorClass = 10, armorType = 'none', shield = false, concentrating = null,
    storyShift = null, combat = null,
  } = state;

  const currentNode = state.worldGraph?.nodes?.[currentLocation] || null;
  const momentum = analyzeStoryMomentum(state);
  const canonMemory = buildChronicleMemory(state);
  const worldState = compressWorldState(state);
  const magic = itemEffectsForPrompt({ equipment, attunedItems });
  const curseLines = curseLinesForPrompt({ curses });
  const recentRolls = (diceHistory || []).slice(-4).map(r =>
    `${r.label || r.kind}: ${r.total}${r.dc ? ` vs DC ${r.dc}` : ''}${r.success === true ? ' success' : r.success === false ? ' failure' : ''}`
  );
  const seed = story?.seed || {};
  const seedLine = [
    seed.villain ? `Antagonist: ${seed.villain}` : '',
    seed.faction ? `Key faction: ${seed.faction}` : '',
    seed.artifact ? `Relic: ${seed.artifact}` : '',
    seed.secret ? `Secret: ${seed.secret}` : '',
  ].filter(Boolean).join(' | ');

  const extras = [character?.sex, character?.class, character?.background ? `background: ${character.background}` : ''].filter(Boolean);
  const hasSpells = (knownSpells || []).length > 0 || Object.values(spellSlots || {}).some(v => v?.max > 0);
  const inCombat = sceneType === 'combat' || Boolean(combat?.active);

  const sections = [];

  sections.push(`[ROLE]
${story?.startPrompt || 'You are the Game Master for an open-world, random-chance fantasy & magitek sandbox RPG.'}
Never break character or mention being an AI. Never narrate the player's inner feelings or force their decisions—describe what happens around them.`);

  sections.push(`[ADULT CONTENT — 18+]
- This is an adults-only (18+) fantasy. All characters are adults.
- Explicit consensual sexual content is allowed when it fits the scene. Write it directly rather than fading to black, while keeping it character-driven.
- Never depict minors, non-consensual sexual content, or sexual violence. Those boundaries are absolute.`);

  sections.push(`[UNPREDICTABLE CHRONICLE & LIVING OPEN WORLD]
- This is an open, random-chance world anchored in Aurelia Crossing (an isekai MMORPG guild hub) with diverse reachable regions including wild frontier woods, dungeons, coastal ports, fey glades, and the distant futuristic sci-fi arcology Helios-9.
- There is no rigid script. Goals can pivot, allies can double-cross, strange hexes can alter the player's body, and failure creates fresh situations (capture, transformation, debt, exile) rather than dead ends.
- Difficulty: ${difficulty} (${DIFFICULTY_RULES[difficulty] || DIFFICULTY_RULES.Medium}). Mood: ${narrativeMood} (${MOOD_RULES[narrativeMood] || MOOD_RULES.epic}).
- Writing style (${narrativeVerbosity}): ${VERBOSITY_RULES[narrativeVerbosity] || VERBOSITY_RULES.enhanced}
${currentNode ? `- Current place (${currentNode.name}${currentNode.subtitle ? ` — ${currentNode.subtitle}` : ''}): ${currentNode.summary}${currentNode.regionStyle === 'scifi_arcology' ? ' Lean into sleek sci-fi/magitek atmosphere (chrome towers, neon rails, holo-screens, cyber-clinics).' : ''}` : ''}
${seedLine ? `- World threads: ${seedLine}.` : ''}
${storyShift ? `- The chronicle has shifted: ${storyShift.text || storyShift.kind}. Carry this change into the next scene without resetting location, inventory, or character.` : ''}`);

  sections.push(`[STORY MOMENTUM — NEVER CIRCLE]
- Every turn MUST advance the situation with a concrete consequence, revelation, arrival, or shift in stakes. Never stall or re-describe the same room.
- "Yes, and" / "No, but": Failed rolls still push the story forward with an interesting complication.
${momentum.stalled ? `- CRITICAL STAGNATION ALERT (${momentum.stagnationTurns} turns stalled): Break the loop THIS TURN with an immediate arrival, threat, discovery, or transition.` : ''}
${momentum.forbidden.length > 0 ? `- FORBIDDEN REPEATS (never repeat or rephrase these): ${momentum.forbidden.join(' | ')}.` : ''}`);

  sections.push(`[ACTION CHOICES]
- Always end the JSON block with exactly 3 concrete, scene-specific choices across 3 distinct forward vectors with 3 DIFFERENT checks:
  1) Commit / Confront / Escalate
  2) Uncover / Leverage / Improvise
  3) Move / Pivot / Bargain
- Never suggest passive stalling ("look around", "wait", "reconsider") or repeat prior choices. Keep labels ≤ 12 words with no DCs.`);

  sections.push(`[BODY, TRANSFORMATIONS & CREATIVE ENCOUNTERS]
- Track the player's physical form. Curses, enemy hexes, shrines, potions, and Helios-9 tech can partially or fully transform the character (e.g., fox-eared → half-fox → feral red fox, wolf, dryad, synth).
- When a lasting physical change occurs, describe it vividly AND set "characterForm" (short noun phrase, or "human" when restored) and "characterAppearance" (specific visual anatomy for automatic portrait repaint) in JSON. Only emit these fields when the body actually changes.
- Be creative in conflict: foes can use progressive transformations, binding collars, illusions, wagers, or seduction—and let the player play with, exploit, resist, bargain, or outsmart those effects freely.`);

  if (inCombat) {
    const enemiesText = (combat?.enemies || [])
      .filter(e => !e.defeated && e.hp > 0)
      .map(e => `${e.name} (${e.hp}/${e.maxHp} HP, AC ${e.ac}${e.intent ? ` — ${e.intent}` : ''})`)
      .join('; ');
    const traitLine = combat?.threatTrait
      ? `Active Threat Trait: "${combat.threatTrait.name}" (Stage ${combat.threatStage || 0}/${combat.threatTrait.stages?.length || 3}) — ${combat.threatTrait.intent}.`
      : '';
    sections.push(`[OPEN CREATIVE COMBAT]
- Active foes: ${enemiesText || 'hostile presence in the scene'}.
${traitLine}
- Keep combat fluid and open—do NOT restrict the player to basic attacks. Reward creative tactics, environment use, spells, bargains, tricks, or leaning into active hexes/transformations.
- Emit "enemyDamage" (integer) if the player hurts a foe, "threatStage": true if an enemy's progressive hex/effect lands and deepens, or "combatEnd": true if the encounter resolves (victory, truce, capture, escape, or creative turning of the tables).`);
  }

  sections.push(`[RULES, DICE & UNIDENTIFIED ITEMS]
- Authoritative dice: A [DICE CHECK] block in the user message is final—narrate its exact outcome without rerolling.
- Unidentified items: NEVER reveal or hint at the true name, rarity, magic, curse, or function of items marked unidentified until identified. Use "unidentified item".
- Resource/stat truth: Honor the character's actual gear, HP, AC (${armorClass}), and supplies (${currencyName}: ${resources.gold || 0}, rations: ${resources.rations || 0}, torches: ${resources.torches || 0}).
${recentRolls.length ? `- Recent rolls: ${recentRolls.join(' | ')}.` : ''}
${hasSpells ? `- Spells prepared: ${(knownSpells || []).filter(sp => sp.prepared).map(sp => sp.name).join(', ') || 'none'}${concentrating ? ` | Concentrating: ${concentrating}` : ''}.` : ''}
${magic.lines.length ? `- Active magic: ${magic.lines.join('; ')}.` : ''}
${curseLines.length ? `- Active curses: ${curseLines.join('; ')}.` : ''}
${(buffs || []).length ? `- Buffs: ${buffs.map(b => b.name).join(', ')}.` : ''}`);

  sections.push(`[CHARACTER]
${character?.name || 'Wanderer'}${extras.length ? ` (${extras.join(', ')})` : ''} | Race: ${character?.race || 'Human'}${character?.form ? ` | Form: ${character.form}${character.formDescription ? ` (${character.formDescription})` : ''}` : ''}
Lv ${state.level || 1} | HP ${character?.hp ?? 10}/${character?.maxHp ?? 10} | AC ${armorClass} (${armorType}${shield ? '+shield' : ''}) | Prof +${proficiencyBonus} | Hit Dice ${hitDiceCurrent}/${hitDiceMax} d${getHitDie(character?.class || 'Warrior')}${exhaustion > 0 ? ` | Exhaustion Lv${exhaustion}` : ''}
Stats: STR ${s.str || 10} DEX ${s.dex || 10} CON ${s.con || 10} INT ${s.int || 10} WIS ${s.wis || 10} CHA ${s.cha || 10}
Skills: ${(skillProficiencies || []).join(', ') || 'none'}${skillExpertise.length ? ` | Expertise: ${skillExpertise.join(', ')}` : ''} | Saves: ${(saveProficiencies || []).join(', ') || 'none'}${featList.length ? ` | Feats: ${featList.join(', ')}` : ''}
Location: ${currentLocation} | Time: ${timeOfDay} | Weather: ${weather} | Turn: ${turn}
${conditions.length ? `Conditions: ${conditions.map(c => `${c.name}(${c.duration}t)`).join(', ')}` : ''}
${companions.length ? `Companions: ${companions.map(c => `${c.name}(bond:${c.bond || 0})`).join(', ')}` : ''}
${character?.description ? `Background: ${character.description}` : ''}`);

  sections.push(`[WORLD STATE]
${worldState || 'Beginning of the journey.'}
${canonMemory ? `\n[CANON & MEMORY]\n${canonMemory}` : ''}`);

  sections.push(`[OUTPUT FORMAT]
Write vivid narrative prose first (NO square-bracket tags like [NPC] or [ITEM] in prose), then end with ONE compact JSON block containing ONLY fields that changed plus "choices":
\`\`\`json
{
  "location": "New Place Name (only if moved)",
  "weather": "clear|rain|storm|fog|snow|overcast",
  "timeOfDay": "morning|afternoon|evening|night",
  "sceneType": "exploration|combat|dialogue|downtime",
  "choices": [
    {"label": "Short forward action", "command": "natural command", "check": "athletics"},
    {"label": "Different approach", "command": "natural command", "check": "investigation"},
    {"label": "Move or pivot", "command": "natural command", "check": "persuasion"}
  ],
  "characterForm": "fox-eared adventurer (ONLY when body changes)",
  "characterAppearance": "visual description for portrait repaint",
  "npcs": [{"name": "Name", "description": "short role"}],
  "rumors": [{"name": "Distant Place", "summary": "hook to reveal on the map"}],
  "quests": [{"title": "Lead Name", "status": "active|completed|failed", "detail": "objective"}],
  "items": ["unidentified item"],
  "loot": {"rarity": "common", "item": "unidentified item", "gold": 12},
  "condition": {"name": "poisoned", "add": true, "duration": 3},
  "faction": {"name": "Faction Name", "delta": 1},
  "npcMemory": {"name": "Name", "relationship": 1, "knowledge": "key fact"},
  "playerChoice": {"choice": "major decision", "consequence": "future echo"},
  "enemyDamage": 7,
  "threatStage": true,
  "combatEnd": true,
  "xp": 15
}
\`\`\``);

  return sections.join('\n\n');
}
