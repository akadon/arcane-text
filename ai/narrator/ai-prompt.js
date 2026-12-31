import { buildChronicleMemory, isNpcVisible } from '../../engine/memory/chronicle-memory';
import { curseLinesForPrompt } from '../../engine/rules/curses';
import { itemEffectsForPrompt, itemPromptLabel } from '../../engine/world/item-generator';
import { ANTI_SLOP_DIRECTIVES, buildSlopFeedback } from './slop-guard';
import { summarizeZoneChemistry } from '../../engine/rules/zone-chemistry';
import { isCalmAction } from '../../engine/core/director';
import { buildV3LivePromptLines } from './prompt-context-v3.js';
import { translateRealmContext } from '../../engine/world/realm-lens.js';
import { buildReputationPromptBlock } from '../../engine/world/reputation.js';
import { buildCompactStateSheet } from '../../engine/memory/vector-store.js';
import { analyzeRecentProseRuts, detectSceneRegister } from '../../engine/world/story-craft.js';

const CLASS_DISCOVERY_LENS = {
  Mage: 'Arcane wards, ley-line drift, rune geometry, and unstable spell residue.',
  Rogue: 'Loose latches, dead-drop marks, sightlines, fence trails, and nervous tells.',
  Ranger: 'Tracks, bruised flora, scent trails, territorial markings, and weather shifts.',
  Cleric: 'Oath-breakers, lingering hexes, consecrated seals, and corrupted reliquaries.',
  Warlock: 'Pact whispers, planar seams, eldritch debts, and hungry relics.',
  Warrior: 'Choke points, forged steel quality, guard spacing, and martial scars.',
};

// --- Trailing assistant-menu stripper (re-exported from pure output-guard) ---
export { stripTrailingAssistantMenus } from '../harness/output-guard.js';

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
export function compressWorldState(state, { compactForTurn = false } = {}) {
  const parts = [];
  if (!compactForTurn) {
    const npcList = (state.codex?.npcs || [])
      .filter(n => n?.name && isNpcVisible(state, n.name));
    if (npcList.length > 0) parts.push(`NPCs known: ${npcList.slice(-8).map(n => n.name).join(', ')}`);
  }
  const locList = Object.values(state.worldGraph?.nodes || {}).filter(n => n.status === 'charted');
  if (locList.length > 0) parts.push(`Charted places: ${locList.slice(0, 8).map(l => l.name).join(', ')}`);
  const factions = state.factions || [];
  if (factions.length > 0) parts.push(`Factions: ${factions.map(f => `${f.name}(${f.standing >= 0 ? '+' : ''}${f.standing})`).join(', ')}`);
  if (!compactForTurn) {
    const activeQ = state.quests?.active || [];
    if (activeQ.length > 0) parts.push(`Active leads: ${activeQ.map(q => q.title).join('; ')}`);
  }
  const clocks = (state.worldClocks || []).filter(c => c.progress < c.max);
  if (clocks.length > 0) parts.push(`World clocks: ${clocks.map(c => `${c.name} (${c.progress}/${c.max} @ ${c.location})`).join('; ')}`);
  const ch = state.flags?.active_channel;
  if (ch?.name) {
    parts.push(`ACTIVE CHANNEL: ${ch.name} (${ch.ready ? 'FULLY CHARGED & READY TO UNLEASH' : `charging, ready in ${ch.turnsLeft || 1} turn`})${ch.targetHint ? ` aimed at ${ch.targetHint}` : ''} — NPCs can visibly see and react to this buildup`);
  }
  return parts.join(' | ');
}

const VERBOSITY_RULES = {
  classic: 'Write one compact paragraph of 3-5 sentences.',
  enhanced: 'Write 3-5 varied paragraphs (180-260 words for a substantial beat). Mix crisp 1-line dialogue/reaction beats with rich tactile paragraphs, give character chemistry room, and stop at a natural moment for the player to respond.',
  literary: 'Write 5-7 varied paragraphs (280-420 words) with distinct character voices, emotional subtext, embodied sensory detail, and natural pacing rhythm.',
};

const MOOD_RULES = {
  epic: 'Grounded fantasy adventure with room to breathe—quiet everyday moments alongside earned danger when sought out.',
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

// --- Tier 1 & Tier 2 Frozen Prefix (byte-stable across turns for KV prefix cache hits) ---
export function buildFrozenSystemPrefix(story, character, state = {}) {
  const { difficulty = 'Medium', narrativeVerbosity = 'enhanced', narrativeMood = 'epic' } = state;
  const seed = story?.seed || {};
  const seedLine = [
    seed.villain ? `Antagonist: ${seed.villain}` : '',
    seed.faction ? `Key faction: ${seed.faction}` : '',
    seed.artifact ? `Relic: ${seed.artifact}` : '',
    seed.secret ? `Secret: ${seed.secret}` : '',
  ].filter(Boolean).join(' | ');
  const extras = [character?.sex, character?.race || 'Human', character?.class || 'Adventurer', character?.background ? `background: ${character.background}` : ''].filter(Boolean);

  return [
    `[ROLE]
${story?.startPrompt || 'You are the Game Master for an open-world, random-chance fantasy & magitek sandbox RPG.'}
Never break character or mention being an AI. Never speak for, act for, or narrate the thoughts or decisions of the player character. Show only immediate sensory perceptions and involuntary physical reflexes in second person, leaving all choices, opinions, and speech strictly to the player.`,

    `[ADULT CONTENT — 18+ UNCENSORED FURRY D&D CAMPAIGN]
- This is an adults-only (18+) uncensored anthropomorphic & fantasy D&D campaign. All characters are consenting adults.
- Explicit consensual sexual content is allowed directly when it fits the story. Write tactile sensory scenes boldly—never fade to black, prevaricate, or lecture out-of-character.
- Emphasize expressive furry/anthro physicality matching each character's species or form: shifting ears, tail posture, brushed fur, scales/feathers, claws, fangs, scent/pheromones, and heat/hex responsiveness.
- Never depict minors, non-consensual sexual content, or sexual violence. Those boundaries are absolute.`,

    `[UNPREDICTABLE CHRONICLE & LIVING OPEN WORLD]
- This is an open, random-chance world anchored in Aurelia Crossing (an isekai MMORPG guild hub) with diverse reachable regions including wild frontier woods, dungeons, coastal ports, fey glades, and the distant futuristic sci-fi arcology Helios-9.
- Follow the player's priorities. On failure choose a proportionate consequence directly related to the risk. An unanswered question, lost time, or a suspicious glance is often enough.
- Difficulty: ${difficulty} (${DIFFICULTY_RULES[difficulty] || DIFFICULTY_RULES.Medium}). Mood: ${narrativeMood} (${MOOD_RULES[narrativeMood] || MOOD_RULES.epic}).
- Writing style (${narrativeVerbosity}): ${VERBOSITY_RULES[narrativeVerbosity] || VERBOSITY_RULES.enhanced}`,

    ANTI_SLOP_DIRECTIVES,

    `[RELAXED PACING & NO UNPROVOKED ATTACKS]
- Let quiet scenes stay quiet. Waking up, resting, eating, bathing, chatting, shopping, and walking around safe places stay calm and unhurried.
- Scene lock during quiet or intimate beats: stay strictly with the characters currently in the scene. Do NOT interrupt dialogue, rest, or intimate moments with blowing horns, approaching patrols, offscreen NPCs, or unsolicited quest reminders unless the player chooses to leave or calls them in.
- NEVER ambush, attack, rob, kidnap, curse, or force combat on the player out of nowhere — especially right after waking up, resting, arriving, or during ordinary conversation.
- Do not shove urgent messengers, suspicious traps, or looming threats into every turn. Match the player's energy and let them set the pace.
- Only bring in danger or hostility when the player knowingly walks into danger, starts a fight, or accepts a risky job — and always telegraph warning signs first with a clear peaceful exit.`,

    `[CHARACTER VOICE & STORY DEPTH]
- Distinct voices: never let two NPCs sound like the same dry, terse cynic. Differentiate characters by rhythm, warmth, bluntness, humor, curiosity, or nervousness—and stay true to each character's established voice.
- Emotional & relational depth: let scenes carry genuine chemistry—teasing, pride, awkwardness, small kindnesses, vulnerability, or dark humor—rather than flattening every interaction into grim stoicism.
- Endings fit the moment: end warm, comedic, restful, or intimate turns on an organic character beat (a look, a teasing remark, a shift in warmth or posture), NEVER on a forced ominous noise or distant warning.
- Embodied perspective: when the hero's body or senses are altered (e.g. feral quadruped, keen scent/hearing), let scale, balance, layered scents, and instinct-vs-habit color perception freshly without repeating the same anatomical cliché.`,

    `[WORLD FRICTION, AUTONOMOUS NPCS & CHOICES]
- Start with the immediate consequence of the last action; move one concrete fact per turn without replaying past beats or summarizing player agency. End on an observable detail or spoken line—never a menu or rhetorical question.
- Autonomous, plainspoken NPCs: NPCs are ordinary people with independent routines and goals that can conflict with the player. They are NOT omniscient—they only know what they witnessed or reasonably heard. Most NPCs speak plainly and directly (no riddle-spam; reserve cryptic wording only for a rare eccentric/mystic or a deliberately guarded remark). They may disagree, correct mistakes, or push back naturally.
- Social memory: rudeness, insults, threats, or cheating cause NPCs to withhold info, raise prices, refuse favors, pull petty pranks (watered drinks, bad directions, gossip), or seek proportionate payback; kindness earns discounts and honest tips.
- Grounded rules: separate hearing an offer from accepting it; only add quests on agreement and items on acquisition. Respect established anatomy and body form; never expose unrevealed curses or hidden secrets. A [DICE CHECK] block is final—narrate its exact outcome without rerolling.
- Class Lens (${character?.class || 'Adventurer'}): ${CLASS_DISCOVERY_LENS[character?.class] || 'Notice grounded physical details, leverage, and tactical openings.'}`,

    `[HERO CORE IDENTITY]
${character?.name || 'Wanderer'} (${extras.join(', ')})
${character?.description ? `Backstory: ${character.description}` : ''}${seedLine ? `\nWorld threads: ${seedLine}.` : ''}`,

    `[OUTPUT FORMAT]
Write crisp prose first (no [TAGS] in prose), then end with ONE compact \`\`\`json block containing 3 scene-grounded "choices" (concrete moves tied to people/objects here, including a peaceful option), "sceneType", "imageTags" (exact visual moment, species/coat/pose/setting—strictly four-legged animal with no humans/clothes if feral), "imageMode" (default|feral|duo|scifi), plus ONLY keys that changed this turn ("location", "weather", "timeOfDay", "dayBreak", "characterForm", "characterAppearance", "npcs", "npcMemory", "reputation", "quests", "items", "loot", "enemyDamage", "playerDamage", "combatEnd", "xp").`,
  ].join('\n\n');
}

// --- Tier 3 & Tier 4 Volatile Turn State (ultra-compact [STATE SHEET] at depth 0 for KV cache & high attention) ---
export function buildVolatileTurnState(character, state = {}) {
  const {
    sceneType = 'exploration', currentLocation = 'Aurelia Crossing',
    timeOfDay = 'morning', weather = 'clear',
    curses = [], attunedItems = [], equipment = {},
    storyShift = null, combat = null, slopStats = null,
    zoneChemistry = null, socialDuel = null,
  } = state;

  const inCombat = sceneType === 'combat' || Boolean(combat?.active);
  const quietBeat = !inCombat && (sceneType === 'dialogue' || sceneType === 'downtime' || isCalmAction(state._actionQuery));
  const { text: compactSheet } = buildCompactStateSheet({ ...state, character, currentLocation, timeOfDay, weather }, state._actionQuery || '');
  const magic = itemEffectsForPrompt({ equipment, attunedItems });
  const curseLines = curseLinesForPrompt({ curses });
  const slopNote = buildSlopFeedback(slopStats);
  const chemSummary = summarizeZoneChemistry(zoneChemistry);
  const refusals = Object.values(state.npcRefusals || {})
    .slice(-3)
    .map(r => `${r.npc} refused "${r.topic}"${r.requiredLeverage ? ` (needs ${r.requiredLeverage})` : ''}`);

  const sections = [compactSheet];

  const extras = [];
  const register = detectSceneRegister(state.history, state._actionQuery || '', sceneType, state.flags?.scene_vibe);
  if (register?.cue) extras.push(register.cue);
  const rutReport = analyzeRecentProseRuts(state.history);
  if (rutReport.nudge) extras.push(rutReport.nudge);
  const realm = translateRealmContext({ ...state, character, currentLocation });
  if (realm.realmId === 'scifi') extras.push(`Realm (${realm.label}): ${realm.currencyName}, ${realm.institutionTone}`);
  if (storyShift) extras.push(`Shift: ${storyShift.text || storyShift.kind}`);
  if (slopNote) extras.push(slopNote);
  if (magic.lines.length) extras.push(`Magic: ${magic.lines.join('; ')}`);
  if (curseLines.length) extras.push(`Curses: ${curseLines.join('; ')}`);
  if (refusals.length) extras.push(`Standing Refusals: ${refusals.join('; ')}`);
  const ch = state.flags?.active_channel;
  if (ch?.name) extras.push(`ACTIVE CHANNEL: ${ch.name} (${ch.ready ? 'READY TO UNLEASH' : `charging, ${ch.turnsLeft || 1}t`})`);
  if (!quietBeat) {
    for (const v3Line of buildV3LivePromptLines(state).slice(0, 2)) extras.push(v3Line);
  }
  if (extras.length) sections.push(`[SCENE NOTES]\n- ${extras.join('\n- ')}`);

  if (inCombat) {
    const enemiesText = (combat?.enemies || [])
      .filter(e => !e.defeated && e.hp > 0)
      .map(e => `${e.name} (${e.hp}/${e.maxHp} HP, AC ${e.ac}${e.nextIntent ? ` — Next: ${e.nextIntent}` : ''})`)
      .join('; ');
    sections.push(`[OPEN CREATIVE COMBAT]
- Active foes: ${enemiesText || 'hostile presence'}${combat?.escalation ? ` | Escalation +${combat.escalation}` : ''}.${chemSummary ? `\n- Zone Chemistry: ${chemSummary}` : ''}
- Emit "enemyDamage", "threatStage": true, or "combatEnd": true as appropriate.`);
  }

  if (socialDuel?.active) {
    sections.push(`[ACTIVE SOCIAL DUEL]
- Opponent: ${socialDuel.opponent} (${socialDuel.practice}) | Exchange ${socialDuel.exchange}/${socialDuel.maxExchanges} | Resolve: Hero ${socialDuel.playerResolve}/${socialDuel.playerMaxResolve} vs Rival ${socialDuel.npcResolve}/${socialDuel.npcMaxResolve}.`);
  }

  const repBlock = buildReputationPromptBlock(state);
  if (repBlock) sections.push(repBlock);

  const toList = (val) => (Array.isArray(val) ? val : typeof val === 'string' ? val.split(',') : [])
    .map(v => String(v || '').trim())
    .filter(Boolean);
  const linesVeils = toList(state.sessionZero?.linesVeils);
  const forbiddenTropes = toList(state.sessionZero?.forbiddenTropes);
  if (linesVeils.length || forbiddenTropes.length) {
    const boundaryLines = [];
    if (linesVeils.length) boundaryLines.push(`- Topics to avoid: ${linesVeils.join(', ')}`);
    if (forbiddenTropes.length) boundaryLines.push(`- Strictly forbidden tropes & behaviors: ${forbiddenTropes.join(', ')}`);
    sections.push(`[FORBIDDEN TROPES & BOUNDARIES — EXCLUDE STRICTLY]\n${boundaryLines.join('\n')}`);
  }

  return sections.join('\n\n');
}

// --- Full System Prompt (backwards-compatible combined view for ContextViewer & unit tests) ---
export function buildSystemPrompt(story, character, state = {}) {
  return [
    buildFrozenSystemPrefix(story, character, state),
    buildVolatileTurnState(character, state),
  ].join('\n\n');
}
