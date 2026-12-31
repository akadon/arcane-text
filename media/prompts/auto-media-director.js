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
  { re: /\b(?:dagger|knife)\b/i, tag: 'ornate dagger' },
  { re: /\b(?:cylinder|canister)\b/i, tag: 'glowing chrome cylinder' },
  { re: /\b(?:ledger|scroll|parchment|letter|contract)\b/i, tag: 'wax-sealed parchment' },
  { re: /\b(?:strongbox|wooden crate|cargo crate)\b/i, tag: 'ironbound crate' },
  { re: /\b(?:potion|vial|elixir|flask)\b/i, tag: 'glowing glass vial' },
  { re: /\b(?:arcane staff|wizard staff|wand)\b/i, tag: 'carved arcane staff' },
  { re: /\b(?:portal|dimensional rift)\b/i, tag: 'shimmering dimensional rift' },
  { re: /\b(?:goblet|tankard|ale mug)\b/i, tag: 'tavern mug on wooden table' },
  { re: /\b(?:amulet|pendant|talisman)\b/i, tag: 'ornate glowing amulet' },
  { re: /\b(?:brass key|iron key|skeleton key)\b/i, tag: 'antique brass key' },
  { re: /\b(?:notice board|guild board|bounty board|poster)\b/i, tag: 'wooden guild notice board with pinned parchments' },
  { re: /\b(?:tavern counter|shop counter)\b/i, tag: 'worn wooden counter' },
  { re: /\b(?:market stall|merchant cart|wagon)\b/i, tag: 'canopy market stall' },
  { re: /\b(?:stone fountain|water fountain)\b/i, tag: 'carved stone fountain' },
  { re: /\b(?:campfire|hearth|fireplace|brazier)\b/i, tag: 'flickering hearth firelight' },
  { re: /\b(?:unrolled map|blueprint|star chart)\b/i, tag: 'unrolled inked map' },
  { re: /\b(?:data-?chip|terminal|console|visor|hologram)\b/i, tag: 'glowing holographic data terminal' },
];

const STORY_ACTION_PATTERNS = [
  { re: /\b(?:inspect|examin|stud(?:y|ies|ied)|peer|scrutiniz)\w*/i, tag: 'leaning in closely, examining focal object', feralOk: true },
  { re: /\b(?:talk|speak|ask|question|negotiat|haggle|whisper|convers|argu)\w*/i, tag: 'engaged in conversation, expressive hand gesture', feralOk: false },
  { re: /\b(?:hand(?:s|ed|ing)?|slide[sd]?|pass(?:es|ed|ing)?|offer(?:s|ed|ing)?|accept)\w*/i, tag: 'exchanging object across foreground', feralOk: false },
  { re: /\b(?:kneel|crouch|duck|hide|hiding|creep|sneak|slip past)\w*/i, tag: 'crouched stealthy posture, peeking from cover', feralOk: true },
  { re: /\b(?:open|unlock|pry|prying|force open|push(?:es|ed)? open)\w*/i, tag: 'reaching out to open latch', feralOk: false },
  { re: /\b(?:read|reading|flip(?:s|ped)? through|unroll)\w*/i, tag: 'holding open parchment, focused gaze', feralOk: false },
  { re: /\b(?:cast|channel|conjure|summon|incant)\w*/i, tag: 'casting glowing arcane spell, outstretched hand', feralOk: false },
  { re: /\b(?:run|sprint|chase|flee|leap|vault|climb)\w*/i, tag: 'dynamic mid-motion stride, windswept cloak', feralOk: false },
  { re: /\b(?:draw|drawn|unsheath|aim|aiming|nock|brace)\w*/i, tag: 'weapon raised at the ready, tense stance', feralOk: false },
  { re: /\b(?:sit|sitting|seated|lean(?:s|ed|ing)? against|rest(?:s|ing)?)\w*/i, tag: 'relaxed seated pose, ambient storytelling', feralOk: true },
];

const NPC_TRAIT_RE = /\b(fox[- ]eared|wolf[- ]eared|cat[- ]eared|elf|elven|dwarf|dwarven|orc|goblin|synth|android|cybernetic|armored|cloaked|hooded|robed|silver[- ]eyed|scarred|bearded|merchant|guard|warden|courier|innkeeper|blacksmith|alchemist|priest|scholar|rogue|thief|noble|captain|witch|mage|bartender|clerk|kitsune|lupine|felinid|drakkin|aven)\b/gi;

/**
 * Extract concrete visual storytelling cues from the latest prose & live world state:
 * interacting NPCs/enemies mentioned in the beat, concrete pose/action verbs, and focal props.
 */
export function extractStoryMomentTags(prose = '', state = {}) {
  const text = String(prose || '').trim();
  if (!text) return { tags: '', hasOtherCharacters: false, npcTags: [], actionTags: [], propTags: [] };
  const lower = text.toLowerCase();

  const npcTags = [];
  const seenNpc = new Set();
  const addNpcVisual = (rawDesc = '', fallbackRole = '') => {
    const matches = String(rawDesc || '').match(NPC_TRAIT_RE) || [];
    const traits = [...new Set(matches.map(m => m.toLowerCase()))].slice(0, 3);
    const label = traits.length > 0 ? traits.join(' ') : fallbackRole;
    if (label && !seenNpc.has(label) && npcTags.length < 2) {
      seenNpc.add(label);
      npcTags.push(label);
    }
  };

  for (const [name, mem] of Object.entries(state?.npcMemory || {})) {
    if (!name || name.length < 2) continue;
    if (lower.includes(name.toLowerCase())) {
      addNpcVisual(`${mem?.role || ''} ${mem?.appearance || ''} ${mem?.notes || ''}`, 'fantasy npc');
    }
  }
  for (const npc of (state?.codex?.npcs || [])) {
    if (!npc?.name || npc.name.length < 2) continue;
    if (lower.includes(String(npc.name).toLowerCase())) {
      addNpcVisual(`${npc.role || ''} ${npc.description || ''} ${npc.species || ''}`, 'fantasy npc');
    }
  }
  for (const foe of (state?.combat?.enemies || [])) {
    if (!foe || foe.defeated || (foe.hp ?? 1) <= 0) continue;
    addNpcVisual(`${foe.name || ''} ${foe.species || ''} ${foe.description || ''}`, 'hostile enemy');
  }
  if (npcTags.length === 0) {
    const inlineTraits = text.match(NPC_TRAIT_RE) || [];
    const uniq = [...new Set(inlineTraits.map(t => t.toLowerCase()))];
    if (uniq.length >= 1 && /["“”]|\b(?:says?|asks?|warns?|calls?|mutters?|replies?|greets?|hands?|glances?|faces?)\b/i.test(text)) {
      npcTags.push(uniq.slice(0, 3).join(' '));
    }
  }

  const feralMode = Boolean(state?.feralMode);
  const actionTags = [];
  for (const spec of STORY_ACTION_PATTERNS) {
    if (feralMode && !spec.feralOk) continue;
    if (spec.re.test(text) && actionTags.length < 2) actionTags.push(spec.tag);
  }

  const propTags = [];
  for (const spec of STORY_PROP_PATTERNS) {
    if (spec.re.test(text) && propTags.length < 3) propTags.push(spec.tag);
  }

  const hasOtherCharacters = npcTags.length > 0;
  const combined = [...actionTags, ...npcTags.map(t => `interacting with ${t}`), ...propTags];
  return {
    tags: [...new Set(combined)].join(', '),
    hasOtherCharacters,
    npcTags,
    actionTags,
    propTags,
  };
}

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

  const moment = extractStoryMomentTags(prose, state);
  const autoTags = [artMeta.imageTags || '', moment.tags].filter(Boolean).join(', ');
  return {
    cameraShot,
    expression: artMeta.expression || '',
    lighting: artMeta.lighting || '',
    imageTags: autoTags,
    propTags: moment.propTags,
    hasOtherCharacters: moment.hasOtherCharacters,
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
