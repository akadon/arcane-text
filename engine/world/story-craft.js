// Pure Story-Craft, Prose Rut Detection & Live Scene Register Engine (zero React/network imports).

const RUT_PHRASES = [
  { re: /\bspits?\s+into\b/i, label: 'spitting on the ground' },
  { re: /\bears?\s+swivel(?:s|ed|ing)?\b/i, label: 'ears swiveling' },
  { re: /\bears?\s+(?:snap|pin|pinned|flatten|flat)\b/i, label: 'ears flattening' },
  { re: /\bas\s+though\b/i, label: '"as though" clauses' },
  { re: /\bwithout\s+(?:being\s+asked|turning|another\s+word|looking)\b/i, label: '"without..." crutch' },
  { re: /\bpast\s+your\s+shoulder\b/i, label: '"past your shoulder"' },
  { re: /\btips?\s+(?:his|her|their)\s+(?:head|chin)\s+toward\b/i, label: 'tipping head/chin' },
  { re: /\bsomething\s+in\s+(?:his|her|their|your)\b/i, label: '"something in..." vagueness' },
];

const MOTIF_WORDS = ['cedar', 'moss', 'fog', 'stone', 'lantern', 'shadow', 'rain', 'low', 'flat', 'slow'];
const OMINOUS_END_RE = /\b(?:somewhere\s+(?:behind|up|down|off)|distant\s+(?:horn|footsteps|howl)|before\s+the\s+fog\s+lifts|something\s+heavy\s+sets|they(?:'ll|\s+will)\s+be\s+talking)\b/i;

/**
 * Scan the last 4 narrations for DeepSeek stylistic ruts, overused scenery motifs,
 * and repetitive ominous endings. Returns a compact 1-line freshness nudge only when needed.
 */
export function analyzeRecentProseRuts(history = []) {
  const recent = (history || [])
    .filter(e => e?.type === 'narration' && e.text)
    .slice(-4)
    .map(e => String(e.text || ''));
  if (recent.length < 2) return { ruts: [], overusedWords: [], nudge: '' };

  const combined = recent.join('\n');
  const ruts = [];
  for (const spec of RUT_PHRASES) {
    const matches = combined.match(new RegExp(spec.re.source, 'gi')) || [];
    if (matches.length >= 2) ruts.push(spec.label);
  }

  const overusedWords = [];
  for (const word of MOTIF_WORDS) {
    const re = new RegExp(`\\b${word}\\b`, 'i');
    const turnsHit = recent.filter(t => re.test(t)).length;
    if (turnsHit >= 3) overusedWords.push(word);
  }

  const ominousEndHits = recent.slice(-3).filter(t => {
    const tail = t.slice(-220);
    return OMINOUS_END_RE.test(tail);
  }).length;

  const hints = [];
  if (ruts.length) hints.push(`drop repeated tics (${ruts.slice(0, 3).join(', ')})`);
  if (overusedWords.length) hints.push(`rotate scenery away from (${overusedWords.slice(0, 4).join(', ')}) toward fresh temperature, sound, posture, or humor`);
  if (ominousEndHits >= 2) hints.push('avoid ending on distant noises or ominous warnings');

  const nudge = hints.length
    ? `Freshness nudge: ${hints.join('; ')}.`
    : '';
  return { ruts, overusedWords, nudge };
}

const REGISTERS = {
  warm: {
    id: 'intimate_warm',
    label: 'Warm & Character',
    cue: 'Scene register (Warm & Character): lean into tactile sensation, emotional interplay, teasing or tenderness, and shared vulnerability; keep the camera tight on the characters present with zero outside interruptions or ominous cliffhangers.',
  },
  playful: {
    id: 'banter_light',
    label: 'Playful Banter',
    cue: 'Scene register (Playful Banter): lean into wit, distinct character quirks, comedic timing, and lively back-and-forth without forcing grim tension.',
  },
  quiet: {
    id: 'quiet_rest',
    label: 'Quiet Downtime',
    cue: 'Scene register (Quiet Downtime): unhurried sensory warmth, small everyday habits, reflection, and natural breathing room.',
  },
  gritty: {
    id: 'combat_visceral',
    label: 'Gritty & Visceral',
    cue: 'Scene register (Gritty & Visceral): punchy short sentences, clear physical stakes, momentum, and tangible consequences.',
  },
  mysterious: {
    id: 'mystery_tense',
    label: 'Mysterious',
    cue: 'Scene register (Mysterious): concrete uncanny details, quiet observation, and layered clues without riddle-spam.',
  },
  friction: {
    id: 'social_friction',
    label: 'Social Tension',
    cue: 'Scene register (Social Tension): distinct motives, pride, pointed subtext, and natural pushback.',
  },
  exploration: {
    id: 'exploration_alive',
    label: 'Living World',
    cue: 'Scene register (Living World): fresh sensory cues (light, temperature, sound, scent), distinct NPC voices, and organic forward motion.',
  },
};

export function detectSceneRegister(history = [], command = '', sceneType = 'exploration', vibeOverride = '') {
  const override = String(vibeOverride || '').trim().toLowerCase();
  if (override && override !== 'auto' && REGISTERS[override]) {
    return REGISTERS[override];
  }

  const lastNarr = [...(history || [])].reverse().find(e => e?.type === 'narration')?.text || '';
  const sample = `${String(command || '')}\n${String(lastNarr).slice(-420)}`.toLowerCase();

  if (sceneType === 'combat' || /\b(?:attack|strike|slash|shoot|arrow|ambush|blood|dodge|parry|clash)\b/.test(sample)) {
    return REGISTERS.gritty;
  }
  if (/\b(?:blush|kiss|lick|cuddle|mate|warmth|purr|whimper|moan|nuzzle|embrace|gentle|tenderness|hot\s+spring|bath|groom)\b/.test(sample)) {
    return REGISTERS.warm;
  }
  if (/\b(?:laugh|joke|tease|grin|banter|funny|sarcas|wry|smirk|rating|drunk)\b/.test(sample)) {
    return REGISTERS.playful;
  }
  if (sceneType === 'downtime' || /\b(?:sleep|nap|doze|rest|eat|rabbit|bread|camp|relax|settle\s+in|wait\s+for\s+food)\b/.test(sample)) {
    return REGISTERS.quiet;
  }
  if (/\b(?:insult|threat|shut\s+up|demand|refuse|argue|confront|glare|hostile)\b/.test(sample)) {
    return REGISTERS.friction;
  }
  return REGISTERS.exploration;
}
