/**
 * Pure-JS Media Prompt Fine-Tuner for SDXL / Illustrious / Nova Furry XL.
 * Acyclic leaf module under media/prompts/:
 *   1. Strips character/NPC proper names & prose clauses from LLM-emitted imageTags
 *   2. Resolves contradictory CLIP tags (time-of-day, solo vs duo, feral vs clothes, framing)
 *   3. Builds deterministic cinematography, lighting & lingering-injury visual tags
 *   4. Enforces CLIP 75-token primary attention window without slicing mid-tag
 *   5. Builds mode-specific smart negative prompts against anatomy/text/species bleed
 */

const CAMERA_SHOT_TAGS = Object.freeze({
  wide_establishing: 'wide establishing shot, expansive environment, environmental storytelling',
  medium_action: 'medium dynamic shot, rule of thirds, energetic composition',
  close_up: 'close-up portrait framing, expressive eyes, shallow depth of field',
  dutch_combat: 'dynamic low dutch angle, dramatic motion lines, cinematic battle framing',
  overhead_tactical: 'high-angle tactical overview, dramatic shadows, spatial depth',
});

const NIGHT_TAG_RE = /\b(night|midnight|moonlight|starlight)\b/i;
const DAY_TAG_RE = /\b(morning light|sunbeams|afternoon sunlight|bright daylight|sunny)\b/i;
const FERAL_FORBIDDEN_RE = /\b(anthro|bipedal|humanoid|upright|standing on two legs|1boy|1girl|cloak|tunic|armor|boots|pants|robe|clothes|clothing|attire|weapons drawn)\b/i;

/**
 * Strip proper names (hero, companions, NPCs) and long prose clauses from
 * untrusted LLM imageTags so CLIP only receives crisp visual Danbooru tags.
 */
export function stripProperNamesFromTags(rawTags = '', properNames = []) {
  const names = (properNames || [])
    .map(n => String(n || '').trim())
    .filter(n => n.length >= 2)
    .map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const nameRe = names.length > 0 ? new RegExp(`\\b(?:${names.join('|')})\\b`, 'gi') : null;

  return String(rawTags || '')
    .split(/[,;\n]+/)
    .map(t => t.trim())
    .filter(Boolean)
    .map(t => (nameRe ? t.replace(nameRe, '').replace(/\s+/g, ' ').trim() : t))
    .filter(t => t.length >= 2 && t.split(/\s+/).length <= 6 && !/[.!?]$/.test(t))
    .join(', ');
}

/**
 * Resolve contradictory SDXL/Illustrious tags while preserving priority order.
 */
export function resolveTagConflicts(tags = [], { feralMode = false, hasDuo = false } = {}) {
  const out = [];
  const seen = new Set();
  let sawNight = false;
  let sawDay = false;

  for (const raw of tags) {
    const tok = String(raw || '').trim();
    if (!tok) continue;
    const lower = tok.toLowerCase().replace(/\s+/g, ' ');
    if (lower === 'break') continue;
    if (feralMode && FERAL_FORBIDDEN_RE.test(lower)) continue;
    if (hasDuo && lower === 'solo') continue;
    if (NIGHT_TAG_RE.test(lower)) {
      if (sawDay) continue;
      sawNight = true;
    } else if (DAY_TAG_RE.test(lower)) {
      if (sawNight) continue;
      sawDay = true;
    }
    const dedupeKey = lower.replace(/^\(([^:]+):[\d.]+\)$/, '$1');
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    out.push(tok);
  }
  return out;
}

/**
 * Deterministic cinematography, expression, lighting & lingering-injury tags
 * derived from live game state and Art Director output.
 */
export function buildCinematographyTags({
  cameraShot = '',
  expression = '',
  lighting = '',
  intensityPhase = '',
  combat = null,
  socialDuel = null,
  activeChase = null,
  activeHeist = null,
  activeSiege = null,
  lingeringInjuries = [],
} = {}) {
  const tags = [];
  const shotKey = String(cameraShot || '').toLowerCase();
  if (CAMERA_SHOT_TAGS[shotKey]) {
    tags.push(CAMERA_SHOT_TAGS[shotKey]);
  } else if (combat?.active) {
    tags.push(CAMERA_SHOT_TAGS.dutch_combat);
  } else if (activeChase?.active) {
    tags.push('dynamic motion blur, pursuit framing, low tracking angle');
  } else if (activeHeist?.active) {
    tags.push('stealthy low-key lighting, shadowed archway framing, chiaroscuro');
  } else if (activeSiege?.active) {
    tags.push('epic wide battlefield vista, smoke plumes, dramatic embers');
  } else if (socialDuel?.active) {
    tags.push('tense over-the-shoulder framing, sharp eye contact');
  } else if (intensityPhase === 'relax') {
    tags.push('calm atmospheric framing, soft rim light');
  }

  if (expression) tags.push(String(expression).trim().slice(0, 60));
  if (lighting) tags.push(String(lighting).trim().slice(0, 70));

  for (const inj of (lingeringInjuries || []).slice(0, 2)) {
    const name = String(inj?.name || '').toLowerCase();
    if (!name) continue;
    if (/rib|torso|chest/.test(name)) tags.push('bandaged torso');
    else if (/scar|head|brow|face/.test(name)) tags.push('faint battle scar');
    else if (/limb|arm|leg/.test(name)) tags.push('splinted bandage');
  }

  return tags.filter(Boolean).join(', ');
}

/**
 * Enforce CLIP's primary 75-token window cleanly (default ~72 word-tokens)
 * so style, subject, identity, expression, and lighting never get pushed out.
 */
export function enforceClipTokenBudget(segments = [], { maxTokens = 96, feralMode = false, hasDuo = false } = {}) {
  const flat = [];
  for (const seg of segments) {
    if (!seg) continue;
    for (const tok of String(seg).split(',')) {
      const clean = tok.trim();
      if (clean) flat.push(clean);
    }
  }
  const resolved = resolveTagConflicts(flat, { feralMode, hasDuo });
  const kept = [];
  let tokenCount = 0;
  for (const tag of resolved) {
    const est = Math.max(1, Math.ceil(tag.split(/\s+/).length * 1.15));
    if (kept.length > 0 && tokenCount + est > maxTokens) break;
    kept.push(tag);
    tokenCount += est;
  }
  return kept.join(', ');
}

/**
 * Targeted anti-drift negative prompt builder layered atop Nova Furry XL defaults.
 */
export function buildSmartNegativePrompt(baseNeg = '', {
  feralMode = false,
  hasDuo = false,
  anatomyMismatch = false,
  correctiveNegTags = '',
  worldMap = false,
} = {}) {
  const extra = [];
  if (!worldMap) extra.push('speech bubble', 'comic panel', 'ui overlay', 'frame border');
  if (feralMode) extra.push('human hands', 'standing upright', 'clothing', 'extra tails');
  if (hasDuo) extra.push('merged bodies', 'cloned faces', 'extra heads');
  if (anatomyMismatch) extra.push('mismatched species anatomy', 'floating limbs');
  if (correctiveNegTags) extra.push(String(correctiveNegTags).trim());

  const merged = [baseNeg, ...extra]
    .filter(Boolean)
    .join(', ')
    .split(',')
    .map(t => t.trim())
    .filter(Boolean);
  return [...new Set(merged)].join(', ');
}

/**
 * Lightweight word-Jaccard novelty score (0..1) between two prose beats
 * to prevent wasted GPU renders on visually repetitive idle turns.
 */
export function computeProseVisualNovelty(currentProse = '', previousProse = '') {
  if (!previousProse) return 1.0;
  const toSet = (s) => new Set((String(s || '').toLowerCase().match(/[a-z]{4,}/g) || []));
  const a = toSet(currentProse);
  const b = toSet(previousProse);
  if (a.size === 0 || b.size === 0) return 1.0;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter += 1;
  const union = a.size + b.size - inter;
  return union > 0 ? Number((1 - inter / union).toFixed(3)) : 1.0;
}
