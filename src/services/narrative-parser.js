// Smart narrative text parser for auto-sync inventory, NPC detection, location detection
// Detects natural language references to items, NPCs, locations, and transformation forms

import { TRANSFORMATION_TREES } from './transformations';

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

// Patterns for detecting item usage/consumption
const USAGE_PATTERNS = [
  /(?:you\s+)?(?:use|drink|consume|apply|read|throw|equip|wield|don|wear)\s+(?:a|an|the|your)\s+(.+?)(?:\.|,|;|$)/i,
  /(?:broke|breaks|shatter|destroy|destroyed|lost|lose|drop)\s+(?:a|an|the|your)\s+(.+?)(?:\.|,|;|$)/i,
];

// Patterns for NPC mention detection
const NPC_PATTERNS = [
  /(?:meet|encounter|approach|see|find)\s+(?:a|an|the)\s+(.+?)\s+(?:named|called|who|standing|walking|sitting|waiting|guarding)/i,
  /(?:man|woman|figure|stranger|person|creature)\s+named\s+(.+?)(?:\.|,|;|\s+who|\s+and)/i,
  /(?:the)\s+(.+?)\s+(?:says|replies|asks|tells|speaks|whispers|shouts|mutters)/i,
  /\[NPC\]\s*(.+?):\s*(.+)/i,
];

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
  return NON_ITEM_PHRASES.some(p => cleaned.includes(p)) || cleaned.length < 3 || cleaned.length > 80;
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

/**
 * Detect items mentioned as acquired in narrative text.
 * Returns array of item names the player appears to have found/received.
 */
export function detectAcquiredItems(text, existingItems = []) {
  const found = [];
  const existingNames = new Set(existingItems.filter(i => i?.identified !== false).map(i => i.name?.toLowerCase()).filter(Boolean));

  for (const pattern of ACQUISITION_PATTERNS) {
    const match = text.match(pattern);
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
  const invLower = inventory.filter(i => i?.identified !== false && i?.name).map(i => i.name.toLowerCase());

  for (const pattern of USAGE_PATTERNS) {
    const match = text.match(pattern);
    if (match) {
      const rawItem = match[1]?.trim();
      if (rawItem && !isNonItemPhrase(rawItem)) {
        const clean = cleanItemName(rawItem);
        if (clean && invLower.some(n => n.includes(clean) || clean.includes(n))) {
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
  const npcNames = new Set(knownNpcs.map(n => n.name.toLowerCase()));

  for (const pattern of NPC_PATTERNS) {
    const match = text.match(pattern);
    if (match) {
      const name = match[1]?.trim();
      if (name && name.length > 1 && name.length < 50) {
        mentions.push({ name, context: match[2] || '' });
      }
    }
  }

  // Also check known NPC names appearing in the text
  const textLower = text.toLowerCase();
  for (const npcName of npcNames) {
    if (textLower.includes(npcName)) {
      if (!mentions.some(m => m.name.toLowerCase() === npcName)) {
        mentions.push({ name: knownNpcs.find(n => n.name.toLowerCase() === npcName)?.name || npcName, context: '' });
      }
    }
  }

  return mentions;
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
    if (loc.length > 2 && loc.length < 60 && !isNonItemPhrase(loc)) {
      return loc.charAt(0).toUpperCase() + loc.slice(1);
    }
  }

  const patterns = [
    /(?:you\s+)?(?:arrive\s+at|reach|travel\s+to|step\s+into|walk\s+into|enter)\s+(?:the\s+)?([A-Za-z][A-Za-z' -]{2,48})(?:\.|,|;|$)/i,
    /(?:find\s+yourself)\s+(?:in|at)\s+(?:the\s+)?([A-Za-z][A-Za-z' -]{2,48})(?:\.|,|;|$)/i,
  ];

  for (const pattern of patterns) {
    const match = String(text || '').match(pattern);
    if (!match) continue;
    const loc = match[1]?.trim();
    if (!loc || loc.length <= 2 || loc.length >= 50) continue;
    if (isNonItemPhrase(loc) || NON_LOCATION_RE.test(loc) || CLAUSE_NOISE_RE.test(loc)) continue;
    if (loc.split(/\s+/).length > 5) continue;
    return loc.charAt(0).toUpperCase() + loc.slice(1);
  }
  return null;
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
  const source = String(text || '');
  if (!source) return null;

  const current = String(currentForm || '').trim().toLowerCase();
  const restored = /(?:you|your body|your shape)\s+(?:return|returns|shift|shifts|change|changes|turn|turns)\s+(?:back\s+)?(?:to|into)\s+(?:your\s+)?(?:original|human|true|normal|old)\s+(?:form|body|self)/i.test(source)
    || /(?:your|the)\s+(?:human|original|true|normal)\s+(?:form|body)\s+(?:returns|is restored|surfaces)/i.test(source);
  if (restored) return current === 'human' ? null : 'human';

  // Exact match against known transformation tree forms when shift/transform language appears
  const lowerSource = source.toLowerCase();
  if (/\b(transform|shift|morph|hex|curse|fur|scales|tail|ears|claws|wings|become|remade|reshaped)\b/.test(lowerSource)) {
    for (const tree of Object.values(TRANSFORMATION_TREES)) {
      for (const st of (tree.stages || [])) {
        const fname = String(st.form || '').toLowerCase();
        if (fname && fname !== current && lowerSource.includes(fname)) {
          return st.form;
        }
      }
    }
  }

  const patterns = [
    /\byou(?:r body|r shape|r form)?\b[^.!?]{0,60}?\b(?:turn(?:ed|s)?|transform(?:ed|s)?|chang(?:ed|es)?|shifts?|shifted|morph(?:ed|s)?|polymorph(?:ed|s)?|becom(?:e|es|ing)|became)\b[^.!?]{0,20}?\b(?:into|to)\s+(?:the\s+form\s+of\s+)?(?:an?\s+)?([^.,;!?]{3,50})/i,
    /\byou(?:r body|r shape|r form)?\s+(?:is|are|have been|has been)\s+(?:now\s+)?(?:transformed|changed|remade|reshaped)\s+(?:into|to)\s+(?:the\s+form\s+of\s+)?(?:an?\s+)?([^.,;!?]{3,50})/i,
    /\byou\s+(?:now\s+)?(?:wear|take|assume|possess)\s+(?:the\s+form|the body|the shape)\s+of\s+(?:an?\s+)?([^.,;!?]{3,50})/i,
    /\byou\s+(?:are|become|have become)\s+(?:now\s+)?(?:an?\s+)?([^.,;!?]{3,50})/i,
  ];

  for (const pattern of patterns) {
    const match = source.match(pattern);
    if (!match) continue;
    const form = cleanCharacterForm(match[1]);
    if (!form || form === current) continue;
    return form;
  }
  return null;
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
