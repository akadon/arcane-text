import { getHitDie } from '../../engine/rules/character-systems';
import { analyzeStoryMomentum } from '../../engine/world/action-choices';
import { buildChronicleMemory, isNpcVisible } from '../../engine/memory/chronicle-memory';
import { curseLinesForPrompt } from '../../engine/rules/curses';
import { itemEffectsForPrompt, itemPromptLabel } from '../../engine/world/item-generator';
import { ANTI_SLOP_DIRECTIVES, buildSlopFeedback } from './slop-guard';
import { STATE_DELIMITER } from '../routing/ai-adapters';
import { getActiveTransformationSummary } from '../../engine/world/transformations';
import { summarizeZoneChemistry } from '../../engine/rules/zone-chemistry';
import { getSignatureTraits } from '../../engine/rules/social-duel';
import { isCalmAction } from '../../engine/core/director';
import { inferWeaponMastery } from '../../engine/rules/srd52';
import { summarizeSeasonalArcForPrompt } from '../../engine/core/seasonal-arcs';
import { buildV3LivePromptLines } from './prompt-context-v3.js';
import { summarizeOffersForPrompt } from '../../engine/world/society/offers.js';
import { getLocationAtmosphere } from '../../engine/world/ecology/ecology.js';
import { evaluateEnvironmentAffordances } from '../../engine/rules/survival.js';
import { translateRealmContext } from '../../engine/world/realm-lens.js';
import { evaluateNarrativeCallings } from '../../engine/world/callings.js';
import { buildReputationPromptBlock } from '../../engine/world/reputation.js';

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
  enhanced: 'Write 3-5 short paragraphs (160-240 words for a substantial scene). Give dialogue room, show physical reactions, and stop at one meaningful decision. Simple questions can be brief.',
  literary: 'Write 5-7 paragraphs (260-400 words) with distinct voices, tactile details and a clear cause for each consequence.',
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
- NEVER ambush, attack, rob, kidnap, curse, or force combat on the player out of nowhere — especially right after waking up, resting, arriving, or during ordinary conversation.
- Do not shove urgent messengers, suspicious traps, or looming threats into every turn. Match the player's energy and let them set the pace.
- Only bring in danger or hostility when the player knowingly walks into danger, starts a fight, or accepts a risky job — and always telegraph warning signs first with a clear peaceful exit.`,

    `[ACTION CHOICES, WORLD FRICTION & KNOWLEDGE GATING]
- Offer three plausible choices grounded in this moment, including a peaceful path. Use free for ordinary speech, gestures and safe movement. Roll only when uncertainty matters.
- Keep a scene moving by changing one concrete fact: a door opens, an offer is withdrawn, a witness goes quiet. Do not repeatedly stage the same discovery, name someone twice, replay a wound, or reintroduce a ticking object. Begin with the consequence of the last action. Use short paragraphs, clear speakers and varied sentence lengths. Let silence stand. End on an observable detail or an actual line of dialogue. Skip the moral, rhetorical question and summary of the player's agency.
- NPCs disagree and have ordinary loyalties. Give helpful people a credible motive and a small way to demonstrate it. Let trust build through evidence. Avoid making everyone predatory, possessive or secretly hostile. Preserve the player's attitude without assigning their emotions.
- Keep one beat per turn. Routine interactions can stay routine. A boatman works his boat. A stranger never recruits, pays, gifts gear or reveals a secret just for being approached. If asked for leads give only local knowledge, with a reason. Separate hearing an offer from accepting it. Only add an active quest on agreement and items on actual acquisition.
- Build danger through a visible cause, warning, risky decision and consequence on separate turns. No surprise deliveries, instant curses or spontaneous changes. Respect established anatomy. A transformation needs prior exposure and a trigger. Show the hero noticing, checking the unfamiliar sensation, a practical consequence and a chance to respond before the next change.
- Earned outcomes: Success grants concrete leverage; failure introduces genuine friction, setbacks, or world-clock pressure rather than hand-waving or dead ends.
- Autonomous NPCs: NPCs are independent people with their own routines, loyalties, and goals that can conflict with the player. They are NOT omniscient; they speak and act ONLY on facts they personally witnessed, heard locally, or would reasonably know. They are allowed to disagree, correct the player's mistakes, or push back naturally rather than acting as agreeable assistants, while staying grounded (friendly when treated well, cautious with strangers, never randomly hostile or predatory).
- Plainspoken dialogue (no riddle-spam): Most NPCs speak plainly, clearly, and directly like ordinary people. Do NOT make everyone talk in cryptic riddles, prophecies, or vague metaphors. Only a rare explicitly eccentric/mystical character, or a specific guarded remark an NPC deliberately refuses to elaborate on, should sound cryptic.
- Social memory & consequences: Remember how the player treats people. Rudeness, insults, threats, or cheating prompt NPCs to withhold info, raise prices, refuse favors, pull petty pranks (watered drinks, bad directions, embarrassing gossip), or seek proportionate payback. Kindness and reliability earn discounts, favors, and honest tips.
- Class Discovery Lens (${character?.class || 'Adventurer'}): ${CLASS_DISCOVERY_LENS[character?.class] || 'Notice grounded physical details, leverage, and tactical openings.'}
- Track the player's body form cleanly. When a lasting physical change occurs, set "characterForm" and "characterAppearance" in the delta; never expose unrevealed curses or unidentified items (refer to them only as "unidentified item").
- Authoritative dice: A [DICE CHECK] block in the user message is final—narrate its exact outcome without rerolling.
- Goal-driven opposition: antagonists and rivals pursue concrete operational agendas, leverage, and limits rather than cartoonish venom.`,

    `[HERO CORE IDENTITY]
${character?.name || 'Wanderer'} (${extras.join(', ')})
${character?.description ? `Backstory: ${character.description}` : ''}${seedLine ? `\nWorld threads: ${seedLine}.` : ''}`,

    `[OUTPUT FORMAT]
Write crisp narrative prose first (NO square-bracket [TAGS] in prose), then end with ONE state delta separated either by ${STATE_DELIMITER} or a fenced \`\`\`json block. Include ONLY keys that actually changed this turn plus "choices" (omit unchanged/zero/false defaults; never echo example values):
\`\`\`json
{
  "choices": [
    {"label": "Short forward action", "command": "natural command", "check": "athletics"},
    {"label": "Different approach", "command": "natural command", "check": "investigation"},
    {"label": "Move or pivot", "command": "natural command", "check": "persuasion"}
  ],
  "sceneType": "exploration|combat|dialogue|downtime",
  "sceneBlocks": {"place": "brief concrete setting", "weather": "sensory sky/air cue", "event": "immediate happening"},
  "imageTags": "comma-separated booru tags depicting THIS exact story moment (specific action/pose verb, interacting NPC species/look if present, focal object/magic, expression, lighting, concrete foreground — avoid generic idle town/crowd boilerplate)",
  "imageMode": "default|feral|duo|scifi",
  "imageChanged": true
}
\`\`\`
Optional delta keys (emit ONLY when triggered by the scene): "location", "weather" (clear|rain|storm|fog|snow|overcast), "timeOfDay" (morning|afternoon|evening|night), "dayBreak": true, "characterForm", "characterAppearance", "imageNegTags", "npcs": [{"name","description"}], "npcMemory": [{"name","relationship":-2,"knowledge":"short note"}], "reputation": [{"faction":"place","delta":-2}], "rumors": [{"name","summary"}], "quests": [{"title","status":"active|completed|failed","detail"}], "items": ["concrete item name"], "loot": {"rarity","item","gold"}, "enemyDamage", "playerDamage", "corruptionDelta", "threatStage": true, "combatEnd": true, "xp". Use "unidentified item" ONLY for genuinely mysterious or arcane relics. Set "imageChanged": false on static dialogue turns when location and visual pose have not changed.`,
  ].join('\n\n');
}

// --- Tier 3 & Tier 4 Volatile Turn State (placed at the END of the prompt / final user turn for KV cache preservation) ---
export function buildVolatileTurnState(character, state = {}) {
  const s = character?.stats || {};
  const {
    sceneType = 'exploration', turn = 0, day = 1,
    currentLocation = 'Aurelia Crossing',
    companions = [], timeOfDay = 'morning',
    weather = 'clear', resources = {}, conditions = [],
    spellSlots = {}, knownSpells = [],
    curses = [], attunedItems = [], diceHistory = [], buffs = [], equipment = {}, inventory = [],
    quests = {}, currencyName = 'gold',
    proficiencyBonus = 2, skillProficiencies = [], saveProficiencies = [],
    skillExpertise = [], featList = [],
    hitDiceCurrent = 1, hitDiceMax = 1, exhaustion = 0,
    armorClass = 10, armorType = 'none', shield = false, concentrating = null,
    storyShift = null, combat = null, fate = null, strain = null, slopStats = null,
    corruption = null, zoneChemistry = null, socialDuel = null, dramaticTraits = null,
    npcVoices = null, establishedRules = null,
  } = state;

  const currentNode = state.worldGraph?.nodes?.[currentLocation] || null;
  const momentum = analyzeStoryMomentum(state);
  const canonMemory = buildChronicleMemory(state, state._actionQuery || '', { compactForTurn: true });
  const worldState = compressWorldState(state, { compactForTurn: true });
  const magic = itemEffectsForPrompt({ equipment, attunedItems });
  const curseLines = curseLinesForPrompt({ curses });
  const slopNote = buildSlopFeedback(slopStats);
  const morphSummary = getActiveTransformationSummary(character);
  const chemSummary = summarizeZoneChemistry(zoneChemistry);
  const sigTraits = getSignatureTraits(dramaticTraits);
  const grudges = Object.values(state.grudgeRegistry || {})
    .filter(g => g?.name && isNpcVisible(state, g.name))
    .slice(-3)
    .map(g =>
      `${g.name} (aff:${g.affinity}${g.scars?.length ? `, scars:${g.scars.join('/')}` : ''}${g.counters?.length ? `, counters:${g.counters.join('/')}` : ''})`
    );
  const activeVows = (state.vows || []).filter(v => !v.completed).map(v => `${v.title} (${v.progress}/${v.max || 10})`);
  const refusals = Object.values(state.npcRefusals || {})
    .slice(-4)
    .map(r => `${r.npc} refused "${r.topic}"${r.requiredLeverage ? ` (requires ${r.requiredLeverage})` : ''}`);
  const voiceLines = Object.entries(npcVoices || {})
    .filter(([name, v]) => name && v && isNpcVisible(state, name))
    .slice(-3)
    .map(([name, v]) => `${name}(${[v.tone, v.mannerisms].filter(Boolean).join(', ')})`);
  const canonRules = Object.entries(establishedRules || {})
    .filter(([, rule]) => typeof rule === 'string' && rule.trim())
    .slice(-3)
    .map(([k, rule]) => `${k}: ${rule.slice(0, 60)}`);
  const activeQuests = (quests?.active || []).slice(0, 4).map(q => {
    const openObj = (q.objectives || []).find(o => !o.done)?.text || '';
    return openObj ? `${q.title} [${openObj}]` : q.title;
  });
  const offersLine = summarizeOffersForPrompt(state.worldOffers);
  const equippedIds = new Set(Object.values(equipment || {}).filter(Boolean).map(i => i.id).filter(Boolean));
  const equippedList = Object.entries(equipment || {})
    .filter(([, it]) => Boolean(it))
    .map(([slot, it]) => `${slot}: ${itemPromptLabel(it)}`);
  const packList = (inventory || [])
    .filter(i => !i?.id || !equippedIds.has(i.id))
    .slice(0, 14)
    .map(i => itemPromptLabel(i));
  const recentRolls = (diceHistory || []).slice(-4).map(r =>
    `${r.label || r.kind}: ${r.total}${r.dc ? ` vs DC ${r.dc}` : ''}${r.success === true ? ' success' : r.success === false ? ' failure' : ''}`
  );
  const mainhandMastery = inferWeaponMastery(equipment?.mainhand);
  const callings = evaluateNarrativeCallings({ ...state, character, currentLocation });
  const arcLine = summarizeSeasonalArcForPrompt(state.seasonalArc);
  const hasSpells = (knownSpells || []).length > 0 || Object.values(spellSlots || {}).some(v => v?.max > 0);
  const inCombat = sceneType === 'combat' || Boolean(combat?.active);

  const sections = [];

  const volatileScene = [];
  if (currentNode) {
    const attitude = currentNode.speciesAttitude ? ` Local species stance: ${currentNode.speciesAttitude}.` : '';
    volatileScene.push(`Current place (${currentNode.name}${currentNode.subtitle ? ` — ${currentNode.subtitle}` : ''}): ${currentNode.summary}${attitude}${currentNode.regionStyle === 'scifi_arcology' ? ' Lean into sleek sci-fi/magitek atmosphere (chrome towers, neon rails, holo-screens, cyber-clinics).' : ''}`);
  }
  const realm = translateRealmContext({ ...state, character, currentLocation });
  if (realm.realmId === 'scifi') {
    volatileScene.push(`Realm lens (${realm.label}): currency ${realm.currencyName} (${realm.currencyCode}), ${realm.rumorSpeed}, ${realm.institutionTone}${realm.scannerReaction ? `; ${realm.scannerReaction}` : ''}.`);
  }
  const eco = getLocationAtmosphere({ ...state, timeOfDay, weather });
  const survival = evaluateEnvironmentAffordances({ ...state, character, timeOfDay, resources });
  const ecoBits = [
    `light:${eco.lightLevel}`,
    `crowd:${eco.crowdDensity}`,
    !eco.shopOpen ? 'shops:closed' : '',
    survival.needsLight ? 'no torch in darkness' : '',
    ...survival.formPerks,
  ].filter(Boolean);
  if (ecoBits.length) volatileScene.push(`Environment & affordances: ${ecoBits.join(' | ')}`);
  if (storyShift) {
    volatileScene.push(`The chronicle has shifted: ${storyShift.text || storyShift.kind}. Carry this change into the next scene without resetting location, inventory, or character.`);
  }
  if (slopNote) volatileScene.push(slopNote);
  for (const v3Line of buildV3LivePromptLines(state)) volatileScene.push(v3Line);
  if (volatileScene.length > 0) sections.push(`[SCENE ANCHOR]\n- ${volatileScene.join('\n- ')}`);

  if ((momentum.stalled && !isCalmAction(state._actionQuery) && sceneType !== 'downtime') || momentum.forbidden.length > 0) {
    const mLines = [];
    if (momentum.stalled && !isCalmAction(state._actionQuery) && sceneType !== 'downtime') {
      mLines.push(`- PACING NUDGE (${momentum.stagnationTurns} similar turns): Offer one small sensory shift, passing detail, or optional opportunity the player can follow or ignore—never an unprovoked attack, ambush, or forced crisis.`);
    }
    if (momentum.forbidden.length > 0) mLines.push(`- FORBIDDEN REPEATS (never repeat or rephrase these): ${momentum.forbidden.join(' | ')}.`);
    sections.push(`[STORY MOMENTUM]\n${mLines.join('\n')}`);
  }

  if (inCombat) {
    const enemiesText = (combat?.enemies || [])
      .filter(e => !e.defeated && e.hp > 0)
      .map(e => `${e.name} (${e.hp}/${e.maxHp} HP, AC ${e.ac}${e.morale && e.morale !== 'steady' ? `, morale:${e.morale}` : ''}${e.nextIntent ? ` — Next: ${e.nextIntent}` : e.intent ? ` — ${e.intent}` : ''})`)
      .join('; ');
    const traitLine = combat?.threatTrait
      ? `Active Threat Trait: "${combat.threatTrait.name}" (Stage ${combat.threatStage || 0}/${combat.threatTrait.stages?.length || 4}) — ${combat.threatTrait.intent}.`
      : '';
    sections.push(`[OPEN CREATIVE COMBAT]
- Active foes: ${enemiesText || 'hostile presence in the scene'}${combat?.escalation ? ` | Escalation Die: +${combat.escalation}` : ''}.
${traitLine}
${chemSummary ? `- Zone Chemistry: ${chemSummary}` : ''}
- Keep combat fluid and open—do NOT restrict the player to basic attacks. Reward creative tactics, elemental zone reactions, spells, bargains, or leaning into active hexes/transformations.
- Emit "enemyDamage" (integer), "threatStage": true, or "combatEnd": true as appropriate.`);
  }

  if (socialDuel?.active) {
    sections.push(`[ACTIVE SOCIAL DUEL]
- Opponent: ${socialDuel.opponent} (${socialDuel.practice}) | Exchange ${socialDuel.exchange}/${socialDuel.maxExchanges} | Resolve: Hero ${socialDuel.playerResolve}/${socialDuel.playerMaxResolve} vs Rival ${socialDuel.npcResolve}/${socialDuel.npcMaxResolve}.
- Stakes: Hero seeks "${socialDuel.playerStatement}"; Rival presses "${socialDuel.opponentStatement}".`);
  }

  sections.push(`[LIVE CHARACTER STATE]
- Hero: ${character?.name || 'Wanderer'}${character?.form ? ` | Form: ${character.form}${character.formDescription ? ` (${character.formDescription})` : ''}` : ''}${(character?.formTags || []).length ? ` [${character.formTags.join(', ')}]` : ''}
- Lv ${state.level || 1} | HP ${character?.hp ?? 10}/${character?.maxHp ?? 10} | AC ${armorClass} (${armorType}${shield ? '+shield' : ''}) | Prof +${proficiencyBonus} | HD ${hitDiceCurrent}/${hitDiceMax} d${getHitDie(character?.class || 'Warrior')}${exhaustion > 0 ? ` | Exh ${exhaustion}` : ''}
- STR ${s.str || 10} DEX ${s.dex || 10} CON ${s.con || 10} INT ${s.int || 10} WIS ${s.wis || 10} CHA ${s.cha || 10}
- ${currencyName}: ${resources.gold || 0}, cr: ${state.credits || 0}, rations: ${resources.rations || 0}, torches: ${resources.torches || 0}${fate ? ` | Spark ${fate.spark ?? 1}/3 · Dread ${fate.dread ?? 0}/5` : ''}${strain ? ` | Strain B${strain.body}/M${strain.mind}/H${strain.hex}/S${strain.standing}` : ''}${corruption && (corruption.level > 0 || corruption.churchNotoriety > 0) ? ` | Corruption ${corruption.level}/10 · Church ${corruption.churchNotoriety}/10` : ''}
- Equipped: ${equippedList.join(', ') || 'none'}${mainhandMastery ? ` | Mastery: ${mainhandMastery.name}` : ''} | Pack: ${packList.join(', ') || 'empty'}
- Skills: ${(skillProficiencies || []).join(', ') || 'none'}${skillExpertise.length ? ` | Exp: ${skillExpertise.join(', ')}` : ''} | Saves: ${(saveProficiencies || []).join(', ') || 'none'}${featList.length ? ` | Feats: ${featList.join(', ')}` : ''}
- Day ${day} | Location: ${currentLocation} | Time: ${timeOfDay} | Weather: ${weather} | Turn: ${turn}
${activeQuests.length ? `- Active Quests: ${activeQuests.join('; ')}` : ''}${offersLine ? `\n- Offers: ${offersLine}` : ''}
${conditions.length ? `- Conditions: ${conditions.map(c => `${c.name}(${c.duration}t)`).join(', ')}` : ''}
${companions.length ? `- Companions: ${companions.map(c => `${c.name}${c.species || c.coat ? ` [${[c.species, c.coat].filter(Boolean).join(', ')}]` : ''}(bond:${c.bond || 0})`).join(', ')}` : ''}
${recentRolls.length ? `- Recent rolls: ${recentRolls.join(' | ')}.` : ''}
${hasSpells ? `- Spells prepared: ${(knownSpells || []).filter(sp => sp.prepared).map(sp => sp.name).join(', ') || 'none'}${concentrating ? ` | Concentrating: ${concentrating}` : ''}.` : ''}
${magic.lines.length ? `- Active magic: ${magic.lines.join('; ')}.` : ''}
${curseLines.length ? `- Active curses: ${curseLines.join('; ')}.` : ''}
${(buffs || []).length ? `- Buffs: ${buffs.map(b => b.name).join(', ')}.` : ''}
${morphSummary ? `- Transformation Build (${morphSummary.treeName} Stg ${morphSummary.stage}/${morphSummary.maxStage}): Boon [${morphSummary.boon}] | Flaw [${morphSummary.flaw}]` : ''}
${sigTraits.length ? `- Signature Traits: ${sigTraits.map(t => `${t.label}(${t.value})`).join(', ')}.` : ''}
${(state.epiphanies || []).length ? `- Stabilized Traits: ${state.epiphanies.map(e => e.name).join(', ')}.` : ''}
${callings.length ? `- Narrative Callings: ${callings.map(c => `${c.title} (${c.lens})`).join(' | ')}` : ''}
${activeVows.length ? `- Sworn Vows: ${activeVows.join('; ')}.` : ''}
${refusals.length ? `- Standing NPC Refusals (do NOT yield without new leverage): ${refusals.join('; ')}.` : ''}
${voiceLines.length ? `- NPC Voices (preserve speech cadence): ${voiceLines.join(' | ')}.` : ''}
${canonRules.length ? `- Established World Canon: ${canonRules.join(' | ')}.` : ''}
${grudges.length ? `- Rival Grudges: ${grudges.join(' | ')}.` : ''}`);

  const repBlock = buildReputationPromptBlock(state);
  if (repBlock) sections.push(repBlock);

  sections.push(`[WORLD STATE]
${worldState || 'Beginning of the journey.'}${arcLine ? `\n${arcLine}` : ''}
${canonMemory ? `\n[CANON & MEMORY]\n${canonMemory}` : ''}`);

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
