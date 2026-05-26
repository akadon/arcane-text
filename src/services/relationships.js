// NPC relationship / favorability tracking
// Tracks how NPCs feel about the player and triggers proactive behavior

const RELATIONSHIP_LABELS = {
  '-10': { label: 'Nemesis', color: '#e05555' },
  '-9': { label: 'Sworn Enemy', color: '#e05555' },
  '-8': { label: 'Hostile', color: '#e05555' },
  '-7': { label: 'Bitter Rival', color: '#e05555' },
  '-6': { label: 'Antagonist', color: '#e05555' },
  '-5': { label: 'Distrustful', color: '#e88a5e' },
  '-4': { label: 'Wary', color: '#e88a5e' },
  '-3': { label: 'Suspicious', color: '#e88a5e' },
  '-2': { label: 'Cold', color: '#e88a5e' },
  '-1': { label: 'Distant', color: '#d4a853' },
  '0': { label: 'Neutral', color: '#c8c8d4' },
  '1': { label: 'Curious', color: '#d4a853' },
  '2': { label: 'Warm', color: '#d4a853' },
  '3': { label: 'Friendly', color: '#4caf91' },
  '4': { label: 'Trusting', color: '#4caf91' },
  '5': { label: 'Ally', color: '#4caf91' },
  '6': { label: 'Close Ally', color: '#4caf91' },
  '7': { label: 'Devoted Friend', color: '#4caf91' },
  '8': { label: 'Loyal Companion', color: '#4caf91' },
  '9': { label: 'Sworn Ally', color: '#4fc3f7' },
  '10': { label: 'Legendary Bond', color: '#4fc3f7' },
};

// Actions that affect NPC favorability
const FAVOR_ACTIONS = {
  positive: [
    { pattern: /\b(give|offer|share)\b.+\b(to|with)\b/i, delta: 1 },
    { pattern: /\b(help|aid|assist|rescue|save|protect|defend)\b/i, delta: 2 },
    { pattern: /\b(compliment|praise|thank|appreciate|respect)\b/i, delta: 1 },
    { pattern: /\b(agree|nod|accept|welcome|embrace)\b/i, delta: 1 },
    { pattern: /\b(apologize|forgive|reconcile)\b/i, delta: 2 },
    { pattern: /\b(hug|embrace|shake hands|bow)\b/i, delta: 1 },
    { pattern: /\b(heal|cure|bandage|tend)\b.+\b(to|for|their)\b/i, delta: 2 },
    { pattern: /\b(buy from|trade with|pay)\b/i, delta: 1 },
  ],
  negative: [
    { pattern: /\b(threaten|intimidate|coerce|bully)\b/i, delta: -2 },
    { pattern: /\b(attack|strike|hit|harm|hurt|kill|murder)\b/i, delta: -5 },
    { pattern: /\b(insult|mock|ridicule|belittle|scorn)\b/i, delta: -2 },
    { pattern: /\b(lie to|deceive|trick|betray|cheat)\b/i, delta: -3 },
    { pattern: /\b(steal|rob|pickpocket|swipe)\b.+\b(from)\b/i, delta: -4 },
    { pattern: /\b(ignore|dismiss|snub|shun|avoid)\b/i, delta: -1 },
    { pattern: /\b(refuse|deny|reject)\b/i, delta: -1 },
    { pattern: /\b(interrogate|demand|force|compel)\b/i, delta: -2 },
  ],
};

/**
 * Get the relationship label for a score (-10 to 10)
 */
export function getRelationshipLabel(score) {
  const key = String(Math.max(-10, Math.min(10, Math.round(score || 0))));
  return RELATIONSHIP_LABELS[key] || RELATIONSHIP_LABELS['0'];
}

/**
 * Detect favorability changes from the player's action text and the named NPC.
 * Returns delta (positive or negative number).
 */
export function detectFavorChange(actionText, npcName) {
  if (!actionText || !npcName) return 0;

  const lower = actionText.toLowerCase();
  if (!lower.includes(npcName.toLowerCase())) return 0;

  let delta = 0;

  for (const { pattern, delta: d } of FAVOR_ACTIONS.positive) {
    if (pattern.test(lower)) delta += d;
  }
  for (const { pattern, delta: d } of FAVOR_ACTIONS.negative) {
    if (pattern.test(lower)) delta += d;
  }

  return Math.max(-5, Math.min(5, delta));
}

/**
 * Generate a proactive NPC reaction based on their relationship score.
 * Returns a message string or null (no reaction).
 */
export function getProactiveReaction(npcName, relationship, location, turn) {
  const score = Math.round(relationship || 0);

  if (score >= 8 && Math.random() < 0.15) {
    const reactions = [
      `${npcName} waves warmly as they spot you in ${location}.`,
      `${npcName} rushes over, eager to share news with a trusted friend.`,
      `${npcName} approaches with a warm smile. "I was hoping to see you!"`,
      `${npcName} motions you over. "I have something for you, my friend."`,
    ];
    return reactions[Math.floor(Math.random() * reactions.length)];
  }
  if (score >= 5 && Math.random() < 0.10) {
    const reactions = [
      `${npcName} greets you with a friendly nod.`,
      `${npcName} waves. "Good to see you again."`,
    ];
    return reactions[Math.floor(Math.random() * reactions.length)];
  }
  if (score <= -7 && Math.random() < 0.12) {
    const reactions = [
      `${npcName} glares at you from across ${location}, hand moving toward a weapon.`,
      `${npcName} spits on the ground as you pass. The tension is palpable.`,
      `${npcName} turns their back the moment they see you.`,
    ];
    return reactions[Math.floor(Math.random() * reactions.length)];
  }
  if (score <= -4 && Math.random() < 0.08) {
    const reactions = [
      `${npcName} crosses their arms and looks away.`,
      `${npcName} mutters something under their breath as you pass.`,
    ];
    return reactions[Math.floor(Math.random() * reactions.length)];
  }

  return null;
}

/**
 * Check if any NPCs should react based on their relationship scores.
 * Returns array of reaction messages.
 */
export function checkRelationshipReactions(npcMemory, currentLocation, turn) {
  const reactions = [];
  for (const [name, data] of Object.entries(npcMemory || {})) {
    const reaction = getProactiveReaction(name, data.relationship, currentLocation, turn);
    if (reaction) reactions.push(reaction);
  }
  return reactions;
}

/**
 * Get all NPCs sorted by relationship (closest allies first, worst enemies last).
 */
export function getRelationshipSummary(npcMemory) {
  return Object.entries(npcMemory || {})
    .map(([name, data]) => ({
      name,
      relationship: data.relationship || 0,
      label: getRelationshipLabel(data.relationship || 0),
      lastMet: data.lastMet,
    }))
    .sort((a, b) => b.relationship - a.relationship);
}
