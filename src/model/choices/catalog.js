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

export { STOPWORDS, STALLING_PATTERNS, CHECK_ICONS, KEYWORD_CHOICES, FORWARD_CHOICES };
