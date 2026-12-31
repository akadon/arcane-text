import { IMAGE_STYLES } from './image-settings.js';
import { isFullFeralForm } from '../comfy/render-profiles';
import { extractFeralColorCues } from './portraits.js';
import { inferSpeciesTags, inferSpeciesTexture, finalizePromptTags } from './species-tags.js';
import { proseToBooruTags } from './composition.js';
import { compileAnatomyBooruTags } from '../../engine/world/anatomy-graph';
import { heroIsFeral } from '../../engine/world/hero-continuity.js';
import { buildCinematographyTags, enforceClipTokenBudget, computeProseVisualNovelty } from './prompt-tuner.js';
import { extractStoryMomentTags } from './auto-media-director.js';

const PRESERVE_UNDERSCORE_RE = /^(?:score_\d(?:_up)?|source_(?:furry|anime|cartoon|pony)|rating_(?:safe|questionable))$/i;
const FERAL_CONFLICT_TAG_RE = /\b(anthro|bipedal|humanoid|standing|upright|1boy|1girl|hooded|cloak|tunic|armor|boots|pants|robe|clothes|clothing|attire)\b/i;

/**
 * Clean untrusted GM or user-edited booru tags:
 * - converts underscores to spaces (keeping Pony score_/source_ tokens)
 * - removes stray ( ) [ ] : weight syntax that can corrupt ComfyUI conditioning
 * - strips conflicts with feral/duo modes and deduplicates case-insensitively
 */
export function sanitizeGmImageTags(rawTags = '', options = {}) {
  const maxLen = Math.max(40, Math.min(400, Number(options.maxLen) || 280));
  const items = String(rawTags || '')
    .split(/[,;\n]+/)
    .map(t => t.trim())
    .filter(Boolean);
  const seen = new Set();
  const clean = [];
  for (const raw of items) {
    let tag = raw
      .replace(/[()[\]{}]/g, '')
      .replace(/:/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!tag) continue;
    if (!PRESERVE_UNDERSCORE_RE.test(tag)) {
      tag = tag.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
    }
    const lower = tag.toLowerCase();
    if (lower === 'break') continue;
    if (lower === 'muzzle') tag = 'snout';
    if (options.feralMode && FERAL_CONFLICT_TAG_RE.test(lower)) continue;
    if (options.hasDuo && lower === 'solo') continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(tag);
  }
  let out = clean.join(', ');
  if (out.length > maxLen) {
    out = out.slice(0, maxLen).replace(/,?\s*[^,]*$/, '').trim();
  }
  return out;
}

export { finalizePromptTags };

export function scoreSceneVisualDelta({
  locationChanged = false,
  formChanged = false,
  clockClimax = false,
  combatActive = false,
  hasCompanion = false,
  weatherChanged = false,
  timeChanged = false,
  injuryGained = false,
  specialEncounter = false,
  prose = '',
  previousProse = '',
  imageChanged = undefined,
  isOpening = false,
} = {}) {
  let score = 0;
  const reasons = [];
  if (isOpening) { score += 4; reasons.push('opening'); }
  if (locationChanged) { score += 4; reasons.push('location'); }
  if (formChanged) { score += 4; reasons.push('form'); }
  if (clockClimax) { score += 3; reasons.push('climax'); }
  if (combatActive) { score += 2; reasons.push('combat'); }
  if (specialEncounter) { score += 2; reasons.push('encounter'); }
  if (weatherChanged) { score += 1; reasons.push('weather'); }
  if (timeChanged) { score += 1; reasons.push('time'); }
  if (injuryGained) { score += 2; reasons.push('injury'); }
  if (hasCompanion) { score += 1; reasons.push('companion'); }
  if (imageChanged === true) { score += 2; reasons.push('gm_flag'); }
  if (imageChanged === false) { score -= 4; reasons.push('static'); }
  if (prose && previousProse && !isOpening && !locationChanged && !formChanged) {
    const novelty = computeProseVisualNovelty(prose, previousProse);
    if (novelty < 0.28) { score -= 2; reasons.push('low_novelty'); }
  }
  return { score, shouldPaint: score >= 2, reasons };
}

export function generateSceneImagePrompt(scene, character, location, weather, style = IMAGE_STYLES[0].prompt, form = '', customTags = '', identityAnchor = '', companions = [], extra = {}) {
  const fullFeral = isFullFeralForm(form) || extra?.imageMode === 'feral';
  const speciesTags = fullFeral ? '' : inferSpeciesTags(form);
  const textureTags = inferSpeciesTexture(form);
  const booruSceneTags = proseToBooruTags(scene, location, weather, form, extra);
  const lowerScene = String(scene || '').toLowerCase();
  const activeDuo = (companions || []).find(c => c?.name && lowerScene.includes(String(c.name).toLowerCase()));
  const moment = extractStoryMomentTags(scene, {
    npcMemory: extra?.npcMemory,
    codex: extra?.codex,
    combat: extra?.combat,
    feralMode: fullFeral,
  });
  const hasMultipleChars = Boolean(activeDuo || moment.hasOtherCharacters);
  const sexRaw = String(extra?.sex || '').toLowerCase();
  const sexTag = sexRaw === 'male' ? 'male' : sexRaw === 'female' ? 'female' : '';
  const cleanCustomTags = sanitizeGmImageTags(customTags, {
    feralMode: fullFeral,
    hasDuo: hasMultipleChars,
    maxLen: 280,
  });
  const cleanMomentTags = sanitizeGmImageTags(moment.tags, {
    feralMode: fullFeral,
    hasDuo: hasMultipleChars,
    maxLen: 180,
  });

  // Priority order for CLIP 75-token window:
  // 1. Style -> 2. Subject & species -> 3. THIS TURN's exact story moment (LLM tags + extracted action/NPC/props)
  // -> 4. Identity & cinematography -> 5. Companion -> 6. Venue/weather/lighting -> 7. Finishers
  const parts = [style];

  if (fullFeral) {
    const cleanFeralForm = String(form || 'feral animal')
      .replace(/\b(?:human|early|hex[- ]?change|anthro|biped|upright)\b/gi, '')
      .replace(/[()]/g, '')
      .replace(/\s+/g, ' ')
      .trim() || 'feral fox';
    parts.push(`no humans, animal focus, (feral:1.4), (quadruped:1.4), ${cleanFeralForm}, four legs, standing on all fours`);
    if (!cleanCustomTags) {
      const rawCues = extractFeralColorCues(identityAnchor);
      const cleanCues = String(rawCues || '')
        .replace(/\b(?:striking silhouette|ornate guild sigil clasp|guild sigil|clasp|cloak|armor|tunic|warrior build|adventurer build)\b/gi, '')
        .replace(/\.\s*/g, ', ')
        .replace(/,\s*,+/g, ', ')
        .replace(/^,\s*|,\s*$/g, '')
        .trim();
      if (cleanCues) parts.push(cleanCues);
    }
    if (/nine|kitsune/i.test(`${form} ${extra?.formDescription || ''}`)) parts.push('nine flowing ember-tipped tails');
    if (/spirit|disembodied|ghost/i.test(`${form} ${extra?.formDescription || ''}`)) parts.push('ethereal translucent animal spirit, glowing ember aura');
  } else if (character) {
    const currentForm = String(form || '').replace(/\s+/g, ' ').trim();
    const subjectLead = hasMultipleChars
      ? (sexTag ? `2characters, ${sexTag}` : '2characters')
      : (sexTag ? `solo, ${sexTag}` : 'solo');
    parts.push(`${subjectLead}, ${character}${speciesTags ? `, ${speciesTags}` : currentForm ? `, ${currentForm}` : ''}`);
  } else if (speciesTags) {
    parts.push(speciesTags);
  }
  if (cleanCustomTags) parts.push(cleanCustomTags);
  if (!cleanCustomTags && cleanMomentTags) parts.push(cleanMomentTags);
  if (!fullFeral && identityAnchor) parts.push(String(identityAnchor).replace(/\s+/g, ' ').slice(0, 120));
  if (extra?.formDescription && !cleanCustomTags) {
    const rawDesc = String(extra.formDescription).replace(/\s+/g, ' ').trim().slice(0, 100);
    const descClean = fullFeral
      ? rawDesc.replace(/\b(anthro|biped|humanoid|hands?|upright|human|clothes|clothing|cloak|hooded|tunic|boots|scarf|robe|armor|mage|warrior)\w*/gi, '').replace(/\s+/g, ' ').trim()
      : rawDesc;
    if (descClean) parts.push(descClean);
  }
  if (!fullFeral && extra?.characterClass && !cleanCustomTags && !/bathhouse|hot spring|soak|swim/i.test(lowerScene)) {
    parts.push(`${extra.characterClass} attire`);
  }
  if (!fullFeral && extra?.bodyAnatomy?.mutations?.length > 0) {
    const mutTags = compileAnatomyBooruTags(extra.bodyAnatomy, { form }).join(', ');
    if (mutTags) parts.push(mutTags);
  }
  if (extra?.visualNotes) {
    const cleanVisualNotes = sanitizeGmImageTags(extra.visualNotes, {
      feralMode: fullFeral,
      hasDuo: hasMultipleChars,
      maxLen: 120,
    });
    if (cleanVisualNotes) parts.push(cleanVisualNotes);
  }
  const cinemaTags = buildCinematographyTags({
    cameraShot: extra?.cameraShot,
    expression: extra?.expression,
    lighting: extra?.lighting,
    intensityPhase: extra?.intensityPhase,
    combat: extra?.combat,
    socialDuel: extra?.socialDuel,
    activeChase: extra?.activeChase,
    activeHeist: extra?.activeHeist,
    activeSiege: extra?.activeSiege,
    lingeringInjuries: extra?.lingeringInjuries,
  });
  if (cinemaTags) parts.push(cinemaTags);
  if (textureTags) parts.push(textureTags);
  if (activeDuo) {
    const duoSpecies = inferSpeciesTags(activeDuo.species || activeDuo.description || '');
    parts.push(`together with ${activeDuo.name}${duoSpecies ? `, ${duoSpecies}` : ''}${activeDuo.coat ? `, ${activeDuo.coat}` : ''}`);
  }
  const cleanSceneTags = fullFeral
    ? booruSceneTags.replace(/\b(?:weapons drawn|adventure attire|cloak|armor|tunic)\b,?\s*/gi, '').replace(/,\s*,/g, ',').trim()
    : booruSceneTags;
  parts.push(cleanSceneTags);
  if (location) parts.push(`scenery, ${location}`);
  parts.push('detailed background, depth of field, volumetric lighting');

  const finalized = finalizePromptTags(parts, { explicitTags: cleanCustomTags });
  return enforceClipTokenBudget([finalized], { maxTokens: 112, feralMode: fullFeral, hasDuo: hasMultipleChars });
}

export function currentScenePrompt(state, styleId = 'painterly') {
  const style = IMAGE_STYLES.find(s => s.id === styleId) || IMAGE_STYLES[0];
  const lastEntry = [...(state?.history || [])]
    .reverse()
    .find(entry => entry.type === 'narration') || null;
  const narration = lastEntry?.text || '';
  const formOrRace = state?.character?.form || state?.character?.race || '';
  return generateSceneImagePrompt(
    narration,
    state?.character?.name,
    state?.currentLocation,
    state?.weather,
    style.prompt,
    formOrRace,
    lastEntry?.imageTags || '',
    state?.character?.portraitIdentity || state?.character?.visualLock || '',
    state?.companions || [],
    {
      sex: state?.character?.sex,
      characterClass: state?.character?.class,
      timeOfDay: state?.timeOfDay,
      formDescription: state?.character?.formDescription || '',
      visualNotes: state?.character?.visualNotes || '',
      bodyAnatomy: state?.bodyAnatomy,
      npcMemory: state?.npcMemory,
      codex: state?.codex,
      combat: state?.combat,
      zoneChemistry: state?.zoneChemistry,
      imageMode: heroIsFeral(state?.character) ? 'feral' : (lastEntry?.imageMode || ''),
    },
  );
}
