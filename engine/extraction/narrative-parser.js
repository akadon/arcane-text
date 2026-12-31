// Smart narrative text parser for auto-sync inventory, NPC detection, location detection
// Detects natural language references to items, NPCs, locations, and transformation forms

import { TRANSFORMATION_TREES } from '../world/transformations';
import { maskNonNarration } from './quote-masker.js';

// Patterns for detecting item acquisition in natural language
const ACQUISITION_PATTERNS = [
  /(?:you\s+)?(?:find|found|discover|uncover|notice|spot)\s+(?:a|an|the|some)\s+(.+?)(?:\.|,|;|$)/i,
  /(?:you\s+)?(?:pick\s*up|grab|snatch|collect|take|receive|obtain|acquire|pocket|stash|loot)\s+(?:a|an|the|some)?\s*(.+?)(?:\.|,|;|$)/i,
  /(?:you\s+)?(?:are\s+given|receive|get)\s+(?:a|an|the|some)\s+(.+?)(?:\.|,|;|$)/i,
  /(?:gives|hands|offers|tosses|throws|drops)\s+you\s+(?:a|an|the|some)\s+(.+?)(?:\.|,|;|$)/i,
  /(?:inside|within|in\s+the)\s+.+?\s+(?:you\s+)?(?:find|see|discover)\s+(?:a|an|the|some)\s+(.+?)(?:\.|,|;|$)/i,
  /(?:chest|box|crate|barrel|corpse|body|pouch|bag)\s+(?:contains|holds|has|yields)\s+(?:a|an|the|some)\s+(.+?)(?:\.|,|;|$)/i,
  /(?:reveals|contains|offering)\s+(?:a|an|the|some)\s+(.+?)(?:\.|,|;|$)/i,
  /(?:add|adding)\s+(?:a|an|the|some)?\s*(.+?)\s+to\s+(?:your|the)\s+(?:inventory|pack|bag|belt|pocket)/i,
  // Explicit tag detection
  /\[ITEM\]\s*(.+)/i,
  /\[ACQUIRE\]\s*(.+)/i,
];

// Patterns for detecting item consumption/destruction (never equip/wield/wear/read/use)
const CONSUMPTION_PATTERNS = [
  /(?:you\s+)?(?:drink|consume|eat|swallow|quaff|apply)\s+(?:a|an|the|your)\s+(.+?)(?:\.|,|;|$)/i,
];
const LOSS_PATTERNS = [
  /(?:you\s+)?(?:broke|breaks|shatter|shattered|destroy|destroyed|drop|dropped)\s+(?:a|an|the|your)\s+(.+?)(?:\.|,|;|$)/i,
];

const SCENERY_SPEAKERS = new Set([
  'wind', 'rain', 'storm', 'shadow', 'shadows', 'light', 'darkness', 'silence',
  'thunder', 'fire', 'flame', 'smoke', 'mist', 'fog', 'water', 'river', 'stone',
  'door', 'gate', 'bell', 'clock', 'voice', 'echo', 'crowd', 'night', 'dawn',
  'dusk', 'sun', 'moon', 'frost', 'snow', 'sea', 'ocean', 'forest', 'earth',
]);

// Patterns for NPC mention detection
const NPC_PATTERNS = [
  /\[NPC\]\s*([^:\n]+):\s*([^\n]+)/gi,
  /\b(?:man|woman|figure|stranger|person|creature|guard|clerk|merchant|sailor|ranger|innkeeper|scholar|fox|wolf|elf|dwarf|traveler|traveller|someone)\s+(?:named|called)\s+(\p{Lu}[\p{L}'-]+(?: \p{Lu}[\p{L}'-]+){0,2})(?=[,.;!?\s]|$)/gu,
  /(?:^|[.!?"\n]\s*)(\p{Lu}[\p{L}'-]+) (?:says|said|replies|asks|asked|whispers|mutters|calls)\b/gu,
];

export function speakerName(name) {
  return typeof name === 'string' && name.length >= 2 && name.length < 50 &&
    /^\p{Lu}/u.test(name) && !/^(?:You|She|He|They|It|We|Then|Someone|Something|Nobody|Nothing|The|There|That|What|Who|One|This|His|Her|Their|Your)$/i.test(name);
}

// A generic noun can be someone's name. Require its proper spelling and whole words.
export function mentionsName(text, name) {
  if (!speakerName(name)) return false;
  const escaped = escapeRegExp(name);
  return new RegExp('(?:^|[^\\p{L}\\p{N}])' + escaped + '(?![\\p{L}\\p{N}])', 'u').test(text);
}

// Common item words to filter out false positives
const NON_ITEM_PHRASES = [
  'your way', 'yourself', 'your footing', 'your balance', 'the path', 'the door',
  'the room', 'the ground', 'the floor', 'the wall', 'the ceiling', 'the trapdoor',
  'the stairs', 'the hallway', 'the corridor', 'a look', 'a glance', 'a moment',
  'a breath', 'a step', 'a seat', 'the trail', 'the road', 'the street',
  'nothing', 'something', 'anything', 'everything', 'someone', 'anyone',
  'the area', 'the surroundings', 'the distance', 'the shadows', 'the darkness',
  'the light', 'your breath', 'your voice', 'your courage', 'your nerve',
  'shelter', 'refuge', 'cover', 'safety', 'trouble', 'danger',
  // Body movements and combat gestures are not loot.
  'grip', 'hilt', 'pommel', 'handle', 'reins', 'out of habit', 'your stance',
  'your position', 'your aim', 'your guard', 'your bearings', 'a hold',
  'a pause', 'a rest', 'a sip', 'a bite', 'a swig', 'a drag', 'a nod',
  'a smile', 'a sigh', 'a stride', 'a pace', 'the initiative', 'the lead',
];

// Known item classification hints for better detection
const ITEM_HINTS = {
  weapons: ['sword', 'dagger', 'axe', 'bow', 'mace', 'staff', 'spear', 'hammer', 'blade', 'rapier', 'scimitar', 'flail', 'whip', 'crossbow', 'arrow', 'bolt', 'club', 'sickle'],
  armor: ['shield', 'helm', 'helmet', 'gauntlet', 'boots', 'greaves', 'cuirass', 'chainmail', 'plate', 'leather armor', 'cloak', 'robe', 'bracers'],
  consumables: ['potion', 'scroll', 'elixir', 'salve', 'ointment', 'herb', 'antidote', 'poison', 'vial', 'flask', 'ration', 'food', 'waterskin'],
  jewelry: ['ring', 'amulet', 'necklace', 'pendant', 'bracelet', 'crown', 'circlet', 'brooch', 'gem', 'crystal', 'jewel'],
  misc: ['torch', 'rope', 'key', 'map', 'book', 'tome', 'letter', 'note', 'coin', 'gold', 'silver', 'bag', 'pouch', 'backpack', 'lantern', 'lockpick', 'chalk', 'mirror'],
};

function isNonItemPhrase(text) {
  const cleaned = text.trim().toLowerCase();
  const bare = cleaned.replace(/^(?:a|an|the|some|your|his|her|their|its|my)\s+/, '');
  return NON_ITEM_PHRASES.some(p => cleaned.includes(p) || bare === p || bare.includes(p)) || cleaned.length < 3 || cleaned.length > 80;
}

function cleanItemName(text) {
  return text.replace(/^(a|an|the|some|your)\s+/i, '')
    .replace(/\s*(?:lying|sitting|resting|hidden|placed|tucked|stored)\s*(?:on|in|under|behind|beside|near|by)\s+.+$/i, '')
    .replace(/\s*(?:in|on|under|behind|beside|near|by)\s+the\s+.+$/i, '')
    .replace(/\s*and\s+.+$/i, '') // "a sword and shield" → "a sword"
    .trim()
    .replace(/^a\s+/i, '')
    .replace(/^an\s+/i, '')
    .replace(/^the\s+/i, '')
    .replace(/^some\s+/i, '')
    .replace(/^your\s+/i, '');
}

function classifyItem(name) {
  const lower = name.toLowerCase();
  for (const [category, terms] of Object.entries(ITEM_HINTS)) {
    if (terms.some(t => lower.includes(t))) return category;
  }
  return 'misc';
}

function generateItemFromText(cleanName) {
  const id = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const category = classifyItem(cleanName);
  return {
    id: id + '_' + Date.now().toString(36),
    name: cleanName.charAt(0).toUpperCase() + cleanName.slice(1),
    type: category === 'weapons' ? 'weapon' : category === 'armor' ? 'armor' : category === 'consumables' ? 'consumable' : 'misc',
    rarity: 'common',
    description: `Found during your adventures.`,
  };
}

export function isMysteryItemName(name = '') {
  return /\b(?:unidentified|unknown|mysterious|strange|cursed|arcane\s+relic|sealed\s+artifact|enigmatic)\b/i.test(String(name || ''));
}

const DIRECT_HANDOFF_PATTERNS = [
  /(?:hands|gives|presses|slides|passes|slips|tosses)\s+(?:you|across\s+to\s+you|into\s+your\s+(?:hand|palm))\s+(?:a|an|the)\s+(.+?)(?:\.|,|;|$)/i,
  /(?:you\s+)?(?:pocket|tuck\s+away|stash|receive|take)\s+(?:the|a|an)\s+(.+?)(?:\.|,|;|$)/i,
];

export function detectDirectHandoffItems(text, existingItems = []) {
  const found = [];
  const existingNames = new Set(existingItems.filter(i => i?.identified !== false).map(i => i.name?.toLowerCase()).filter(Boolean));
  const masked = maskNonNarration(text);
  for (const pattern of DIRECT_HANDOFF_PATTERNS) {
    const match = masked.match(pattern);
    if (!match?.[1]) continue;
    const rawItem = match[1].trim();
    if (!rawItem || isNonItemPhrase(rawItem)) continue;
    const clean = cleanItemName(rawItem);
    const cleanLower = clean.toLowerCase();
    const referencesOwned = [...existingNames].some(n => n.length > 3 && cleanLower.includes(n));
    if (clean && clean.length >= 3 && !isNonItemPhrase(clean) && !existingNames.has(cleanLower) && !referencesOwned) {
      found.push({ name: clean, raw: rawItem, item: generateItemFromText(clean) });
    }
  }
  const seen = new Set();
  return found.filter(f => {
    const key = f.name.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Detect items mentioned as acquired in narrative text.
 * Returns array of item names the player appears to have found/received.
 */
export function detectAcquiredItems(text, existingItems = [], declared = []) {
  const found = [];
  const existingNames = new Set(existingItems.filter(i => i?.identified !== false).map(i => i.name?.toLowerCase()).filter(Boolean));
  const masked = maskNonNarration(text);

  for (const pattern of ACQUISITION_PATTERNS) {
    const sourceText = /\\\[(?:ITEM|ACQUIRE)\\\]/.test(pattern.source) ? String(text || '') : masked;
    const match = sourceText.match(pattern);
    if (match) {
      const rawItem = match[1]?.trim();
      if (rawItem && !isNonItemPhrase(rawItem)) {
        const clean = cleanItemName(rawItem);
        const cleanLower = clean.toLowerCase();
        // "the grip of your longsword" is a description of an item the player
        // already owns, not a new acquisition.
        const referencesOwned = [...existingNames].some(n => n.length > 3 && cleanLower.includes(n));
        if (clean && clean.length >= 3 && !isNonItemPhrase(clean) && !existingNames.has(cleanLower) && !referencesOwned) {
          found.push({ name: clean, raw: rawItem, item: generateItemFromText(clean) });
        }
      }
    }
  }

  // The narrator may declare a find in the delta and also describe it in prose.
  for (const raw of declared.slice(0, 4)) {
    if (typeof raw !== 'string' || raw.length > 100) continue;
    const name = cleanItemName(raw.trim());
    if (!name || isNonItemPhrase(name) || existingNames.has(name.toLowerCase())) continue;
    found.push({ name, raw, item: generateItemFromText(name) });
  }

  // Deduplicate
  const seen = new Set();
  return found.filter(f => {
    const key = f.name.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Detect items used/consumed in narrative text.
 * Returns array of item names the player appears to have used/lost.
 */
export function detectUsedItems(text, inventory = []) {
  const used = [];
  const identifiedInv = inventory.filter(i => i?.identified !== false && i?.name);
  const consumableNames = identifiedInv
    .filter(i => i.type === 'consumable' || i.consumable || classifyItem(i.name) === 'consumables')
    .map(i => i.name.toLowerCase());
  const allInvNames = identifiedInv.map(i => i.name.toLowerCase());
  const masked = maskNonNarration(text);

  for (const pattern of CONSUMPTION_PATTERNS) {
    const match = masked.match(pattern);
    if (match) {
      const rawItem = match[1]?.trim();
      if (rawItem && !isNonItemPhrase(rawItem)) {
        const clean = cleanItemName(rawItem).toLowerCase();
        if (clean && consumableNames.some(n => n.includes(clean) || clean.includes(n))) {
          used.push(clean);
        }
      }
    }
  }
  for (const pattern of LOSS_PATTERNS) {
    const match = masked.match(pattern);
    if (match) {
      const rawItem = match[1]?.trim();
      if (rawItem && !isNonItemPhrase(rawItem)) {
        const clean = cleanItemName(rawItem).toLowerCase();
        if (clean && allInvNames.some(n => n.includes(clean) || clean.includes(n))) {
          used.push(clean);
        }
      }
    }
  }

  return [...new Set(used)];
}

/**
 * Detect NPC mentions in narrative text.
 * Returns array of { name, context } for NPCs mentioned.
 */
export function detectNpcMentions(text, knownNpcs = []) {
  const mentions = [];
  const seen = new Set();
  function add(name, context = '') {
    if (!speakerName(name) || SCENERY_SPEAKERS.has(name.toLowerCase()) || seen.has(name.toLowerCase())) return;
    seen.add(name.toLowerCase());
    mentions.push({ name, context });
  }
  const raw = String(text || '');
  const masked = maskNonNarration(raw);
  for (const pattern of NPC_PATTERNS) {
    const src = pattern.source.includes('\\[NPC\\]') ? raw : masked;
    for (const match of src.matchAll(pattern)) add(match[1].trim(), match[2]);
  }
  for (const npc of knownNpcs) {
    if (mentionsName(raw, npc?.name)) add(npc.name);
  }
  return mentions;
}

// Legacy prose matching could see "enter" inside "center sits a ...".
export function isPlaceFragment(name) {
  return /^(?:sits?|stands?|lies?|hangs?|rests?|was|were|is|are|waits?|holds?|contains?)\s+(?:a|an|the|your|his|her|their|its|my)\s+/i.test(String(name || '').trim());
}

const NON_LOCATION_RE = /\b(shadows?|darkness|silence|light|crowd|night|room|air|way|middle|center|front|back|side|edge|doorway|corner|distance|moment|danger|trouble|motion|view|sight|range|reach|silence|presence|mind|heart|thoughts?|dreams?|arms|hands)\b/i;
const CLAUSE_NOISE_RE = /\b(with|without|while|before|after|where|when|because|until|since|that|which|who|and|but|as)\b/i;

/**
 * Detect location changes in narrative text.
 * Returns the new location name or null.
 */
export function detectLocationChange(text) {
  const tagMatch = String(text || '').match(/\[LOCATION\]\s*(.+?):/i);
  if (tagMatch?.[1]) {
    const loc = tagMatch[1].trim();
    if (loc.length > 2 && loc.length < 60 && !isPlaceFragment(loc) && !isNonItemPhrase(loc)) {
      return loc.charAt(0).toUpperCase() + loc.slice(1);
    }
  }

  const patterns = [
    /\byou\s+(?:arrive\s+at|reach|travel\s+to|step\s+into|walk\s+into|enter)\s+(?:the\s+)?([A-Za-z][A-Za-z0-9' -]{2,48})(?:\.|,|;|$)/i,
    /\byou\s+find\s+yourself\s+(?:in|at)\s+(?:the\s+)?([A-Za-z][A-Za-z0-9' -]{2,48})(?:\.|,|;|$)/i,
  ];

  const masked = maskNonNarration(text);
  for (const pattern of patterns) {
    const match = masked.match(pattern);
    if (!match) continue;
    const loc = match[1]?.trim();
    if (!loc || isPlaceFragment(loc) || !/^\p{Lu}/u.test(loc) || loc.length <= 2 || loc.length >= 50) continue;
    if (isNonItemPhrase(loc) || NON_LOCATION_RE.test(loc) || CLAUSE_NOISE_RE.test(loc)) continue;
    if (loc.split(/\s+/).length > 5) continue;
    return loc.charAt(0).toUpperCase() + loc.slice(1);
  }
  return null;
}

// Recover from old false movement events without editing any story text.
export function recoverPlace(save) {
  const graph = save.worldGraph;
  const invalid = Object.keys(graph?.nodes || {}).filter(isPlaceFragment);
  if (!invalid.length && !isPlaceFragment(save.currentLocation)) return save;
  const last = [...(save.history || [])].reverse().find(entry => {
    const place = entry?.sceneMeta?.location;
    return place && !isPlaceFragment(place) && (!graph?.nodes || graph.nodes[place]);
  })?.sceneMeta.location;
  const currentLocation = isPlaceFragment(save.currentLocation)
    ? last || Object.values(graph?.nodes || {}).filter(node => node.status === 'charted' && !isPlaceFragment(node.name))
      .sort((a, b) => b.lastTurn - a.lastTurn)[0]?.name || 'Unknown'
    : save.currentLocation;
  const nodes = { ...graph?.nodes };
  for (const name of invalid) delete nodes[name];
  return {
    ...save, currentLocation,
    locationEnvironment: nodes[currentLocation]?.environment || save.locationEnvironment,
    worldGraph: graph?.nodes ? { ...graph, current: currentLocation, nodes,
      edges: (graph.edges || []).filter(edge => !isPlaceFragment(edge.from) && !isPlaceFragment(edge.to)) } : graph,
    codex: save.codex && { ...save.codex, locations: (save.codex.locations || []).filter(loc => !isPlaceFragment(loc.name)) },
    actionChoices: (save.actionChoices || []).filter(choice =>
      ![...invalid, save.currentLocation].some(name => isPlaceFragment(name) && `${choice?.label} ${choice?.command}`.toLowerCase().includes(name.toLowerCase())))
      .map(choice => isPlaceFragment(choice?.location) ? { ...choice, location: currentLocation } : choice),
  };
}

const FORM_STOPWORDS = new Set([
  'aware', 'sure', 'certain', 'still', 'alone', 'free', 'bound', 'dead', 'alive',
  'unconscious', 'blind', 'deaf', 'angry', 'afraid', 'weary', 'strong', 'weak',
  'healed', 'wounded', 'trapped', 'hidden', 'visible', 'invisible', 'whole',
  'young', 'old', 'tired', 'hungry', 'thirsty', 'poisoned', 'cursed', 'doomed',
  'lost', 'safe', 'ready', 'unable', 'able', 'forced', 'dragged', 'pulled',
  'pushed', 'thrown', 'falling', 'rising', 'bleeding', 'burning', 'silent',
  'quiet', 'cold', 'warm', 'changed', 'different', 'something', 'someone',
  'nothing', 'myself', 'yourself', 'human', 'mortal', 'crouched', 'crouching',
  'standing', 'sitting', 'kneeling', 'lying', 'walking', 'running', 'facing',
  'holding', 'carrying', 'wearing', 'breathing', 'awake', 'asleep', 'prone',
  'sprawled', 'curled', 'bent', 'stretched', 'braced', 'poised', 'perched',
]);

const SELF_BODY_RE = /\b(you|your body|your form|your shape|your flesh|your skin|your ears|your tail|your hands|your muzzle|your face|your bones)\b/i;
const TRANSFORM_VERB_RE = /\b(transform(?:s|ed|ing)?|morph(?:s|ed|ing)?|polymorph(?:s|ed)?|reshap(?:e|es|ed|ing)?|remade|sprout(?:s|ed)?|(?:twist(?:s|ed|ing)?|shift(?:s|ed|ing)?|turn(?:s|ed|ing)?|chang(?:e|es|ed|ing)?)\s+(?:(?:you|your\s+(?:body|form|shape|flesh))\s+)?into)\b/i;

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function cleanCharacterForm(raw) {
  const value = String(raw || '')
    .toLowerCase()
    .replace(/^['"“”]+|['"“”]+$/g, '')
    .replace(/^(?:a|an|the)\s+/, '')
    .replace(/\b(?:with|whose|that|which|and|as|before|after|while|when|where|who|in|on|at|from|beneath|under)\b[\s\S]*$/, '')
    .replace(/[^a-z' -].*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .slice(0, 4)
    .join(' ');
  if (value.length < 3 || value.length > 34) return null;
  if (FORM_STOPWORDS.has(value.split(' ')[0])) return null;
  return value;
}

/**
 * Detect a lasting player-body transformation in narrative text.
 * Returns the new form (for example "red fox") or null.
 */
export function detectCharacterForm(text, currentForm = '') {
  const source = maskNonNarration(text);
  if (!source.trim()) return null;

  const current = String(currentForm || '').trim().toLowerCase();
  const restored = /(?:you|your body|your shape)\s+(?:return|returns|shift|shifts|change|changes|turn|turns)\s+(?:back\s+)?(?:to|into)\s+(?:your\s+)?(?:original|human|true|normal|old)\s+(?:form|body|self)/i.test(source)
    || /(?:your|the)\s+(?:human|original|true|normal)\s+(?:form|body)\s+(?:returns|is restored|surfaces)/i.test(source);
  if (restored) return current === 'human' ? null : 'human';

  const RESIST_TRANSFORM_RE = /\b(?:resist(?:s|ed|ing)?|fails?\s+to|cannot|can't|won't|would\s+not|refus(?:e|es|ed)|stops?\s+short|almost|nearly|never\s+(?:turns?|transforms?|shifts?|morphs?)|fight(?:s|ing)?\s+off|shrugs?\s+off)\b/i;
  // Only sentences that put the PLAYER's body under an explicit transformation verb count.
  // Mentioning "a red fox darts past, tail flashing" or resisting a hex must never transform the hero.
  const sentences = source.split(/(?<=[.!?])\s+/)
    .filter(s => SELF_BODY_RE.test(s) && TRANSFORM_VERB_RE.test(s) && !RESIST_TRANSFORM_RE.test(s));
  if (sentences.length === 0) return null;

  for (const sentence of sentences) {
    const lowerSentence = sentence.toLowerCase();
    for (const tree of Object.values(TRANSFORMATION_TREES)) {
      for (const st of (tree.stages || [])) {
        const fname = String(st.form || '').toLowerCase();
        if (fname && fname !== current && new RegExp(`\\b${escapeRegExp(fname)}\\b`).test(lowerSentence)) {
          return st.form;
        }
      }
    }
  }

  const patterns = [
    /\byou(?:r body|r shape|r form|r flesh)?\b[^.!?]{0,60}?\b(?:turn(?:ed|s|ing)?|transform(?:ed|s|ing)?|chang(?:ed|es|ing)?|shifts?|shifted|shifting|morph(?:ed|s|ing)?|polymorph(?:ed|s)?|twist(?:ed|s|ing)?|reshap(?:e|es|ed|ing)?)\b[^.!?]{0,20}?\binto\s+(?:the\s+form\s+of\s+)?(?:an?\s+)?([^.,;!?]{3,50})/i,
    /\b(?:transforming|shifting|turning|morphing|twisting|reshaping|changing)\s+(?:you|your\s+(?:body|form|shape|flesh))\s+into\s+(?:the\s+form\s+of\s+)?(?:an?\s+)?([^.,;!?]{3,50})/i,
    /\byou(?:r body|r shape|r form)?\s+(?:is|are|have been|has been)\s+(?:now\s+)?(?:transformed|changed|remade|reshaped|polymorphed)\s+(?:into|to)\s+(?:the\s+form\s+of\s+)?(?:an?\s+)?([^.,;!?]{3,50})/i,
    /\byou\s+(?:now\s+)?(?:wear|take|assume|possess)\s+(?:the\s+form|the body|the shape)\s+of\s+(?:an?\s+)?([^.,;!?]{3,50})/i,
  ];

  for (const sentence of sentences) {
    for (const pattern of patterns) {
      const match = sentence.match(pattern);
      if (!match) continue;
      const form = cleanCharacterForm(match[1]);
      if (!form || form === current) continue;
      return form;
    }
  }
  return null;
}

const GOLD_GAIN_PATTERNS = [
  /\b(?:you\s+(?:find|collect|pocket|loot|receive|earn|claim|take|scoop\s+up|gather|are\s+paid|are\s+awarded|are\s+handed)|hands?\s+you|slides?\s+(?:you|across\s+to\s+you)|pays?\s+you|awards?\s+you|reward(?:ed|s)?\s+you\s+(?:with\s+)?)\s+(?:a\s+(?:heavy\s+|small\s+)?(?:pouch|purse|sack|handful|stack)\s+of\s+)?(\d{1,4})\s*(?:gp|gold(?:\s+pieces|\s+coins?)?)\b/i,
  /\byou\s+(?:open|uncover|discover|pry\s+open)\b[^.!?]{0,40}\b(?:pouch|purse|cache|coffer|bounty)\s+(?:containing|of|holding)\s+(\d{1,4})\s*(?:gp|gold(?:\s+pieces|\s+coins?)?)\b/i,
];
const GOLD_NON_GAIN_GUARD_RE = /\b(?:costs?|price|charge[sd]?|demands?|asks?\s+for|wants?|owes?|debt|fine\s+of|toll\s+of|fee\s+of|would\s+pay|will\s+pay|could\s+pay|might\s+pay|promised?|offers?\s+to\s+pay|if\s+you|pays?\s+(?:him|her|them|the\s+\w+)|hands?\s+(?:him|her|them|the\s+\w+))\b/i;

/**
 * Fallback detector for gold clearly transferred to the PLAYER in narrative prose
 * when the GM omitted JSON `gold` / `loot`. Strips quoted dialogue and rejects
 * debts, promises, hypotheticals, NPC-to-NPC payments, and shop prices.
 */
export function detectAcquiredGold(text) {
  const source = maskNonNarration(text);
  if (!source.trim()) return 0;
  const sentences = source.split(/(?<=[.!?])\s+/);
  let total = 0;
  for (const sentence of sentences) {
    if (GOLD_NON_GAIN_GUARD_RE.test(sentence)) continue;
    for (const pattern of GOLD_GAIN_PATTERNS) {
      const m = sentence.match(pattern);
      if (m) {
        const val = parseInt(m[1], 10);
        if (Number.isFinite(val) && val > 0) {
          total += Math.min(250, val);
          break;
        }
      }
    }
  }
  return Math.min(250, total);
}

/**
 * Detect visible enemies in narrative text.
 * Returns array of enemy descriptors.
 */
export function detectEnemies(text) {
  const patterns = [
    /(?:appears|emerges|appears|charges|lunges|attacks|approaches)\s+(?:a|an|the|some)?\s*(.+?)(?:\.|,|;|\s+and|\s+with)/i,
    /(?:you\s+see|you\s+spot|you\s+notice)\s+(?:a|an|the|some)?\s*(.+?)(?:\.|,|;|\s+ahead|\s+nearby)/i,
    /(?:ambush|attacked\s+by)\s+(?:a|an|the|some)?\s*(.+?)(?:\.|,|;)/i,
  ];

  const enemies = [];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      const enemy = match[1]?.trim();
      if (enemy && enemy.length > 2 && enemy.length < 40 && !isNonItemPhrase(enemy)) {
        enemies.push(enemy);
      }
    }
  }
  return [...new Set(enemies)];
}

/**
 * Full narrative parse — returns all detected elements.
 */
export function parseNarrative(fullText, state) {
  const inventory = state.inventory || [];
  const codexNpcs = state.codex?.npcs || [];

  return {
    acquiredItems: detectAcquiredItems(fullText, inventory),
    usedItems: detectUsedItems(fullText, inventory),
    npcMentions: detectNpcMentions(fullText, codexNpcs),
    locationChange: detectLocationChange(fullText),
    characterForm: detectCharacterForm(fullText, state.character?.form),
    enemies: detectEnemies(fullText),
  };
}
