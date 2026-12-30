import { getComfySettings } from './render-settings.js';
import { findSpeciesEntry, inferSpeciesTexture } from './species-tags.js';

export function proseToBooruTags(prose = '', location = '', weather = '', formOrRace = '', extra = {}) {
  const locLower = String(location || '').toLowerCase();
  const src = `${prose || ''} ${location || ''} ${weather || ''}`.toLowerCase();
  const formLower = String(formOrRace || '').toLowerCase();
  const wetSurfaceTag = /\b(?:drakkin|dragon|wyvern|scalie|siren|shark|aquatic)\b/.test(formLower)
    ? 'wet scales'
    : /\b(?:aven|griffin|avian|bird|raven|owl)\b/.test(formLower)
      ? 'wet feathers'
      : /\b(?:kitsune|fox|wolf|felinid|lynx|panther|cat|tiger|lion|stagkin|furry|anthro)\b/.test(formLower)
        ? 'wet fur'
        : 'glistening rain';
  const tags = [];

  // Lighting & Atmosphere (prose first, then world clock timeOfDay fallback)
  let hasTimeLighting = false;
  if (/\b(?:night|midnight|moon|starlight)\b/.test(src)) {
    tags.push('night', 'moonlight', 'dramatic shadows');
    hasTimeLighting = true;
  } else if (/\b(?:dusk|evening|sunset|twilight)\b/.test(src)) {
    tags.push('twilight', 'warm lantern glow');
    hasTimeLighting = true;
  } else if (/\b(?:morning|dawn)\b/.test(src)) {
    tags.push('morning light', 'sunbeams');
    hasTimeLighting = true;
  }
  if (!hasTimeLighting && extra?.timeOfDay) {
    const tod = String(extra.timeOfDay).toLowerCase();
    if (tod === 'night') tags.push('night', 'moonlight', 'dramatic shadows');
    else if (tod === 'evening' || tod === 'dusk') tags.push('golden twilight', 'warm lantern glow');
    else if (tod === 'morning' || tod === 'dawn') tags.push('morning light', 'sunbeams');
    else if (tod === 'afternoon') tags.push('warm afternoon sunlight');
  }
  if (/\b(?:rain|storm|downpour)\b/.test(src)) tags.push('rain', wetSurfaceTag, 'glistening');
  else if (/\b(?:fog|mist)\b/.test(src)) tags.push('mist', 'foggy atmosphere');
  else if (/\b(?:snow|frost|winter)\b/.test(src)) tags.push('snowfall', 'frost');

  // Location / Biome props (Helios-9 location override -> specific venue in prose -> general location -> prose fallback)
  const pickVenueTags = (text) => {
    if (/\b(?:bathhouse|hot spring|pool|steam|tub|soak)\b/.test(text)) return ['hot springs', 'bathhouse', 'rising steam', wetSurfaceTag];
    if (/\b(?:tavern|inn|hearth|ale|mug|table)\b/.test(text)) return ['fantasy tavern', 'wooden beams', 'hearth firelight'];
    if (/\b(?:shrine|temple|altar)\b/.test(text)) return ['mossy stone shrine', 'floating lantern light', 'ancient carvings'];
    if (/\b(?:bridge|river|canal)\b/.test(text)) return ['arched stone bridge', 'misty river'];
    if (/\b(?:warehouse|berth|crate|cargo)\b/.test(text)) return ['timber warehouse', 'coiled ropes', 'damp cobblestones'];
    return null;
  };
  const pickBiomeTags = (text) => {
    if (/\b(?:helios|arcology|synth|neon|conduit|clinic)\b/.test(text)) return ['scifi cyberpunk city', 'neon glow', 'chrome magitek'];
    const venue = pickVenueTags(text);
    if (venue) return venue;
    if (/\b(?:forest|timberline|woods|tree|moss)\b/.test(text)) return ['ancient forest', 'mossy clearing', 'glowing runes'];
    if (/\b(?:crypt|dungeon|vault|stone|catacomb)\b/.test(text)) return ['stone dungeon', 'torchlight', 'ancient ruins'];
    if (/\b(?:port|vespera|dock|ship|harbor|sea)\b/.test(text)) return ['wooden docks', 'harbor lanterns', 'dark ocean'];
    if (/\b(?:aurelia|plaza|guild|market|cobblestone)\b/.test(text)) return ['fantasy medieval guild city', 'cobblestone plaza', 'banners'];
    return null;
  };
  const biomeTags = (/\b(?:helios|arcology)\b/.test(locLower) ? ['scifi cyberpunk city', 'neon glow', 'chrome magitek'] : null)
    || pickVenueTags(src)
    || pickBiomeTags(locLower)
    || pickBiomeTags(src);
  if (biomeTags) tags.push(...biomeTags);

  // Concise expression & body-language cues (max 2 tags so CLIP stays focused)
  const isFurryLike = /kitsune|fox|wolf|felinid|lynx|panther|cat|tiger|lion|stagkin|furry|anthro|feral|beastfolk/.test(formLower);
  if (/snarl|growl|fierce|bare[ds]? fangs/.test(src)) {
    tags.push('fierce expression');
    if (isFurryLike) tags.push('bared fangs');
  } else if (/flinch|startle|gasp|jolts/.test(src)) {
    tags.push('startled expression');
    if (isFurryLike) tags.push('ears perked');
  } else if (/smirk|grin|chuckle/.test(src)) {
    tags.push('confident smirk', 'expressive eyes');
  } else if (/whisper|nervous|wary|tense|cautious/.test(src)) {
    tags.push('wary gaze', 'tense posture');
  } else if (/gentle smile|warm smile|laughs softly/.test(src)) {
    tags.push('warm smile', 'relaxed posture');
  }

  // Active combat & emergent zone chemistry cues
  if (extra?.combat?.active) {
    tags.push('dynamic action pose', 'combat stance', 'intense battle tension');
    if (extra.combat.threatId) tags.push('glowing hex aura');
  }
  const chem = extra?.zoneChemistry;
  if (chem && typeof chem === 'object') {
    const chemText = JSON.stringify(chem).toLowerCase();
    if (/fire|burning/.test(chemText)) tags.push('blazing flames', 'flying embers');
    if (/electric|shock/.test(chemText)) tags.push('crackling blue lightning arcs');
    if (/steam|smoke/.test(chemText)) tags.push('billowing steam clouds');
    if (/ice|frost|frozen/.test(chemText)) tags.push('crystalline frost');
    if (/oil/.test(chemText)) tags.push('slick dark oil puddles');
    if (/fey_pollen|spore/.test(chemText)) tags.push('glowing golden spores');
    if (/nanite/.test(chemText)) tags.push('glowing cyan nanite mist');
  }

  // Action, Expression, Magic & Mature Fantasy Cues
  if (/sword|blade|strike|slash|parry|fight|ambush|battle/.test(src)) {
    tags.push('dynamic action pose', 'combat stance');
    if (extra?.imageMode !== 'feral') tags.push('weapons drawn');
  }
  if (/spirit|ember|disembodied/i.test(formLower)) tags.push('ethereal spirit glow', 'floating embers');
  if (/spell|magic|arcane|foxfire|mana|glow|rune|hex/.test(src)) tags.push('glowing magic aura', 'floating sparks');
  if (/transform|morph|fur spreads|tail bursts|ears prick|muzzle/.test(src)) tags.push('transformation sequence', 'glowing shift aura');
  if (/blush|kiss|embrace|naked|nude|undress|shirtless|thigh|hips|heat|moan|breathless|skin/.test(src)) {
    tags.push(getComfySettings().matureVisuals ? 'intimate pose, suggestive framing, detailed anatomy, warm rim lighting, expressive blush' : 'romantic tension, warm close framing, soft blush');
  }

  if (tags.length === 0) tags.push('fantasy adventure scene', 'dynamic composition', 'atmospheric environment');
  if (/solo/.test(formOrRace)) tags.push('solo');
  return [...new Set(tags)].join(', ');
}

export function buildDynamicWorldMapPrompt(worldGraph = null) {
  const nodes = Object.values(worldGraph?.nodes || {}).filter(n => n && n.status !== 'unseen');
  const envs = new Set(nodes.map(n => String(n.environment || '').toLowerCase()));
  const names = nodes.map(n => String(n.name || '').toLowerCase()).join(' ');
  const regions = ['central walled guild town icon'];
  if (envs.has('forest') || /forest|woods|glade|mire|shrine/.test(names)) regions.push('western ancient pine forests');
  if (/mountain|peak|ridge|bastion/.test(names)) regions.push('northern mountain ridge');
  if (envs.has('coast') || envs.has('port') || /port|harbor|bay|vespera/.test(names)) regions.push('southern coastal bay and harbor');
  if (envs.has('cave') || envs.has('dungeon') || /crypt|rift|caverns/.test(names)) regions.push('eastern glowing crystal canyon');
  if (envs.has('scifi') || /helios|arcology/.test(names)) regions.push('distant chrome arcology spire');
  return [
    'no humans, empty map, (parchment map:1.4), (fantasy world map:1.3), overhead cartography',
    'aged sepia parchment paper, inked coastlines, winding blue rivers',
    ...regions,
    'watercolor terrain illustration, compass rose, tabletop RPG atlas',
  ].join(', ');
}

export function buildDuoSubjectConditioning(character = {}, companion = null, sceneStyle = '') {
  if (!companion?.name) return null;
  const heroFormOrRace = character.form && !/^(human|original|normal|true|mortal)$/i.test(String(character.form).trim())
    ? character.form
    : (character.race || 'Adventurer');
  const heroSex = String(character.sex || '').toLowerCase();
  const heroSexTag = heroSex === 'male' ? '1boy, male' : heroSex === 'female' ? '1girl, female' : '';
  const heroEntry = findSpeciesEntry(heroFormOrRace);
  const heroTexture = inferSpeciesTexture(heroFormOrRace);
  const heroCoat = String(character.portraitIdentity || '').replace(/\s+/g, ' ').slice(0, 120);

  const compSpeciesSrc = `${companion.species || ''} ${companion.description || ''}`.trim();
  const compEntry = findSpeciesEntry(compSpeciesSrc);
  const compTexture = inferSpeciesTexture(compSpeciesSrc);
  const compCoat = String(companion.coat || '').replace(/\s+/g, ' ').slice(0, 120);

  const left = [
    'solo',
    heroSexTag,
    heroEntry?.tags || heroFormOrRace,
    heroCoat,
    heroTexture,
    character.class ? `${character.class} attire` : '',
    sceneStyle ? 'consistent painterly lighting' : '',
  ].filter(Boolean).join(', ');

  const right = [
    'solo',
    compEntry?.tags || companion.species || 'fantasy adventurer',
    compCoat,
    compTexture,
    companion.role ? `${companion.role} attire` : '',
    sceneStyle ? 'consistent painterly lighting' : '',
  ].filter(Boolean).join(', ');

  const sameSpecies = Boolean(heroEntry && compEntry && heroEntry.id === compEntry.id);
  const leftNeg = !sameSpecies && compEntry?.neg ? compEntry.neg : '';
  const rightNeg = !sameSpecies && heroEntry?.neg ? heroEntry.neg : '';

  return {
    left,
    right,
    ...(leftNeg && rightNeg ? { leftNeg, rightNeg } : {}),
    strength: 0.88,
  };
}
