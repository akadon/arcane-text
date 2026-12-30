/**
 * Story-Reactive Automatic Media Director (strictly acyclic leaf under media/prompts/).
 * Decides automatically when to paint scenes, portraits, and world maps directly from
 * live story progression — zero manual prompts, tags, or Paint button clicks required.
 */

import { computeProseVisualNovelty } from './prompt-tuner.js';

const VISUAL_ACTION_RE = /\b(strike|slash|leap|crash|shatter|dodge|sprint|climb|charge|explode|ignite|collapse|parry|flee|ambush)\b/i;
const VISUAL_MAGIC_RE = /\b(glow|shimmer|spell|rune|foxfire|portal|flame|lightning|hex|aura|arcane|beam|ethereal|crystal|ward)\b/i;
const VISUAL_DISCOVERY_RE = /\b(vault|cylinder|relic|secret|blood|map|altar|door opens|chest|strongbox|inscription|statue|ruin|ledger|hidden)\b/i;
const VISUAL_EMOTION_RE = /\b(embrace|kiss|blush|tears|whisper|lean close|eyes widen|gasp|tremble|smile warmly|snarl|glare)\b/i;

const STORY_PROP_PATTERNS = [
  { re: /\blantern\b/i, tag: 'glowing brass lantern' },
  { re: /\b(?:sword|blade|rapier)\b/i, tag: 'gleaming sword' },
  { re: /\bdagger|knife\b/i, tag: 'ornate dagger' },
  { re: /\bcylinder|canister\b/i, tag: 'glowing chrome cylinder' },
  { re: /\bledger|scroll|parchment|letter\b/i, tag: 'wax-sealed parchment scroll' },
  { re: /\bchest|strongbox|crate\b/i, tag: 'ironbound wooden chest' },
  { re: /\bpotion|vial|elixir|flask\b/i, tag: 'glowing glass vial' },
  { re: /\bstaff|wand\b/i, tag: 'carved arcane staff' },
  { re: /\bportal|rift\b/i, tag: 'shimmering dimensional rift' },
  { re: /\bgoblet|mug|ale|cup\b/i, tag: 'tavern mug on wooden table' },
  { re: /\bcollar|amulet|pendant|ring\b/i, tag: 'ornate glowing amulet' },
  { re: /\bkey\b/i, tag: 'antique brass key' },
];

const SHOT_CYCLE = ['wide_establishing', 'medium_action', 'close_up', 'medium_action'];

/**
 * Automatically decide whether the current story beat deserves a fresh illustration.
 * Under 'dynamic' (default), generates frequently and organically on every meaningful
 * narrative, visual, social, atmospheric, or rhythmic beat (at least every 2 turns).
 */
export function evaluateAutoSceneTrigger({
  prose = '',
  previousProse = '',
  state = {},
  previousMeta = null,
  cadence = 'dynamic',
  milestoneMeta = {},
} = {}) {
  if (!String(prose || '').trim()) return { shouldPaint: false, score: 0, reasons: ['empty'] };
  if (milestoneMeta.force) return { shouldPaint: true, score: 10, reasons: ['forced'] };
  if (cadence === 'manual') return { shouldPaint: false, score: 0, reasons: ['manual'] };
  if (cadence === 'every_turn') return { shouldPaint: true, score: 6, reasons: ['every_turn'] };

  const turn = Number(state.turn || 0);
  const isOpening = turn <= 1;
  const locChanged = Boolean(milestoneMeta.locationChanged || (previousMeta?.location && previousMeta.location !== state.currentLocation));
  const weatherChanged = Boolean(previousMeta?.weather && previousMeta.weather !== state.weather);
  const timeChanged = Boolean(previousMeta?.timeOfDay && previousMeta.timeOfDay !== state.timeOfDay);
  const formChanged = Boolean(milestoneMeta.formChanged);
  const clockClimax = Boolean(milestoneMeta.clockClimax);
  const combatActive = Boolean(state.combat?.active);
  const specialEncounter = Boolean(state.activeChase?.active || state.activeHeist?.active || state.activeSiege?.active || state.socialDuel?.active);
  const npcCount = Object.keys(state.npcMemory || {}).length;
  const newNpc = Boolean(previousMeta && npcCount > (previousMeta.npcCount || 0));
  const hasCompanionInScene = (state.companions || []).some(c => c?.name && String(prose).toLowerCase().includes(String(c.name).toLowerCase()));
  const turnsSinceLast = previousMeta ? Math.max(0, turn - Number(previousMeta.turn || 0)) : 99;
  const novelty = computeProseVisualNovelty(prose, previousProse);

  let score = 0;
  const reasons = [];

  if (isOpening) { score += 5; reasons.push('opening'); }
  if (locChanged) { score += 4; reasons.push('location'); }
  if (formChanged) { score += 4; reasons.push('form'); }
  if (clockClimax) { score += 3; reasons.push('climax'); }
  if (combatActive) { score += 3; reasons.push('combat'); }
  if (specialEncounter) { score += 3; reasons.push('encounter'); }
  if (weatherChanged) { score += 2; reasons.push('weather'); }
  if (timeChanged) { score += 2; reasons.push('time'); }
  if (newNpc) { score += 2; reasons.push('new_npc'); }
  if (hasCompanionInScene) { score += 1; reasons.push('companion'); }
  if ((state.lingeringInjuries || []).length > 0 && previousMeta && (state.lingeringInjuries.length > (previousMeta.injuryCount || 0))) {
    score += 2;
    reasons.push('injury');
  }
  if (milestoneMeta.imageChanged === true) { score += 2; reasons.push('art_director'); }

  // Classic milestones mode stops here (threshold >= 2)
  if (cadence === 'milestones') {
    if (milestoneMeta.imageChanged === false && !isOpening && !locChanged && !formChanged) {
      return { shouldPaint: false, score: -1, reasons: ['static'] };
    }
    return { shouldPaint: score >= 2, score, reasons };
  }

  // Story-Reactive Auto ('dynamic'): inspect prose for rich visual storytelling beats
  if (VISUAL_ACTION_RE.test(prose)) { score += 2; reasons.push('action_beat'); }
  if (VISUAL_MAGIC_RE.test(prose)) { score += 2; reasons.push('magic_beat'); }
  if (VISUAL_DISCOVERY_RE.test(prose)) { score += 2; reasons.push('discovery_beat'); }
  if (VISUAL_EMOTION_RE.test(prose)) { score += 2; reasons.push('emotional_beat'); }
  if (turnsSinceLast >= 2 && novelty >= 0.25) { score += 2; reasons.push('story_rhythm'); }
  if (novelty < 0.2 && !isOpening && !locChanged && !formChanged && turnsSinceLast < 3) {
    score -= 2;
    reasons.push('low_novelty');
  }

  return { shouldPaint: score >= 2, score, reasons };
}

/**
 * Automatically derive varied camera framing, lighting, expression, and story prop tags
 * directly from the prose & game state so consecutive scenes feel cinematic and distinct.
 */
export function deriveAutoVisualDirection({ prose = '', state = {}, lastShot = '', artMeta = {} } = {}) {
  let cameraShot = artMeta.cameraShot || '';
  if (!cameraShot) {
    if (state.combat?.active || state.activeChase?.active) {
      cameraShot = 'dutch_combat';
    } else if (state.activeSiege?.active || state.activeHeist?.active) {
      cameraShot = 'overhead_tactical';
    } else if (state.socialDuel?.active || VISUAL_EMOTION_RE.test(prose)) {
      cameraShot = 'close_up';
    } else if ((state.turn || 0) <= 1 || artMeta.locationChanged) {
      cameraShot = 'wide_establishing';
    } else {
      const idx = Math.max(0, SHOT_CYCLE.indexOf(lastShot));
      cameraShot = SHOT_CYCLE[(idx + 1) % SHOT_CYCLE.length];
    }
  }

  const propTags = [];
  for (const spec of STORY_PROP_PATTERNS) {
    if (spec.re.test(prose) && propTags.length < 3) {
      propTags.push(spec.tag);
    }
  }

  const autoTags = [artMeta.imageTags || '', ...propTags].filter(Boolean).join(', ');
  return {
    cameraShot,
    expression: artMeta.expression || '',
    lighting: artMeta.lighting || '',
    imageTags: autoTags,
    propTags,
  };
}

/**
 * Decide whether the Living World Atlas should automatically paint a realm map
 * without the player clicking "Paint Map".
 */
export function shouldAutoPaintWorldMap(state = {}, lastChartedCount = 0) {
  if (!state?.gameStarted || state.guidedMode) return false;
  const charted = Object.values(state.worldGraph?.nodes || {}).filter(n => n?.status === 'charted').length;
  if (!state.worldMapArt && charted >= 3) return true;
  if (state.worldMapArt && lastChartedCount > 0 && charted >= lastChartedCount + 3) return true;
  return false;
}
