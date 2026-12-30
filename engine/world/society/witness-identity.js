// Pure witness-scoped hero identity tracker ("Does Maren know Cinder is Ron?").
// Tracks what name & posture each NPC last witnessed so transformed/renamed heroes
// are not magically recognized by NPCs who never saw the change.

import { heroIsFeral } from '../hero-continuity.js';

const PARTIAL_HYBRID_RE = /\b(fox[- ]eared|cat[- ]eared|wolf[- ]eared|lynx[- ]eared|wolf[- ]marked|fey[- ]touched|circuit[- ]veined|gill[- ]marked|scale[- ]kissed|kemonomimi)\b/i;
const ANTHRO_FORM_RE = /\b(kitsune|foxfolk|vixen|wolfkin|lupine|felinid|lynx|panther|drakkin|dragon|wyvern|stagkin|aven|griffin|siren|tidekin|dryad|synth|cyborg|anthro|beastfolk|hybrid|half-fox)\b/i;

export function heroPosture(character = {}) {
  const form = String(character?.form || '').trim();
  if (/disembodied|spirit|ghost|ethereal/i.test(form)) return 'ethereal';
  if (heroIsFeral(character)) return 'quadruped';
  if (form && PARTIAL_HYBRID_RE.test(form)) return 'kemonomimi';
  if (form && !/^(human|original|normal|true|mortal|baseline)$/i.test(form)) {
    return ANTHRO_FORM_RE.test(form) ? 'anthro' : 'transformed';
  }
  if (ANTHRO_FORM_RE.test(String(character?.race || ''))) return 'anthro';
  return 'humanoid';
}

export function snapshotHeroIdentity(character = {}) {
  const form = String(character?.form || '').trim();
  return {
    knownName: String(character?.name || 'Wanderer').trim() || 'Wanderer',
    lastSeenPosture: heroPosture(character),
    lastSeenForm: form || 'baseline',
  };
}

export function describeWitnessIdentityGap(npcName, npcMem = {}, character = {}) {
  const seen = npcMem?.knownHeroIdentity;
  if (!seen || typeof seen !== 'object') return '';
  const currentName = String(character?.name || 'Wanderer').trim() || 'Wanderer';
  const currentPosture = heroPosture(character);
  const nameDiff = Boolean(seen.knownName && seen.knownName.toLowerCase() !== currentName.toLowerCase());
  const postureDiff = Boolean(seen.lastSeenPosture && seen.lastSeenPosture !== currentPosture);
  if (!nameDiff && !postureDiff) return '';
  const who = npcName ? `${npcName} last knew` : 'Last knew';
  return `${who} this traveler as ${seen.knownName} (${seen.lastSeenPosture}); they now appear as ${currentName} (${currentPosture}) — do NOT recognize them unless they reveal themselves or show a clear tell.`;
}
