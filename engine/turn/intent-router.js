// Sub-1ms Three-Lane Intent Router: cleanly separates OOC queries, IC Dialogue Sub-Loops,
// and world-mutating Mechanical Actions with deterministic syntax fast-path + exemplar cosine similarity.

const OOC_SYNTAX_RE = /^(?:\/(?:info|help|stats|sheet|spells|inventory|inv|map|quests|codex|rules|ooc|raw|ask|oracle)\b|\(\s*ooc\s*:|\(\(|\[\s*ooc\b)/i;
const OOC_QUERY_RE = /^(?:what(?:'s| is| are) my (?:hp|ac|armor class|gold|credits|spell slots?|stats?|level|xp|inventory|equipment|quests?|status|conditions?)|how (?:does|do) (?:[a-z ]+ )?(?:work|rules?|mastery|saving throws?|advantage|disadvantage|zones?) (?:work)?\??|show (?:me )?my (?:sheet|stats|inventory|spells|quests|clocks))/i;
const OOC_STEER_RE = /^(?:\(\s*ooc\s*:|\(\(|ooc\s*:|director\s*:|pacing\s*:)/i;

const QUOTED_SPEECH_RE = /^["“].+["”][.!?]*$/;
const MENTION_NPC_RE = /^@([A-Za-z][A-Za-z0-9_' -]{1,36})(?:\s+|[:,]\s*)(.+)$/;

const ESCALATION_CONTRACT_RE = /\b(?:deal\b|i(?:'ll| will) take (?:the )?(?:\d+|job|contract|offer)|i accept (?:the )?(?:job|contract|offer|terms)|sign (?:the )?(?:contract|ledger)|count me in)\b/i;
const ESCALATION_PERSUADE_RE = /\b(?:i lie|deceive|bluff|intimidate|threaten|bribe|persuade|convince|blackmail|extort|pickpocket|steal|slip .+ into)\b/i;
const ESCALATION_TRANSFER_RE = /\b(?:hand over|give (?:him|her|them)|pay (?:him|her|them|\d+)|toss (?:him|her|them) (?:the|a|\d+)|slide .+ across the)\b/i;
const ESCALATION_BETRAY_RE = /\b(?:betray|stab|punch|slap|draw my (?:blade|sword|weapon)|attack|curse you|liar|traitor|spill your blood)\b/i;

const COMBAT_CAST_RE = /\b(?:attack|strike|slash|shoot|fire|cast|stab|kick|shove|push|grapple|disarm|dodge|flee|retreat|ignite|shock|smite|cleave|topple)\b/i;
const WORLD_ACTION_RE = /\b(?:travel|walk to|head to|go (?:north|south|east|west|to)|open|unlock|pry|climb|jump|search|loot|take|pick up|equip|unequip|drink|eat|rest|camp|sleep|craft|forge|buy|sell|sneak|hide|inspect|examine|read)\b/i;

const EXEMPLARS = {
  OOC_SHEET_QUERY: ['what is my hp', 'what is my ac', 'how many spell slots do i have', 'check my inventory gold stats', 'explain weapon mastery rules'],
  OOC_STEER_DIRECTOR: ['ooc slow down pacing', 'ooc keep scene calm', 'ooc retry with more detail', 'meta note keep tone grounded'],
  IC_CONVERSATION: ['hello how are you', 'tell me about the harbor', 'what did you see last night', 'nice weather for a drink', 'i smile and chat with her'],
  ACTION_EXPLORE_SKILL: ['search the warehouse crates', 'pick the lock on the chest', 'climb to the crane platform', 'travel to vespera port', 'inspect the brass seal'],
  ACTION_COMBAT_CAST: ['attack the raider with my sword', 'cast fireball at the dock', 'shove the guard into the oil', 'flee through the alley'],
};

function tokenize(text = '') {
  return String(text || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length >= 2);
}

function cosineSim(tokensA, tokensB) {
  if (!tokensA.length || !tokensB.length) return 0;
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let overlap = 0;
  for (const t of setA) if (setB.has(t)) overlap += 1;
  return overlap / Math.sqrt(setA.size * setB.size);
}

function findPresentNpc(raw = '', state = {}) {
  const lower = String(raw || '').toLowerCase();
  const npcs = [
    ...Object.keys(state.npcMemory || {}),
    ...(state.codex?.npcs || []).map(n => n?.name).filter(Boolean),
  ];
  const unique = [...new Set(npcs)];
  for (const name of unique) {
    if (name.length >= 3 && lower.includes(name.toLowerCase())) return name;
  }
  return null;
}

export function detectDialogueEscalation(rawInput = '', targetNpc = null, state = {}) {
  const text = String(rawInput || '').trim();
  if (!text) return null;
  if (ESCALATION_BETRAY_RE.test(text)) return { kind: 'conflict_or_hostility', reason: 'Hostile or betrayal escalation during dialogue' };
  if (ESCALATION_CONTRACT_RE.test(text)) return { kind: 'contract_commitment', reason: 'Explicit contract or job commitment during dialogue' };
  if (ESCALATION_PERSUADE_RE.test(text)) return { kind: 'active_social_check', reason: 'Active persuasion, deception, or intimidation check' };
  if (ESCALATION_TRANSFER_RE.test(text)) return { kind: 'item_or_gold_transfer', reason: 'Concrete item or currency transfer' };
  const personality = targetNpc ? state?.npcPersonalities?.[targetNpc] : null;
  if (personality?.conflictActive && /\b(?:insult|mock|spit|refuse to pay|walk out)\b/i.test(text)) {
    return { kind: 'conflict_active_breach', reason: `${targetNpc} is in active conflict` };
  }
  return null;
}

export function classifyThreeLaneIntent(rawInput = '', state = {}, { laneOverride = 'auto' } = {}) {
  const text = String(rawInput || '').trim();
  if (!text) return { lane: 'OOC', subRoute: 'OOC_EMPTY', confidence: 1, targetNpc: null, escalation: null, reason: 'empty' };

  const override = String(laneOverride || 'auto').toLowerCase();
  if (override === 'ooc') return { lane: 'OOC', subRoute: 'OOC_OVERRIDE', confidence: 1, targetNpc: null, escalation: null, reason: 'manual_override' };
  if (override === 'act') return { lane: 'ACTION', subRoute: 'ACTION_OVERRIDE', confidence: 1, targetNpc: findPresentNpc(text, state), escalation: null, reason: 'manual_override' };

  // 1. Deterministic Syntax Fast-Path (< 1 ms)
  if (OOC_SYNTAX_RE.test(text) || OOC_STEER_RE.test(text) || OOC_QUERY_RE.test(text)) {
    const subRoute = OOC_STEER_RE.test(text) ? 'OOC_STEER_DIRECTOR' : 'OOC_SHEET_QUERY';
    return { lane: 'OOC', subRoute, confidence: 0.99, targetNpc: null, escalation: null, reason: 'syntax_fast_path' };
  }

  const inCombat = Boolean(state?.combat?.active);
  const mentionMatch = text.match(MENTION_NPC_RE);
  const targetNpc = mentionMatch ? mentionMatch[1].trim() : findPresentNpc(text, state);
  const escalation = detectDialogueEscalation(text, targetNpc, state);

  if (override === 'chat') {
    if (escalation || inCombat) {
      return { lane: 'ACTION', subRoute: 'ACTION_ESCALATED', confidence: 0.95, targetNpc, escalation, reason: inCombat ? 'combat_active' : 'dialogue_escalation' };
    }
    return { lane: 'IC_DIALOGUE', subRoute: 'IC_CONVERSATION', confidence: 1, targetNpc, escalation: null, reason: 'manual_override' };
  }

  if (!inCombat && (mentionMatch || QUOTED_SPEECH_RE.test(text) || (!escalation && /^(?:hello|hi|hey|greetings|good morning|good afternoon|good evening|thanks)\b/i.test(text)))) {
    if (escalation) {
      return { lane: 'ACTION', subRoute: 'ACTION_ESCALATED', confidence: 0.95, targetNpc, escalation, reason: 'dialogue_escalation' };
    }
    return { lane: 'IC_DIALOGUE', subRoute: 'IC_CONVERSATION', confidence: 0.95, targetNpc, escalation: null, reason: mentionMatch ? 'npc_mention' : 'quoted_or_greeting' };
  }

  if (inCombat || COMBAT_CAST_RE.test(text)) {
    return { lane: 'ACTION', subRoute: 'ACTION_COMBAT_CAST', confidence: 0.92, targetNpc, escalation, reason: 'combat_or_cast' };
  }

  if (WORLD_ACTION_RE.test(text)) {
    return { lane: 'ACTION', subRoute: 'ACTION_EXPLORE_SKILL', confidence: 0.88, targetNpc, escalation, reason: 'world_action_verb' };
  }

  // 2. Lightweight Exemplar Cosine-Similarity Semantic Classifier
  const toks = tokenize(text);
  let bestRoute = 'ACTION_EXPLORE_SKILL';
  let bestScore = 0;
  for (const [route, phrases] of Object.entries(EXEMPLARS)) {
    for (const phrase of phrases) {
      const score = cosineSim(toks, tokenize(phrase));
      if (score > bestScore) {
        bestScore = score;
        bestRoute = route;
      }
    }
  }

  if (bestScore >= 0.45) {
    if (bestRoute.startsWith('OOC_')) {
      return { lane: 'OOC', subRoute: bestRoute, confidence: Number(bestScore.toFixed(2)), targetNpc: null, escalation: null, reason: 'semantic_match' };
    }
    if (bestRoute === 'IC_CONVERSATION' && !escalation && (targetNpc || /^(?:hello|hi|hey|greetings|thanks|good morning|good evening)\b/i.test(text))) {
      return { lane: 'IC_DIALOGUE', subRoute: bestRoute, confidence: Number(bestScore.toFixed(2)), targetNpc, escalation: null, reason: 'semantic_match' };
    }
  }

  // Ambiguous fallback -> Mechanical Action Lane
  return { lane: 'ACTION', subRoute: 'ACTION_EXPLORE_SKILL', confidence: Number(bestScore.toFixed(2)), targetNpc, escalation, reason: 'default_action' };
}
