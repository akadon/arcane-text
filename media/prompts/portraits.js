import { heroIsFeral } from '../../engine/world/hero-continuity.js';
import { IMAGE_STYLES } from './image-settings.js';
import { getComfySettings } from './render-settings.js';
import { compileAnatomyBooruTags } from '../../engine/world/anatomy-graph';
import { finalizePromptTags } from './scene.js';

export function characterPortraitSignature(character = {}, bodyAnatomy = null) {
  const anatomy = bodyAnatomy || character.bodyAnatomy || null;
  const mutSig = anatomy
    ? [...(anatomy.mutations || []).map(m => m.id), ...(anatomy.scars || [])].join(',')
    : '';
  return [
    character.name,
    character.race,
    character.class,
    character.sex,
    character.form,
    character.formDescription,
    character.portraitIdentity,
    character.visualLock || '',
    character.bodyPreference || 'auto',
    character.storyBody || '',
    mutSig,
    heroIsFeral(character) ? 'quadruped-v2' : 'upright',
  ].map(value => String(value || '')).join('|');
}

const SPECIES_TAG_MAP = [
  { id: 'fox', re: /kitsune|nine-tail|foxfolk|vixen|fox/i, tags: 'furry, anthro, fox, vulpine, fluffy fox tail, fox ears, fox snout, paws', neg: 'fox, vulpine, fox tail' },
  { id: 'wolf', re: /wolfkin|lupine|dreadwolf|wolf/i, tags: 'furry, anthro, wolf, canine, thick wolf tail, fangs, lupine ears, muscular, fur', neg: 'wolf, lupine, canine' },
  { id: 'feline', re: /felinid|lynx|panther|cat|tiger|lion|sphinx/i, tags: 'furry, anthro, feline, lynx ears, sleek tail, whiskers, claws, fur', neg: 'cat, feline, lynx' },
  { id: 'dragon', re: /drakkin|dragon|wyvern|wyrm|kobold|scalie|ember/i, tags: 'furry, scalie, anthro dragon, horns, reptilian scales, dragon tail, clawed hands', neg: 'dragon, scalie, reptilian scales, dragon horns' },
  { id: 'deer', re: /stagkin|cervid|deer|elk/i, tags: 'furry, anthro deer, antlers, cervid, soft fur, amber eyes, forest mystic', neg: 'deer, cervid, antlers' },
  { id: 'avian', re: /aven|griffin|avian|tengu|bird|raven|owl/i, tags: 'furry, avian, anthro griffin, feathered wings, plumage, sharp beak, talons', neg: 'bird, avian, beak, feathered wings' },
  { id: 'aquatic', re: /siren|shark|aquatic|tidekin|leviathan|abyssal|gill/i, tags: 'furry, aquatic, anthro shark-siren, glowing fins, gills, pearlescent scales, tail', neg: 'shark, siren, gills, aquatic fins' },
  { id: 'fey', re: /fey|dryad|thorn|faun|satyr|archfey/i, tags: 'feywild creature, horns, botanical antlers, leaf crown, glowing eyes, enchanted aura', neg: 'dryad, botanical antlers, leaf crown' },
  { id: 'synth', re: /synth|cyborg|chrome|nanite|circuit|paragon|rift-ascended/i, tags: 'magitek cyborg, synth, chrome plating, glowing cyan energy seams, futuristic visor', neg: 'robot, cyborg, chrome plating' },
];

const PARTIAL_STAGE1_RE = /\b(fox[- ]eared|cat[- ]eared|wolf[- ]eared|lynx[- ]eared|wolf[- ]marked|fey[- ]touched|circuit[- ]veined|gill[- ]marked|scale[- ]kissed)\b/i;

function findSpeciesEntry(text = '') {
  const s = String(text || '');
  return SPECIES_TAG_MAP.find(m => m.re.test(s)) || null;
}

function inferSpeciesTags(text = '') {
  return findSpeciesEntry(text)?.tags || '';
}

export function inferSpeciesTexture(text = '') {
  const s = String(text || '').toLowerCase();
  if (/drakkin|dragon|wyvern|wyrm|kobold|scalie/.test(s)) return 'iridescent reptilian scales, detailed horned anatomy';
  if (/aven|griffin|avian|tengu|bird|raven|owl/.test(s)) return 'glossy layered feathers, detailed plumage';
  if (/siren|shark|aquatic|tidekin|leviathan|abyssal|gill/.test(s)) return 'glistening pearlescent scales, sleek aquatic fins';
  if (/synth|cyborg|chrome|nanite|circuit|paragon/.test(s)) return 'sleek chrome magitek plating, glowing energy seams';
  if (/kitsune|fox|wolf|felinid|lynx|panther|cat|tiger|lion|sphinx|stagkin|deer|elk|faun|satyr|furry|anthro|feral|beastfolk/.test(s)) {
    return 'detailed fluffy fur, expressive snout';
  }
  return 'detailed skin and attire, expressive eyes';
}

const HUMANOID_WEAR_RE = /\b(cloak|hood|hooded|tunic|armor|boots|robe|gloves|belt|pants|shirt|attire|outfit|skirt|scarf|pauldron|helmet|vest|cape|trousers|dress|hair|build|frame)\b/i;

const CLASS_PORTRAIT_BACKDROPS = {
  mage: 'soft arcane lantern embers, vaulted stone guild library background',
  rogue: 'warm lantern-lit cobblestone alley and timber eaves background',
  ranger: 'dappled golden pine forest clearing and mossy stone trail background',
  cleric: 'warm cathedral sunbeams and gilded sandstone archway background',
  warlock: 'mystic violet twilight shrine with faint floating rune sparks background',
  warrior: 'sunlit stone guild courtyard with weathered banners background',
};

export function extractFeralColorCues(identityAnchor = '') {
  return String(identityAnchor || '')
    .split(',')
    .map(part => part.trim())
    .filter(part => part && !HUMANOID_WEAR_RE.test(part))
    .join(', ')
    .slice(0, 120);
}

export function generateCharacterPortraitPrompt(character = {}, style = IMAGE_STYLES[0].prompt, bodyAnatomy = null) {
  const form = String(character.form || '').replace(/\s+/g, ' ').trim();
  const race = String(character.race || 'Human').trim();
  const cls = String(character.class || 'Adventurer').trim();
  const sexRaw = String(character.sex || '').toLowerCase();
  const soloTag = sexRaw === 'male' ? '1boy, male, solo' : sexRaw === 'female' ? '1girl, female, solo' : 'solo';
  const transformed = form && !/^(human|original|normal|true|mortal)$/i.test(form);
  const fullFeral = heroIsFeral(character);
  const isStage1Hybrid = transformed && PARTIAL_STAGE1_RE.test(form);
  const baseRaceSpecies = inferSpeciesTags(race);
  const formSpecies = inferSpeciesTags(form);
  const speciesTags = transformed
    ? (isStage1Hybrid ? (baseRaceSpecies || '') : (fullFeral ? '' : formSpecies))
    : baseRaceSpecies;
  const isFurryRaceOrForm = Boolean(speciesTags);
  const textureTags = inferSpeciesTexture(transformed ? (isStage1Hybrid && !baseRaceSpecies ? race : `${form} ${race}`) : race);

  const formDescription = character.formDescription
    ? String(character.formDescription).replace(/\s+/g, ' ').slice(0, 260)
    : '';
  const identityAnchor = (character.portraitIdentity || character.visualLock)
    ? String(character.portraitIdentity || character.visualLock).replace(/\s+/g, ' ').slice(0, 140)
    : '';

  if (fullFeral) {
    const feralCues = extractFeralColorCues(identityAnchor);
    const feralDesc = formDescription
      ? formDescription.replace(/\b(cloak|hooded|tunic|boots|scarf|robe|armor)\b/gi, '').replace(/\s+/g, ' ').trim()
      : '';
    const feralDetails = [
      'solo, no humans, animal focus, (feral:1.4), (quadruped:1.4), four legs, standing on all fours, full body wild animal',
      /kitsune|vixen|fox/i.test(form || race) ? 'fox, vulpine muzzle, pointed ears, bushy fox tail' : form || race,
      /nine|kitsune/i.test(`${form} ${formDescription}`) ? 'nine flowing ember-tipped tails, spirit flames' : '',
      /spirit|disembodied|ghost/i.test(`${form} ${formDescription}`) ? 'ethereal translucent spirit fox, glowing ember aura, glowing contours' : '',
      style,
      'paws and bushy tail, expressive eyes',
      feralCues,
      textureTags,
      feralDesc.split(/[,;.]/).filter(t => !/\b(anthro|biped|humanoid|hands?|upright|human|clothes|mage|warrior)\w*/i.test(t)).join(', '),
      'natural four-legged wildlife stance, three-quarter side view, outdoor fantasy forest clearing background, depth of field',
    ].filter(Boolean);
    return feralDetails.join(', ');
  }

  const subjectLine = transformed
    ? (isStage1Hybrid && !baseRaceSpecies
      ? `${soloTag}, kemonomimi ${form}, partial transformation, ${race} ${cls}`
      : `${soloTag}, ${speciesTags || `adult ${form} form`}, ${form}`)
    : `${soloTag}, ${isFurryRaceOrForm ? speciesTags : 'adult human'}, ${race} ${cls}`;

  const matureTag = getComfySettings().matureVisuals ? 'alluring fantasy silhouette, expressive pose' : '';
  const resolvedAnatomy = bodyAnatomy || character.bodyAnatomy || null;
  const anatomyTags = (transformed || isFurryRaceOrForm || (resolvedAnatomy?.mutations?.length || 0) > 0) && (resolvedAnatomy || (character.formTags || []).length > 0)
    ? compileAnatomyBooruTags(resolvedAnatomy, character).join(', ')
    : '';
  const classBackdrop = CLASS_PORTRAIT_BACKDROPS[cls.toLowerCase()] || 'atmospheric sunlit fantasy guild courtyard background';
  // Place quality tags, primary species/subject, coat identity, and anatomy inside CLIP's first 75-token window.
  const details = [
    style,
    subjectLine,
    'standing, upright bipedal',
    `full body character portrait of ${character.name || 'an adult adventurer'}`,
    identityAnchor,
    anatomyTags,
    textureTags,
    `${cls} adventure attire`,
    transformed ? formDescription : '',
    transformed ? '' : (character.description ? String(character.description).replace(/\s+/g, ' ').slice(0, 260) : ''),
    matureTag,
    `looking at viewer, full figure head to toe, detailed eyes, depth of field, ${classBackdrop}`,
  ].filter(Boolean);
  return finalizePromptTags(details);
}

export async function generateImage() { return '/comfy/prompt'; }

export { findSpeciesEntry, inferSpeciesTags };
