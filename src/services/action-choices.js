import { inferCheck } from './dice-engine';
import { SKILLS, getSkillModifier } from './character-systems';
import { getConnectedLocations } from './world-graph';
import { curseForCheck } from './curses';
import { getTransformationSkillBonus } from './transformations';
import { buildActionSpec } from './action-spec';

export function getChoiceOddsLabel(choice, state = {}) {
  const rawCheck = String(choice?.check || '').toLowerCase().replace(/\s+/g, '_');
  if (!rawCheck) return '';
  const stats = state.character?.stats || {};
  const prof = state.proficiencyBonus || 2;
  const skillProfs = state.skillProficiencies || [];
  const expertise = state.skillExpertise || [];
  let bonus = null;
  if (SKILLS[rawCheck]) {
    bonus = getSkillModifier(rawCheck, stats, prof, skillProfs, expertise) + getTransformationSkillBonus(state.character, rawCheck);
  } else if (rawCheck === 'attack' || rawCheck === 'athletics') {
    bonus = Math.floor(((stats.str || 10) - 10) / 2) + prof + getTransformationSkillBonus(state.character, 'athletics');
  } else if (rawCheck === 'flee' || rawCheck === 'acrobatics') {
    bonus = Math.floor(((stats.dex || 10) - 10) / 2) + getTransformationSkillBonus(state.character, 'acrobatics');
  } else if (rawCheck === 'defense') {
    bonus = Math.floor(((stats.con || 10) - 10) / 2);
  }
  const cursed = Boolean(curseForCheck(state, rawCheck));
  const label = rawCheck.replace(/_/g, ' ');
  if (bonus === null) return cursed ? `${label} · Disadv` : label;
  const sign = bonus >= 0 ? `+${bonus}` : `${bonus}`;
  return `${label} ${sign}${cursed ? ' · Disadv' : ''}`;
}

const CHECK_ICONS = {
  attack: '⚔',
  defense: '🛡',
  flee: '🏃',
  insight: '👁',
  perception: '👀',
  investigation: '🔎',
  persuasion: '💬',
  deception: '🎭',
  intimidation: '😠',
  stealth: '👣',
  athletics: '💪',
  acrobatics: '🤸',
  sleight_of_hand: '🪄',
  arcana: '✨',
  history: '📜',
  nature: '🌿',
  religion: '⛪',
  medicine: '🧪',
  survival: '🧭',
  animal_handling: '🐾',
  performance: '🎻',
  exploration: '🧭',
  social: '👂',
};

const STOPWORDS = new Set([
  'the', 'a', 'an', 'to', 'of', 'for', 'in', 'on', 'at', 'by', 'with', 'from',
  'into', 'onto', 'about', 'around', 'toward', 'towards', 'through', 'over',
  'under', 'near', 'your', 'you', 'their', 'his', 'her', 'its', 'this', 'that',
  'more', 'again', 'closer', 'closely', 'carefully', 'quietly', 'before',
  'while', 'and', 'or', 'what', 'who', 'where', 'how', 'is', 'are', 'was',
]);

const STALLING_PATTERNS = [
  /^(?:look|peer|gaze|stare)\s+(?:around|again|closer|more closely|at\s+(?:the|your)\s+(?:scene|surroundings|area))\b/i,
  /^(?:study|read|observe)\s+(?:the\s+)?(?:signs|area|scene|room|surroundings|land|nearest\s+person(?:['’]s)?\s+intent)\b/i,
  /^study\s+(?:how|what|the\s+way)\b/i,
  /^(?:wait|pause|hesitate|linger|rest here|stay put|do nothing|stand still|keep\s+(?:a\s+)?watch|take\s+stock)\b/i,
  /^(?:watch\s+and\s+wait|watch\s+for\s+a\s+moment|wait\s+and\s+see)\b/i,
  /^(?:reconsider|ponder|think about|reflect on|consider\s+(?:your\s+)?options)\b/i,
  /^(?:move\s+(?:carefully|quietly)|stand\s+(?:still|there)|stay\s+(?:put|here))\b/i,
  /^(?:ask\s+(?:around|a\s+direct\s+question|a\s+question)|listen\s+(?:at|for)|search\s+for\s+something\s+out\s+of\s+place|sense\s+for\s+a\s+magical\s+trace|see\s+what\s+happens)\b/i,
  /^(?:continue|proceed|go on)\b/i,
];

// Forward-only fallback actions organized across distinct story vectors
// (commit/push, uncover/leverage, move/shift) so choices never loop in place.
const FORWARD_CHOICES = [
  { icon: '⚔', label: 'Force the issue head-on', command: 'step forward and confront the immediate threat directly', check: 'intimidation' },
  { icon: '🔎', label: 'Seize the clearest clue', command: 'search the focal point of the scene for a decisive clue', check: 'investigation' },
  { icon: '🧭', label: 'Push onward to new ground', command: 'leave this spot behind and push onward down the main route', check: 'survival' },
  { icon: '👣', label: 'Flank past the obvious path', command: 'slip past the main line to reach what lies beyond', check: 'stealth' },
  { icon: '💬', label: 'Strike a bold bargain', command: 'make a direct offer to turn the situation in your favor', check: 'persuasion' },
  { icon: '✨', label: 'Probe the hidden magic', command: 'test the scene for active magic or hidden wards', check: 'arcana' },
  { icon: '💪', label: 'Break through the obstacle', command: 'use brute strength to force a new way forward', check: 'athletics' },
  { icon: '👁', label: 'Call out the hidden motive', command: 'read the true stakes and press whoever is holding back', check: 'insight' },
];

const KEYWORD_CHOICES = [
  {
    pattern: /\b(door|gate|threshold|entrance|archway|passage)\b/i,
    choices: [
      { icon: '🚪', label: 'Breach the threshold and advance', command: 'push open the threshold and step into what lies beyond', check: 'athletics' },
      { icon: '🪄', label: 'Pick or bypass the lock', command: 'work the latch or lock to slip through cleanly', check: 'sleight_of_hand' },
      { icon: '👣', label: 'Take the side passage inside', command: 'circle around for a side entrance past the threshold', check: 'stealth' },
    ],
  },
  {
    pattern: /\b(blood|body|corpse|dead|wounded|murder)\b/i,
    choices: [
      { icon: '🔎', label: 'Claim the killer’s trail or token', command: 'search the body for a token or clue pointing to who did this', check: 'investigation' },
      { icon: '🧭', label: 'Track where the assailant fled', command: 'follow the freshest trail leading away from the body', check: 'survival' },
      { icon: '🧪', label: 'Stabilize or inspect the wounds', command: 'treat the wounded or determine how recently this happened', check: 'medicine' },
    ],
  },
  {
    pattern: /\b(voice|whisper|sing|song|chant|call(?:s|ed)?)\b/i,
    choices: [
      { icon: '🧭', label: 'Track the voice to its source', command: 'advance toward the source of the sound without hesitating', check: 'perception' },
      { icon: '💬', label: 'Challenge the speaker openly', command: 'call back to the voice and demand they show themselves', check: 'persuasion' },
      { icon: '👣', label: 'Ambush the speaker from cover', command: 'circle behind the sound to cut off whoever is speaking', check: 'stealth' },
    ],
  },
  {
    pattern: /\b(track|tracks|trail|footprint|footprints|path|road)\b/i,
    choices: [
      { icon: '🧭', label: 'Follow the trail to its end', command: 'follow the tracks onward to wherever they lead', check: 'survival' },
      { icon: '🔎', label: 'Read who left the trail', command: 'examine the stride and gear marks to identify your quarry', check: 'investigation' },
      { icon: '👣', label: 'Scout ahead off the main trail', command: 'shadow the trail from cover to spot what waits ahead', check: 'stealth' },
    ],
  },
  {
    pattern: /\b(chest|box|crate|drawer|satchel|bag|lockbox|vault)\b/i,
    choices: [
      { icon: '🔎', label: 'Check the seal for traps first', command: 'inspect the container for hidden catches before opening it', check: 'investigation' },
      { icon: '🪄', label: 'Crack the lock swiftly', command: 'pick the lock and claim what is inside', check: 'sleight_of_hand' },
      { icon: '💪', label: 'Smash the lock open', command: 'break the lock open by force and take the contents', check: 'athletics' },
    ],
  },
  {
    pattern: /\b(fire|flame|torch|lantern|light|glow|beacon)\b/i,
    choices: [
      { icon: '🔥', label: 'Carry the light deeper forward', command: 'seize the light and press forward into the dark ahead', check: 'survival' },
      { icon: '👀', label: 'Spot what moves beyond the glow', command: 'scan the edge of the light for movement or an ambush', check: 'perception' },
      { icon: '✨', label: 'Tap or disrupt the magic glow', command: 'test the unnatural light to uncover or bend its magic', check: 'arcana' },
    ],
  },
  {
    pattern: /\b(water|river|stream|lake|sea|rain|flood|shore|bank|dock|pier)\b/i,
    choices: [
      { icon: '🧭', label: 'Follow the shore to the next landing', command: 'head along the water toward the next landing or shelter', check: 'survival' },
      { icon: '🔎', label: 'Search the water’s edge for cargo', command: 'check the bank for washed-up gear, moorings, or signs', check: 'investigation' },
      { icon: '💪', label: 'Ford or swim across now', command: 'cross the water directly to reach the far side', check: 'athletics' },
    ],
  },
  {
    pattern: /\b(book|tome|letter|note|scroll|inscription|rune|symbol|ledger)\b/i,
    choices: [
      { icon: '📜', label: 'Decode the key names and dates', command: 'read the writing for names, places, or hidden debts', check: 'history' },
      { icon: '✨', label: 'Trigger or dispel the rune', command: 'probe the inscription’s magic to unlock or neutralize it', check: 'arcana' },
      { icon: '👁', label: 'Expose the writer’s real motive', command: 'deduce who wrote this and what trap or bargain it hides', check: 'insight' },
    ],
  },
  {
    pattern: /\b(bathhouse|hot spring|pool|pillow|kiss|embrace|flirt|tease|heat|scent|bedchamber|massage|alcove|sensual|undress)\b/i,
    choices: [
      { icon: '💬', label: 'Lean into the chemistry', command: 'step close, match their playful warmth, and escalate the intimacy', check: 'persuasion' },
      { icon: '🎭', label: 'Tease and test their limits', command: 'let your tail brush against them and turn the flirting into a bold dare', check: 'performance' },
      { icon: '👁', label: 'Read the hidden tension', command: 'catch the subtle shift in their breathing and uncover what they truly crave', check: 'insight' },
    ],
  },
  {
    pattern: /\b(transform|hex|fur|muzzle|claws|scales|wings|shift|changeling|balm|elixir|feral)\b/i,
    choices: [
      { icon: '🐾', label: 'Embrace the shifting form', command: 'let the transformation surge freely through your body and test your new senses', check: 'survival' },
      { icon: '✨', label: 'Channel the hex’s magic', command: 'weave the shifting arcane energy toward an advantage in the scene', check: 'arcana' },
      { icon: '💪', label: 'Harness beastly instincts', command: 'use your claws, fangs, or heightened reflexes to command the moment', check: 'athletics' },
    ],
  },
];

const normalize = (value, max = 90) => String(value || '')
  .replace(/\s+/g, ' ')
  .replace(/^[\s"'`]+|[\s"'`]+$/g, '')
  .trim()
  .slice(0, max);

const keyFor = (value) => normalize(value, 180).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function stemToken(token) {
  if (token.length <= 4) return token;
  return token
    .replace(/(?:ing|ed|es|ly)$/i, '')
    .replace(/s$/i, '');
}

function contentTokens(text) {
  const words = keyFor(text).split(' ').filter(Boolean);
  const tokens = new Set();
  for (const w of words) {
    if (STOPWORDS.has(w) || w.length < 3) continue;
    tokens.add(stemToken(w));
  }
  return tokens;
}

export function isStallingChoice(text) {
  const clean = normalize(text, 160);
  if (!clean) return true;
  return STALLING_PATTERNS.some(re => re.test(clean));
}

export function isNearDuplicateChoice(a, b) {
  const keyA = keyFor(a);
  const keyB = keyFor(b);
  if (!keyA || !keyB) return false;
  if (keyA === keyB) return true;
  const tokA = contentTokens(keyA);
  const tokB = contentTokens(keyB);
  if (tokA.size === 0 || tokB.size === 0) return false;
  let shared = 0;
  for (const t of tokA) {
    if (tokB.has(t)) shared++;
  }
  const minSize = Math.min(tokA.size, tokB.size);
  const jaccard = shared / (tokA.size + tokB.size - shared);
  // Treat two commands with >= 2 shared core tokens covering >= 65% of the shorter
  // command (or overall Jaccard >= 0.55) as circling the same action.
  return jaccard >= 0.55 || (shared >= 2 && shared / minSize >= 0.65);
}

function normalizeCheck(value, command) {
  const explicit = normalize(value, 32).toLowerCase().replace(/\s+/g, '_');
  if (explicit === 'none' || explicit === 'free') return 'free';
  if (explicit) return explicit;
  return inferCheck(command)?.skill || '';
}

function iconFor(check, fallback = '•') {
  return CHECK_ICONS[check] || fallback;
}

function pushCandidate(target, candidate, seenChecks) {
  if (!candidate?.label || !candidate?.command) return;
  const check = normalizeCheck(candidate.check, candidate.command);
  if (check && seenChecks.has(check)) return;
  target.push({
    icon: candidate.icon || iconFor(check),
    label: normalize(candidate.label, 72),
    command: normalize(candidate.command, 160),
    check,
  });
  if (check) seenChecks.add(check);
}

function textOf(state, narrative) {
  const provided = normalize(narrative, 4000);
  if (provided) return provided;
  const last = [...(state.history || [])].reverse().find(entry => entry?.type === 'narration');
  return normalize(last?.text, 4000);
}

function recentActionStrings(state = {}) {
  return (state.history || [])
    .filter(entry => entry?.type === 'action' && entry?.text)
    .slice(-5)
    .map(entry => String(entry.text).replace(/\s*\[d20:\s*\d+\]\s*$/i, '').trim())
    .filter(Boolean);
}

function forbiddenTextPool(state = {}, extra = []) {
  const pool = [];
  for (const choice of (state.actionChoices || [])) {
    if (choice?.command) pool.push(choice.command);
    if (choice?.label) pool.push(choice.label);
  }
  for (const prev of (state.recentChoiceHistory || []).slice(-10)) {
    if (typeof prev === 'string') pool.push(prev);
    else {
      if (prev?.command) pool.push(prev.command);
      if (prev?.label) pool.push(prev.label);
    }
  }
  for (const act of recentActionStrings(state)) {
    pool.push(act);
  }
  for (const item of extra) {
    if (typeof item === 'string') pool.push(item);
    else {
      if (item?.command) pool.push(item.command);
      if (item?.label) pool.push(item.label);
    }
  }
  return pool.filter(Boolean);
}

function matchesForbidden(candidate, pool) {
  const label = candidate?.label || '';
  const command = candidate?.command || '';
  if (!command) return true;
  return pool.some(prev => isNearDuplicateChoice(command, prev) || (label && isNearDuplicateChoice(label, prev)));
}

/**
 * Summarize story pacing and detect stagnation / repetition so the GM and
 * fallback engine always drive the narrative forward rather than circling.
 */
export function analyzeStoryMomentum(state = {}) {
  const history = state.history || [];
  const turn = state.turn || 0;
  const act = state.act || 1;
  const recentActions = recentActionStrings(state);
  const recentOffers = (state.recentChoiceHistory || [])
    .slice(-6)
    .map(c => (typeof c === 'string' ? c : (c?.label || c?.command || '')))
    .filter(Boolean);

  // Detect repetition in recent player actions or lack of recent forward system events
  let repeatCount = 0;
  for (let i = 1; i < recentActions.length; i++) {
    if (isNearDuplicateChoice(recentActions[i], recentActions[i - 1])) repeatCount++;
  }

  const tail = history.slice(-8);
  const hasProgressMarker = tail.some(e =>
    e?.type === 'system' && /^(?:Found:|Victory!|Acquired:|Progress complete|Past choice echoes|Chronicle shift|You travel|Goal completed)/i.test(e.text || '')
  );
  const recentNarrations = tail.filter(e => e?.type === 'narration').length;
  const idleStreak = hasProgressMarker ? 0 : Math.max(0, recentNarrations - 1);
  const stagnationTurns = Math.max(repeatCount * 2, idleStreak);

  const milestones = state.campaignArc?.milestones?.length || 0;
  const tension = state.campaignArc?.tension || 0;
  let suggestedAct = act;
  if (act === 1 && (milestones >= 2 || turn >= 12)) suggestedAct = 2;
  else if (act === 2 && (milestones >= 4 || tension >= 7 || turn >= 26)) suggestedAct = 3;

  const activeQuest = (state.quests?.active || [])[0];
  const activeGoal = (state.playerGoals || []).find(g => g.status === 'active');
  const seed = state.story?.seed || {};
  const activeLead = activeQuest?.title
    || activeGoal?.title
    || state.storyShift?.text
    || (seed.villain ? `confronting ${seed.villain}` : '')
    || (seed.artifact ? `uncovering ${seed.artifact}` : '');

  const forbidden = [];
  const seen = new Set();
  for (const text of [
    ...recentActions.slice(-4),
    ...(state.actionChoices || []).map(c => c?.label).filter(Boolean),
    ...recentOffers.slice(-6),
  ]) {
    const k = keyFor(text);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    forbidden.push(normalize(text, 72));
  }

  return {
    stagnationTurns,
    stalled: stagnationTurns >= 2,
    recentActions,
    forbidden: forbidden.slice(0, 9),
    activeLead,
    missingMainQuest: turn >= 2 && (state.quests?.active || []).length === 0,
    suggestedAct,
    actTransitionDue: suggestedAct > act,
  };
}

function contextCandidates(state, narrative) {
  const text = textOf(state, narrative);
  const lower = text.toLowerCase();
  const location = normalize(state.currentLocation, 80);
  const candidates = [];
  const checks = new Set();
  const add = (candidate) => pushCandidate(candidates, candidate, checks);

  const hpPct = (state.character?.hp || 0) / Math.max(1, state.character?.maxHp || 1);
  if (hpPct <= 0.3) {
    add({ icon: '🧪', label: 'Find a healing draught', command: 'search urgently for a healing draught or aid', check: 'medicine' });
    add({ icon: '🏕', label: 'Break off and reach cover', command: 'pull back to defensible cover to tend your wounds', check: 'survival' });
    add({ icon: '🚪', label: 'Slip away before this worsens', command: 'slip out of danger before the threat closes in', check: 'stealth' });
  }

  if (state.sceneType === 'combat' || state.combat?.active) {
    const enemy = (state.combat?.enemies || []).find(e => !e.defeated && e.hp > 0);
    const enemyName = enemy?.name || 'the foe';
    const trait = state.combat?.threatTrait;
    if (trait?.formTarget && (state.combat?.threatStage || 0) > 0) {
      add({ icon: '🐾', label: `Lean into the ${trait.formTarget} instincts`, command: `embrace the shifting ${trait.formTarget} instincts to outmaneuver ${enemyName}`, check: 'acrobatics' });
      add({ icon: '🎭', label: `Turn ${enemyName}’s hex into a gamble`, command: `play along with ${enemyName}’s ${trait.name} to catch them off guard or force a deal`, check: 'deception' });
      add({ icon: '⚔', label: `Strike ${enemyName}’s focus directly`, command: `strike hard at ${enemyName} to disrupt their ${trait.name}`, check: 'athletics' });
    } else if (trait) {
      add({ icon: '⚔', label: `Disrupt ${enemyName}’s ${trait.name}`, command: `charge in and disrupt ${enemyName} before their ${trait.name} locks in`, check: 'athletics' });
      add({ icon: '💬', label: `Parley or bluff ${enemyName}`, command: `talk fast and strike a risky bargain or bluff with ${enemyName}`, check: 'persuasion' });
      add({ icon: '✨', label: `Turn the terrain or hex against them`, command: `exploit the environment or twist ${enemyName}’s own trick back on them`, check: 'arcana' });
    } else {
      add({ icon: '⚔', label: `Strike ${enemyName} decisively`, command: `strike ${enemyName} with everything you have`, check: 'attack' });
      add({ icon: '🎭', label: `Outwit or bargain with ${enemyName}`, command: `feint, bluff, or turn the tables on ${enemyName}`, check: 'deception' });
      add({ icon: '🤸', label: `Use the terrain to break free`, command: `leap over cover and flip the positioning against ${enemyName}`, check: 'acrobatics' });
    }
  }

  const nearbyNodes = getConnectedLocations(state.worldGraph, location)
    .map(name => state.worldGraph?.nodes?.[name])
    .filter(n => n && n.status !== 'unseen');
  if (nearbyNodes.length > 0 && state.sceneType !== 'combat' && !state.combat?.active) {
    const dest = nearbyNodes[0];
    add({
      icon: dest.environment === 'scifi' ? '⚡' : dest.environment === 'cave' ? '🕳' : '🧭',
      label: `Set out for ${dest.name}`,
      command: `travel to ${dest.name}`,
      check: 'survival',
    });
  }

  const npcs = (state.codex?.npcs || [])
    .filter(npc => npc?.name && lower.includes(String(npc.name).toLowerCase()))
    .slice(0, 2);
  for (const npc of npcs) {
    add({ icon: '👁', label: `Confront ${npc.name} about their motive`, command: `confront ${npc.name} about what they are hiding`, check: 'insight' });
    add({ icon: '💬', label: `Demand ${npc.name}’s next lead`, command: `press ${npc.name} for a concrete lead or bargain`, check: 'persuasion' });
    add({ icon: '👀', label: `Tail or watch ${npc.name}’s next move`, command: `shadow ${npc.name} to see where they go or what they signal`, check: 'perception' });
  }

  if (state.storyShift?.text) {
    add({ icon: '🧵', label: 'Follow the new chronicle lead', command: 'follow the new thread and act on what just changed', check: 'investigation' });
    add({ icon: '🛡', label: 'Secure your position now', command: 'rally and defend what matters before the fallout hits', check: 'defense' });
    add({ icon: '🧭', label: 'Cut losses and push elsewhere', command: 'cut your losses and move toward safer or higher ground', check: 'survival' });
  }

  const quest = (state.quests?.active || [])[0];
  if (quest?.title) {
    add({ icon: '🎯', label: `Advance “${quest.title}”`, command: `push forward on the quest ${quest.title}`, check: 'investigation' });
  }

  const seed = state.story?.seed || {};
  if (seed.artifact) {
    add({ icon: '✨', label: `Seek ${seed.artifact}`, command: `follow any sign pointing toward ${seed.artifact}`, check: 'arcana' });
  }
  if (seed.faction) {
    add({ icon: '🏴', label: `Seek out ${seed.faction}`, command: `track down a contact from ${seed.faction}`, check: 'persuasion' });
  }

  for (const group of KEYWORD_CHOICES) {
    if (!group.pattern.test(text)) continue;
    for (const choice of group.choices) add(choice);
  }

  const items = (state.inventory || [])
    .filter(item => item?.identified !== false && item?.name && lower.includes(String(item.name).toLowerCase()))
    .slice(0, 2);
  for (const item of items) {
    add({ icon: '🎒', label: `Use ${item.name} here`, command: `put ${item.name} to direct use on the scene`, check: 'investigation' });
  }

  if (/cave|dungeon|crypt|tomb|mine|underworld/i.test(location)) {
    add({ icon: '🔥', label: 'Push deeper into the next chamber', command: 'carry your light forward into the next chamber', check: 'survival' });
    add({ icon: '🧱', label: 'Open a hidden seam or shortcut', command: 'find and trigger a hidden seam or side tunnel', check: 'investigation' });
    add({ icon: '👣', label: 'Slip past into the deeper dark', command: 'move silently ahead into the deeper passage', check: 'stealth' });
  } else if (/town|city|market|tavern|temple|shop|square|port/i.test(location)) {
    add({ icon: '👂', label: 'Track down a fresh rumor lead', command: 'seek out an informant or rumor that opens a new lead', check: 'social' });
    add({ icon: '🪙', label: 'Head to the market or tavern', command: 'move to the nearest market stall or tavern for supplies and news', check: 'exploration' });
    add({ icon: '🚪', label: 'Leave the district for the road', command: 'head out toward the gates or the next district', check: 'survival' });
  }

  if (location && location !== 'Unknown') {
    add({ icon: '🧭', label: `Leave ${location} and push on`, command: `depart ${location} and press forward along the next route`, check: 'survival' });
    add({ icon: '👣', label: `Infiltrate past ${location}`, command: `slip past the main route around ${location} to advance`, check: 'stealth' });
  }

  if (/\b(choose|decide|hesitate|offer|bargain|deal)\b/i.test(lower)) {
    add({ icon: '💬', label: 'Seal the deal on your terms', command: 'set your terms and commit to the bargain', check: 'persuasion' });
    add({ icon: '👁', label: 'Call their bluff right now', command: 'expose what they really want and force their hand', check: 'insight' });
  }

  // Corruption intrusive shortcuts & disciplined counter-options when corruption >= 3
  const corruptionLevel = Number(state.corruption?.level) || 0;
  if (corruptionLevel >= 3) {
    add({ icon: '🩸', label: 'Give in to the feral pulse', command: 'let the corruption surge through your instincts to seize an immediate reckless edge', check: 'intimidation' });
    add({ icon: '🛡', label: 'Master the creeping hex', command: 'steady your breath and force the corruption back under calm discipline', check: 'insight' });
  }

  // Class Discovery Lens tailored fallback
  const cls = String(state.character?.class || '').toLowerCase();
  if (cls === 'mage' || cls === 'warlock') {
    add({ icon: '✨', label: 'Trace the hidden ley-seam', command: 'probe the scene for lingering arcane residue or pact wards', check: 'arcana' });
  } else if (cls === 'rogue') {
    add({ icon: '🪄', label: 'Spot the hidden dead-drop', command: 'check blind spots, loose latches, and smuggling marks nearby', check: 'sleight_of_hand' });
  } else if (cls === 'ranger') {
    add({ icon: '🐾', label: 'Read fresh scent & tracks', command: 'read the freshest footprints, broken twigs, and lingering scents', check: 'survival' });
  } else if (cls === 'cleric') {
    add({ icon: '⛪', label: 'Sense hexes or broken oaths', command: 'test the aura here for concealed curses, shrines, or false vows', check: 'religion' });
  }

  for (const choice of FORWARD_CHOICES) add(choice);
  return candidates;
}

export function fallbackActionChoices(state = {}, narrative = '', previous = state.actionChoices || []) {
  const pool = forbiddenTextPool(state, previous);
  const checks = new Set();
  const commands = new Set();
  const result = [];

  for (const candidate of contextCandidates(state, narrative)) {
    const commandKey = keyFor(candidate.command);
    if (!commandKey || commands.has(commandKey)) continue;
    if (isStallingChoice(candidate.command) || isStallingChoice(candidate.label)) continue;
    if (matchesForbidden(candidate, pool)) continue;
    if (candidate.check && checks.has(candidate.check)) continue;
    result.push(candidate);
    commands.add(commandKey);
    if (candidate.check) checks.add(candidate.check);
    if (result.length === 3) return result.map((c, idx) => buildActionSpec(c, state, idx));
  }

  for (const candidate of FORWARD_CHOICES) {
    const commandKey = keyFor(candidate.command);
    if (!commandKey || commands.has(commandKey)) continue;
    if (matchesForbidden(candidate, pool)) continue;
    const check = normalizeCheck(candidate.check, candidate.command);
    if (check && checks.has(check)) continue;
    result.push({ ...candidate, check });
    commands.add(commandKey);
    if (check) checks.add(check);
    if (result.length === 3) return result.map((c, idx) => buildActionSpec(c, state, idx));
  }

  const location = normalize(state.currentLocation, 50) || 'here';
  const emergency = [
    { icon: '🧭', label: `Move on from ${location}`, command: `leave ${location} and push into new territory`, check: 'survival_advance' },
    { icon: '⚔', label: 'Force the scene to a head', command: 'act decisively to force the current standoff into the open', check: 'intimidation_advance' },
    { icon: '🔎', label: 'Follow the strongest lead', command: 'commit to the strongest unanswered clue in front of you', check: 'investigation_advance' },
  ];
  for (const candidate of emergency) {
    if (result.length === 3) break;
    const check = candidate.check;
    if (checks.has(check)) continue;
    result.push(candidate);
    checks.add(check);
  }
  return result.slice(0, 3).map((c, idx) => buildActionSpec(c, state, idx));
}

export function buildActionChoices(raw, state = {}, narrative = '') {
  const pool = forbiddenTextPool(state);
  const seenCommands = new Set();
  const seenLabels = new Set();
  const seenChecks = new Set();
  const acceptedTexts = [];
  const choices = [];

  const items = Array.isArray(raw) ? raw : [];
  // A scripted exit can be the only way out of a scene. Repeated options
  // and two different uses of the same skill are intentional in guided play.
  if (state.guidedMode && items.length >= 3 && items.every(item => item?.label && item?.command)) {
    return items.slice(0, 3).map((item, index) => buildActionSpec(item, state, index));
  }
  for (const item of items) {
    const value = typeof item === 'string' ? { label: item, command: item } : item;
    const label = normalize(value?.label || value?.command, 72);
    const command = normalize(value?.command || value?.label, 160);
    if (!label || !command) continue;
    if (isStallingChoice(label) || isStallingChoice(command)) continue;
    const labelKey = keyFor(label);
    const commandKey = keyFor(command);
    if (seenCommands.has(commandKey) || seenLabels.has(labelKey)) continue;
    if (matchesForbidden({ label, command }, [...pool, ...acceptedTexts])) continue;
    const check = normalizeCheck(value?.check, command);
    if (check && seenChecks.has(check)) continue;
    choices.push(buildActionSpec({
      dc: value.dc,
      position: value.position,
      effect: value.effect,
      advantage: value.advantage,
      icon: normalize(value?.icon, 4) || iconFor(check),
      label,
      command,
      check,
    }, state, choices.length));
    seenCommands.add(commandKey);
    seenLabels.add(labelKey);
    acceptedTexts.push(command, label);
    if (check) seenChecks.add(check);
    if (choices.length === 3) return choices;
  }

  const fallback = fallbackActionChoices(state, narrative, [...(state.actionChoices || []), ...choices]);
  for (const choice of fallback) {
    const commandKey = keyFor(choice.command);
    const labelKey = keyFor(choice.label);
    if (seenCommands.has(commandKey) || seenLabels.has(labelKey)) continue;
    const check = choice.check || '';
    if (check && seenChecks.has(check)) continue;
    choices.push(buildActionSpec(choice, state, choices.length));
    seenCommands.add(commandKey);
    seenLabels.add(labelKey);
    if (check) seenChecks.add(check);
    if (choices.length === 3) break;
  }

  return choices.slice(0, 3);
}
