import { IMAGE_STYLES } from './image-settings.js';
import { isFullFeralForm } from '../comfy/render-profiles';
import { inferSpeciesTags, inferSpeciesTexture, extractFeralColorCues } from './portraits.js';
import { proseToBooruTags } from './composition.js';
import { compileAnatomyBooruTags } from '../../engine/world/anatomy-graph';
import { heroIsFeral } from '../../engine/world/hero-continuity.js';

const PRESERVE_UNDERSCORE_RE = /^(?:score_\d(?:_up)?|source_(?:furry|anime|cartoon|pony)|rating_(?:safe|questionable))$/i;
const FERAL_CONFLICT_TAG_RE = /\b(anthro|bipedal|humanoid|standing|upright|1boy|1girl|hooded|cloak|tunic|armor|boots|pants|robe|clothes|clothing|attire)\b/i;
const CLOSE_FRAMING_RE = /\b(close[- ]?up|headshot|upper body|bust shot|cowboy shot|face focus)\b/i;
const WIDE_FRAMING_RE = /\b(full body|full figure|wide shot|long shot|establishing shot)\b/i;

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

/**
 * Deduplicate and resolve framing conflicts across ordered prompt buckets so core
 * subject, pose, and GM scene tags land inside CLIP's first ~75-token window.
 */
export function finalizePromptTags(segments = [], options = {}) {
  const explicitTags = String(options.explicitTags || '');
  const preferClose = CLOSE_FRAMING_RE.test(explicitTags);
  const preferWide = !preferClose && WIDE_FRAMING_RE.test(explicitTags);
  const seen = new Set();
  const out = [];

  for (const seg of segments) {
    if (!seg) continue;
    const tokens = String(seg).split(',').map(t => t.trim()).filter(Boolean);
    for (const tok of tokens) {
      const norm = tok.toLowerCase().replace(/\s+/g, ' ');
      if (!norm || norm === 'break') continue;
      if (preferClose && WIDE_FRAMING_RE.test(norm) && !CLOSE_FRAMING_RE.test(norm)) continue;
      if (preferWide && CLOSE_FRAMING_RE.test(norm) && !WIDE_FRAMING_RE.test(norm)) continue;
      const dedupeKey = norm.replace(/^\(([^:]+):[\d.]+\)$/, '$1');
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      out.push(tok);
    }
  }
  return out.join(', ');
}

export function scoreSceneVisualDelta({
  locationChanged = false,
  formChanged = false,
  clockClimax = false,
  combatActive = false,
  hasCompanion = false,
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
  if (hasCompanion) { score += 1; reasons.push('companion'); }
  if (imageChanged === true) { score += 2; reasons.push('gm_flag'); }
  if (imageChanged === false) { score -= 4; reasons.push('static'); }
  return { score, shouldPaint: score >= 2, reasons };
}

export function generateSceneImagePrompt(scene, character, location, weather, style = IMAGE_STYLES[0].prompt, form = '', customTags = '', identityAnchor = '', companions = [], extra = {}) {
  const fullFeral = isFullFeralForm(form) || extra?.imageMode === 'feral';
  const speciesTags = fullFeral ? '' : inferSpeciesTags(form);
  const textureTags = inferSpeciesTexture(form);
  const booruSceneTags = proseToBooruTags(scene, location, weather, form, extra);
  const lowerScene = String(scene || '').toLowerCase();
  const activeDuo = (companions || []).find(c => c?.name && lowerScene.includes(String(c.name).toLowerCase()));
  const sexRaw = String(extra?.sex || '').toLowerCase();
  const sexTag = sexRaw === 'male' ? 'male' : sexRaw === 'female' ? 'female' : '';
  const cleanCustomTags = sanitizeGmImageTags(customTags, {
    feralMode: fullFeral,
    hasDuo: Boolean(activeDuo),
    maxLen: 280,
  });

  // Priority order for CLIP 75-token window:
  // 1. Quality preamble -> 2. Subject & species -> 3. Identity & anatomy -> 4. GM pose/action tags -> 5. Companion -> 6. Biome/lighting -> 7. Finishers
  const parts = [style];

  if (fullFeral) {
    parts.push(`no humans, animal focus, (feral:1.4), (quadruped:1.4), ${form}, four legs, standing on all fours`);
    const feralCues = extractFeralColorCues(identityAnchor);
    if (feralCues) parts.push(feralCues);
    if (/nine|kitsune/i.test(`${form} ${extra?.formDescription || ''}`)) parts.push('nine flowing ember-tipped tails');
    if (/spirit|disembodied|ghost/i.test(`${form} ${extra?.formDescription || ''}`)) parts.push('ethereal translucent animal spirit, glowing ember aura');
  } else if (character) {
    const currentForm = String(form || '').replace(/\s+/g, ' ').trim();
    const subjectLead = activeDuo
      ? (sexTag ? `duo, 2characters, ${sexTag}` : 'duo, 2characters')
      : (sexTag ? `solo, ${sexTag}` : 'solo');
    parts.push(`${subjectLead}, ${character}${speciesTags ? `, ${speciesTags}` : currentForm ? `, ${currentForm}` : ''}`);
  } else if (speciesTags) {
    parts.push(speciesTags);
  }
  if (!fullFeral && identityAnchor) parts.push(String(identityAnchor).replace(/\s+/g, ' ').slice(0, 140));
  if (extra?.formDescription) {
    const rawDesc = String(extra.formDescription).replace(/\s+/g, ' ').trim().slice(0, 110);
    const descClean = fullFeral
      ? rawDesc.replace(/\b(anthro|biped|humanoid|hands?|upright|human|clothes|clothing|cloak|hooded|tunic|boots|scarf|robe|armor|mage|warrior)\w*/gi, '').replace(/\s+/g, ' ').trim()
      : rawDesc;
    if (descClean) parts.push(descClean);
  }
  if (!fullFeral && extra?.characterClass && !/bathhouse|hot spring|soak|swim/i.test(lowerScene)) {
    parts.push(`${extra.characterClass} adventure attire`);
  }
  if (!fullFeral && extra?.bodyAnatomy?.mutations?.length > 0) {
    const mutTags = compileAnatomyBooruTags(extra.bodyAnatomy, { form }).join(', ');
    if (mutTags) parts.push(mutTags);
  }
  if (extra?.visualNotes) {
    const cleanVisualNotes = sanitizeGmImageTags(extra.visualNotes, {
      feralMode: fullFeral,
      hasDuo: Boolean(activeDuo),
      maxLen: 120,
    });
    if (cleanVisualNotes) parts.push(cleanVisualNotes);
  }
  if (cleanCustomTags) parts.push(cleanCustomTags);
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

  return finalizePromptTags(parts, { explicitTags: cleanCustomTags });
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
      combat: state?.combat,
      zoneChemistry: state?.zoneChemistry,
      imageMode: heroIsFeral(state?.character) ? 'feral' : (lastEntry?.imageMode || ''),
    },
  );
}
