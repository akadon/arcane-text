// Pure Reputation & Social Consequence System (zero React/network imports).
// Uses existing state.reputation, state.npcMemory, and state.grudgeRegistry (100% SAVE_VERSION=9 compatible).

import { getRelationshipLabel } from './relationships.js';

export const REPUTATION_TIERS = [
  { id: 'revered', min: 7, label: 'Revered', icon: '★', buyMult: 0.80, sellMult: 1.15, priceDeltaPct: -20, sellDeltaPct: 15, tone: 'good' },
  { id: 'trusted', min: 3, label: 'Trusted', icon: '✦', buyMult: 0.90, sellMult: 1.05, priceDeltaPct: -10, sellDeltaPct: 5, tone: 'good' },
  { id: 'neutral', min: -2, label: 'Neutral', icon: '◈', buyMult: 1.00, sellMult: 1.00, priceDeltaPct: 0, sellDeltaPct: 0, tone: 'neutral' },
  { id: 'distrusted', min: -6, label: 'Distrusted', icon: '⚠', buyMult: 1.20, sellMult: 0.85, priceDeltaPct: 20, sellDeltaPct: -15, tone: 'bad' },
  { id: 'notorious', min: -10, label: 'Notorious', icon: '☠', buyMult: 1.40, sellMult: 0.75, priceDeltaPct: 40, sellDeltaPct: -25, tone: 'hostile' },
];

export function getReputationTier(rawScore = 0) {
  const score = Math.max(-10, Math.min(10, Math.round(Number(rawScore) || 0)));
  for (const tier of REPUTATION_TIERS) {
    if (score >= tier.min) return { ...tier, score };
  }
  return { ...REPUTATION_TIERS[REPUTATION_TIERS.length - 1], score };
}

export function getReputationProfile(state = {}, location = null) {
  const loc = String(location || state?.currentLocation || 'Aurelia Crossing').trim() || 'Aurelia Crossing';
  const repMap = state?.reputation || {};
  const directScore = Number(repMap[loc] ?? repMap[loc.toLowerCase()] ?? repMap.local ?? 0) || 0;

  const npcEntries = Object.entries(state?.npcMemory || {});
  let weightedSum = 0;
  let weightTotal = 0;
  const likedNpcs = [];
  const dislikedNpcs = [];

  for (const [name, mem] of npcEntries) {
    if (!name || !mem) continue;
    const rel = Number(mem.relationship || 0);
    const samePlace = mem.location && String(mem.location).toLowerCase() === loc.toLowerCase();
    const weight = samePlace ? 1.0 : 0.35;
    if (rel !== 0) {
      weightedSum += rel * weight;
      weightTotal += weight;
    }
    const meta = getRelationshipLabel(rel);
    if (rel >= 2) likedNpcs.push({ name, relationship: rel, label: meta.label, color: meta.color, location: mem.location || '' });
    if (rel <= -2) dislikedNpcs.push({ name, relationship: rel, label: meta.label, color: meta.color, location: mem.location || '' });
  }

  likedNpcs.sort((a, b) => b.relationship - a.relationship);
  dislikedNpcs.sort((a, b) => a.relationship - b.relationship);

  const grudges = Object.values(state?.grudgeRegistry || {})
    .filter(g => g?.name && Number(g.affinity || 0) < 0)
    .sort((a, b) => (a.affinity || 0) - (b.affinity || 0));

  const npcBlend = weightTotal > 0 ? weightedSum / weightTotal : 0;
  const grudgePenalty = Math.min(3, grudges.filter(g => (g.affinity || 0) <= -3).length);
  const combined = directScore !== 0
    ? directScore * 0.7 + npcBlend * 0.45 - grudgePenalty * 0.5
    : npcBlend * 0.85 - grudgePenalty * 0.5;
  const score = Math.max(-10, Math.min(10, Math.round(combined)));
  const tier = getReputationTier(score);

  return {
    location: loc,
    directScore,
    ...tier,
    likedNpcs: likedNpcs.slice(0, 6),
    dislikedNpcs: dislikedNpcs.slice(0, 6),
    grudges: grudges.slice(0, 5),
  };
}

const RUDE_PATTERNS = [
  { re: /\b(?:shut up|stfu|fuck\s+off|piss\s+off|screw\s+you|go\s+to\s+hell|bastard|idiot|moron|fool|worthless|pathetic|scum|rat|coward|ugly|stupid)\b/i, delta: -2, reason: 'insulted locals' },
  { re: /\b(?:insult|mock|ridicule|belittle|taunt|jeer|spit\s+(?:at|on)|flip\s+off|curse\s+at|snarl\s+at|bark\s+at|snap\s+at)\b/i, delta: -2, reason: 'rude hostility' },
  { re: /\b(?:threaten|intimidate|shove|push\s+past|rough\s+up|grab\s+by\s+the\s+collar|slam\s+(?:my|your)\s+fist|demand|bark\s+orders)\b/i, delta: -2, reason: 'aggressive intimidation' },
  { re: /\b(?:steal|pickpocket|rob|swipe|cheat|scam|stiff\s+the\s+bill|skip\s+out\s+on\s+the\s+tab|refuse\s+to\s+pay|dine\s+and\s+dash)\b/i, delta: -3, reason: 'dishonest conduct' },
  { re: /\b(?:rude|rudely|dismissively|scoff|roll\s+(?:my|your)\s+eyes\s+at|ignore\s+(?:him|her|them)|get\s+lost|out\s+of\s+my\s+way|none\s+of\s+your\s+business)\b/i, delta: -1, reason: 'brusque attitude' },
];

const KIND_PATTERNS = [
  { re: /\b(?:thank\s+you|thanks\s+(?:kindly|a\s+lot|so\s+much|friend)|appreciate\s+(?:it|your|you)|much\s+obliged|grateful)\b/i, delta: 1, reason: 'polite gratitude' },
  { re: /\b(?:tip\s+(?:him|her|them|the)|leave\s+a\s+tip|keep\s+the\s+change|buy\s+(?:him|her|them|a)\s+(?:drink|round|meal)|treat\s+(?:him|her|them)|donate|gift)\b/i, delta: 2, reason: 'generosity' },
  { re: /\b(?:apologize|i'?m\s+sorry|forgive\s+me|make\s+amends|pay\s+for\s+the\s+damage)\b/i, delta: 2, reason: 'sincere apology' },
  { re: /\b(?:help|assist|lend\s+a\s+hand|defend|protect|heal|tend\s+to|compliment|praise|politely|kindly|warmly)\b/i, delta: 1, reason: 'kindness' },
];

export function detectSocialTone(command = '', cleanProse = '') {
  const cmd = String(command || '').trim();
  if (!cmd) return { delta: 0, kind: 'neutral', reason: '' };

  let delta = 0;
  let reason = '';
  for (const rule of RUDE_PATTERNS) {
    if (rule.re.test(cmd)) {
      delta += rule.delta;
      if (!reason) reason = rule.reason;
    }
  }
  for (const rule of KIND_PATTERNS) {
    if (rule.re.test(cmd)) {
      delta += rule.delta;
      if (!reason) reason = rule.reason;
    }
  }

  // Soft confirmation if prose explicitly describes a sour/offended reaction without explicit cmd keywords
  if (delta === 0 && cleanProse && /\b(?:scowls?\s+at\s+your\s+rudeness|raises?\s+the\s+price|refuses?\s+to\s+serve\s+you|spits?\s+in\s+disgust)\b/i.test(cleanProse)) {
    delta = -1;
    reason = 'offended local';
  }

  const clamped = Math.max(-3, Math.min(2, delta));
  return {
    delta: clamped,
    kind: clamped < 0 ? 'rude' : clamped > 0 ? 'kind' : 'neutral',
    reason,
  };
}

export function buildReputationPromptBlock(state = {}) {
  const rep = getReputationProfile(state);
  const priceNote = rep.priceDeltaPct > 0
    ? `+${rep.priceDeltaPct}% shop/service surcharge`
    : rep.priceDeltaPct < 0
      ? `${rep.priceDeltaPct}% friendly discount`
      : 'standard prices';

  const lines = [
    `- Local standing in ${rep.location}: ${rep.label} (${rep.score >= 0 ? '+' : ''}${rep.score}/10 · ${priceNote}).`,
  ];

  if (rep.likedNpcs.length > 0) {
    lines.push(`- Friendly NPCs: ${rep.likedNpcs.slice(0, 4).map(n => `${n.name} (${n.label} ${n.relationship >= 0 ? '+' : ''}${n.relationship})`).join(', ')}.`);
  }
  if (rep.dislikedNpcs.length > 0) {
    lines.push(`- Offended/Disliked NPCs: ${rep.dislikedNpcs.slice(0, 4).map(n => `${n.name} (${n.label} ${n.relationship})`).join(', ')}.`);
  }
  if (rep.grudges.length > 0) {
    lines.push(`- Active Grudges: ${rep.grudges.slice(0, 3).map(g => `${g.name}${g.scars?.length ? ` [${g.scars.slice(-1)[0]}]` : ''}`).join('; ')}.`);
  }

  if (rep.score <= -3 || rep.dislikedNpcs.length > 0) {
    lines.push('- Social friction active: Offended NPCs remember slights—they may withhold info or leads, refuse favors, quote inflated/double prices, pull petty pranks (watered ale, short pours, wrong directions, "accidental" spills, embarrassing gossip), or organize proportionate payback if provoked repeatedly.');
  } else if (rep.score >= 3 || rep.likedNpcs.length > 0) {
    lines.push('- Good standing active: Well-disposed NPCs offer lower prices, share honest local tips or warnings, cover small favors, and put in a good word.');
  }

  return `[REPUTATION & SOCIAL CONSEQUENCES]\n${lines.join('\n')}`;
}
