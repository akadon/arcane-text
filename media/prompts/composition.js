import { getComfySettings } from './render-settings.js';
import { findSpeciesEntry, inferSpeciesTexture } from './portraits.js';

export function proseToBooruTags(prose = '', location = '', weather = '', formOrRace = '', extra = {}) {
  const src = `${prose || ''} ${location || ''} ${weather || ''}`.toLowerCase();
  const formLower = String(formOrRace || '').toLowerCase();
  const wetSurfaceTag = /drakkin|dragon|wyvern|scalie|siren|shark|aquatic/.test(formLower)
    ? 'wet scales'
    : /aven|griffin|avian|bird|raven|owl/.test(formLower)
      ? 'wet feathers'
      : /kitsune|fox|wolf|felinid|lynx|panther|cat|tiger|lion|stagkin|furry|anthro/.test(formLower)
        ? 'wet fur'
        : 'glistening rain';
  const tags = [];

  // Lighting & Atmosphere (prose first, then world clock timeOfDay fallback)
  let hasTimeLighting = false;
  if (/night|midnight|moon|starlight/.test(src)) {
    tags.push('night', 'moonlight', 'dramatic shadows');
    hasTimeLighting = true;
  } else if (/dusk|evening|sunset|twilight/.test(src)) {
    tags.push('twilight', 'warm lantern glow');
    hasTimeLighting = true;
  } else if (/morning|dawn/.test(src)) {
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
  if (/rain|storm|downpour/.test(src)) tags.push('rain', wetSurfaceTag, 'glistening');
  else if (/fog|mist/.test(src)) tags.push('mist', 'foggy atmosphere');
  else if (/snow|frost|winter/.test(src)) tags.push('snowfall', 'frost');

  // Location / Biome props
  if (/helios|arcology|synth|neon|conduit|clinic/.test(src)) tags.push('scifi cyberpunk city', 'neon glow', 'chrome magitek');
  else if (/bathhouse|hot spring|pool|steam|tub|soak/.test(src)) tags.push('hot springs', 'bathhouse', 'rising steam', wetSurfaceTag);
  else if (/tavern|inn|hearth|ale|mug|table/.test(src)) tags.push('fantasy tavern', 'wooden beams', 'hearth firelight');
  else if (/shrine|temple|altar/.test(src)) tags.push('mossy stone shrine', 'floating lantern light', 'ancient carvings');
  else if (/bridge|river|canal/.test(src)) tags.push('arched stone bridge', 'misty river');
  else if (/warehouse|berth|crate|cargo/.test(src)) tags.push('timber warehouse', 'coiled ropes', 'damp cobblestones');
  else if (/forest|timberline|woods|tree|moss/.test(src)) tags.push('ancient forest', 'mossy clearing', 'glowing runes');
  else if (/crypt|dungeon|vault|stone|catacomb/.test(src)) tags.push('stone dungeon', 'torchlight', 'ancient ruins');
  else if (/port|vespera|dock|ship|harbor|sea/.test(src)) tags.push('wooden docks', 'harbor lanterns', 'dark ocean');
  else if (/aurelia|plaza|guild|market|cobblestone/.test(src)) tags.push('fantasy medieval guild city', 'cobblestone plaza', 'banners');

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
