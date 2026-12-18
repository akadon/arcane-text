// --- Constants -----------------------------------------------------------

import { COMFY_QUALITY_PRESETS, DEFAULT_NOVA_CHECKPOINT, DEFAULT_SDXL_VAE, requestComfyImage } from './comfyui';
import { compileAnatomyBooruTags } from './anatomy-graph';
import { isFullFeralForm } from './render-profiles';

export const TTS_VOLUME = 0.9;
export const TTS_RATE = 0.95;

export const DEFAULT_IMAGE_PROVIDER = 'nova_furry_xl';
const COMFY_SETTINGS_KEY = 'at_comfy_settings';

export const IMAGE_PROVIDERS = {
  nova_furry_xl: {
    name: 'Nova Furry XL (Local Uncensored)',
    baseUrl: '/comfy',
    local: true,
  },
  ideogram: {
    name: 'Ideogram 4.6 Dev (Legacy)',
    baseUrl: '/comfy',
    local: true,
  },
};

export function getComfySettings() {
  const defaults = {
    provider: DEFAULT_IMAGE_PROVIDER,
    preset: 'balanced',
    checkpoint: DEFAULT_NOVA_CHECKPOINT,
    vae: DEFAULT_SDXL_VAE,
    useBakedVae: false,
    sampler: 'euler_ancestral',
    scheduler: 'karras',
    steps: 26,
    cfg: 4.8,
    pagScale: 1.5,
    cfgZeroStar: false,
    loraName: 'none',
    loraStrength: 0.75,
    hiresFix: true,
    hiresMode: 'pixel',
    hiresScale: 1.25,
    hiresDenoise: 0.44,
    resolutionLock: 'by_slot',
    lockOutputResolution: true,
    keepWarm: true,
    matureVisuals: true,
  };
  try {
    const raw = JSON.parse(localStorage.getItem(COMFY_SETTINGS_KEY) || '{}');
    return { ...defaults, ...raw, provider: isLocalImageProvider(raw.provider || DEFAULT_IMAGE_PROVIDER) ? (raw.provider || DEFAULT_IMAGE_PROVIDER) : DEFAULT_IMAGE_PROVIDER };
  } catch {
    return defaults;
  }
}

export function setComfySettings(patch = {}) {
  const next = { ...getComfySettings(), ...patch };
  try { localStorage.setItem(COMFY_SETTINGS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

export function applyComfyPreset(presetId = 'balanced') {
  const p = COMFY_QUALITY_PRESETS[presetId] || COMFY_QUALITY_PRESETS.balanced;
  return setComfySettings({
    preset: p.id,
    sampler: p.sampler,
    scheduler: p.scheduler,
    steps: p.steps,
    cfg: p.cfg,
    pagScale: p.pagScale,
    hiresFix: p.hiresFix,
    hiresMode: p.hiresMode,
    hiresScale: p.hiresScale,
    hiresDenoise: p.hiresDenoise,
  });
}

// Sound "presets" — each key is a descriptive string that a generative
// audio model or sound-library lookup could consume.
export const AMBIENT_SOUNDS = {
  forest: 'gentle wind through pine needles, distant birdsong, rustling leaves',
  tavern: 'murmuring voices, clinking tankards, crackling fireplace, lute playing softly',
  dungeon: 'dripping water echoing on stone, faint rattling chains, low subterranean groan',
  castle: 'stone hall reverb, heavy doors opening, distant footsteps, banners flapping',
  battlefield: 'clashing steel, war cries, thundering hooves, catapult impacts',
  cave: 'dripping stalactites, bat wings fluttering, underground stream, deep echoes',
  coast: 'crashing waves, crying seagulls, wind whipping across sand, creaking ship rigging',
  market: 'haggling merchants, animal calls, cart wheels on cobblestone, ringing bells',
  temple: 'chanting monks, gong resonance, incense crackle, hushed prayer echoes',
  desert: 'howling wind across dunes, sand hissing, distant caravan bells, vulture cries',
  swamp: 'bubbling mud, frog croaks, insect drone, splashing in murky water',
  arctic: 'howling blizzard, ice cracking, crunching snow underfoot, eerie silence',
  city: 'distant crowd murmur, carriage wheels, street vendors, clock tower bells',
};

// --- TTS (Text-to-Speech) ------------------------------------------------

/**
 * Returns true when the Web Speech API is available in the current runtime.
 */
export function isTtsSupported() {
  return (
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis !== 'undefined'
  );
}

/**
 * Return every voice reported by the browser.
 * On some browsers (notably Chrome) voices load asynchronously — calling
 * this too early may return an empty array.  Consumers can re-call after
 * the `voiceschanged` event on `window.speechSynthesis`.
 */
export function getVoices() {
  if (!isTtsSupported()) return [];
  return window.speechSynthesis.getVoices();
}

/**
 * Speak `text` aloud using the Web Speech API.
 *
 * @param {string}  text       The narration text to speak.
 * @param {number}  voiceIndex Index into the array returned by getVoices().
 *                             Defaults to 0 (system default voice).
 */
export function speakNarration(text, voiceOrOptions = 0) {
  const options = voiceOrOptions && typeof voiceOrOptions === 'object'
    ? voiceOrOptions
    : { voiceIndex: voiceOrOptions };
  if (!isTtsSupported()) {
    options.onEnd?.();
    return false;
  }

  // Cancel anything currently speaking so we don't overlap.
  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  const voices = getVoices();
  const voiceIndex = options.voiceIndex ?? 0;

  if (voices.length > 0 && voiceIndex < voices.length) {
    utterance.voice = voices[voiceIndex];
  }

  utterance.volume = TTS_VOLUME;
  utterance.rate = TTS_RATE;
  utterance.onend = () => options.onEnd?.();
  utterance.onerror = () => options.onEnd?.();

  window.speechSynthesis.speak(utterance);
  return true;
}

/**
 * Immediately cancel any in-progress or queued speech.
 */
export function stopSpeaking() {
  if (!isTtsSupported()) return;
  window.speechSynthesis.cancel();
}

// --- Image Generation ----------------------------------------------------

export const IMAGE_STYLES = [
  { id: 'painterly', label: 'Furry Fantasy Painted', prompt: 'masterpiece, best quality, amazing quality, very aesthetic, absurdres, newest, painterly fantasy RPG illustration, volumetric lighting, rich colors' },
  { id: 'dark', label: 'Dark Fantasy', prompt: 'masterpiece, best quality, very aesthetic, absurdres, newest, dark fantasy concept art, chiaroscuro lighting, gothic atmosphere, dramatic rim light' },
  { id: 'cinematic', label: 'Cinematic', prompt: 'masterpiece, best quality, amazing quality, very aesthetic, absurdres, newest, cinematic lighting, depth of field, rim light, dramatic angle' },
  { id: 'watercolor', label: 'Watercolor Storybook', prompt: 'masterpiece, best quality, very aesthetic, newest, watercolor and ink fantasy illustration, textured paper, warm atmosphere' },
  { id: 'anime', label: 'Anime / Kemono', prompt: 'masterpiece, best quality, amazing quality, very aesthetic, absurdres, newest, kemono, crisp lineart, vibrant shading, expressive eyes' },
  { id: 'comic', label: 'Graphic Fantasy', prompt: 'masterpiece, best quality, very aesthetic, newest, bold ink lines, fantasy graphic novel panel, dramatic shading' },
];

export const IMAGE_ASPECTS = [
  { id: 'landscape', label: 'Landscape (1152×896)', width: 1152, height: 896 },
  { id: 'square', label: 'Square (1024×1024)', width: 1024, height: 1024 },
  { id: 'portrait', label: 'Portrait (832×1216)', width: 832, height: 1216 },
];

const IMAGE_SETTINGS_KEY = 'at_image_settings';
const AUTO_IMAGE_KEY = 'at_auto_illustrate';
export function isLocalImageProvider(provider = getComfySettings().provider || DEFAULT_IMAGE_PROVIDER) {
  return !!IMAGE_PROVIDERS[provider]?.local;
}

// Local jobs are serialized by the image queue.
export function getImageCooldown() { return 0; }

export function getImageSettings() {
  try {
    const stored = JSON.parse(localStorage.getItem(IMAGE_SETTINGS_KEY) || '{}');
    return {
      // Automatic by default: art appears without the player writing prompts.
      autoIllustrate: localStorage.getItem(AUTO_IMAGE_KEY) !== '0',
      sceneCadence: ['milestones', 'every_turn', 'manual'].includes(stored.sceneCadence) ? stored.sceneCadence : 'milestones',
      style: IMAGE_STYLES.some(s => s.id === stored.style) ? stored.style : 'painterly',
      aspect: IMAGE_ASPECTS.some(a => a.id === stored.aspect) ? stored.aspect : 'landscape',
    };
  } catch {
    return { autoIllustrate: true, sceneCadence: 'milestones', style: 'painterly', aspect: 'landscape' };
  }
}

export function setImageSettings(patch) {
  const next = { ...getImageSettings(), ...patch };
  if (Object.prototype.hasOwnProperty.call(patch, 'autoIllustrate')) {
    localStorage.setItem(AUTO_IMAGE_KEY, patch.autoIllustrate ? '1' : '0');
  }
  localStorage.setItem(IMAGE_SETTINGS_KEY, JSON.stringify({
    style: next.style,
    aspect: next.aspect,
    sceneCadence: next.sceneCadence || 'milestones',
  }));
  return next;
}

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
    mutSig,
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
  const fullFeral = transformed && isFullFeralForm(form);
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
  const identityAnchor = character.portraitIdentity
    ? String(character.portraitIdentity).replace(/\s+/g, ' ').slice(0, 140)
    : '';

  if (fullFeral) {
    const feralCues = extractFeralColorCues(identityAnchor);
    const feralDesc = formDescription
      ? formDescription.replace(/\b(cloak|hooded|tunic|boots|scarf|robe|armor)\b/gi, '').replace(/\s+/g, ' ').trim()
      : '';
    const feralDetails = [
      style,
      `no humans, animal focus, (feral:1.4), (quadruped:1.4), ${form}, four legs, standing on all fours, full body wild animal`,
      'paws and bushy tail, expressive eyes',
      feralCues,
      textureTags,
      feralDesc,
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

/**
 * Build a rich, comma-separated prompt suitable for image generation.
 */
export const SPECIES_COAT_PRESETS = {
  kitsune: [
    'russet-copper fur with ivory-white chest fluff, white-tipped fluffy fox tail, amber slit eyes, lithe agile build',
    'silver-white snow fur with crimson ear tips, pale ice-blue eyes, nine-tail shimmer, slender grace',
    'midnight charcoal fur with gold-tipped ruff, piercing emerald eyes, fox mask markings',
  ],
  wolfkin: [
    'silver-grey thick winter pelt, amber eyes, scar over left eyebrow, broad muscular build',
    'obsidian black fur with pale ash chest fur, bright golden eyes, heavy furred shoulders',
    'tawny timber-brown pelt, notched wolf ear, emerald eyes, battle-hardened build',
  ],
  felinid: [
    'sleek velvet obsidian fur, luminous gold feline eyes, tufted lynx ears, lithe predatory build',
    'warm snow-leopard rosette fur, pale green eyes, thick spotted tail, athletic acrobat build',
    'russet sand-lynx fur with pale ivory underside, piercing amber pupils, sharp clawed paws',
  ],
  drakkin: [
    'iridescent crimson and obsidian scales, swept dark horns, glowing molten-gold slit eyes, muscular chest',
    'azure sapphire scales with silver belly plates, curved horns, bright cyan eyes, thick dragon tail',
    'emeraldmoss scales with bronze crest horns, amber eyes, powerful horned frame',
  ],
  stagkin: [
    'soft fawn-chestnut fur with speckled hide, proud branched antlers, warm moss-green eyes, serene mystic build',
    'pale winter-cream pelt, silver antlers adorned with ivy, violet eyes, graceful build',
  ],
  aven: [
    'golden-bronze eagle plumage with snowy tawny lioness coat beneath, sharp amber eyes, broad feathered wings',
    'raven-black glossy feathers with violet sheen, steel-blue eyes, sleek winged hunter build',
  ],
  default: [
    'expressive eyes, weathered travel cloak over fantasy gear, athletic adventurer build',
    'striking silhouette, ornate guild sigil clasp, sharp confident gaze, seasoned warrior build',
  ],
};

export function randomSpeciesCoat(raceOrForm = 'kitsune', random = Math.random) {
  const key = String(raceOrForm || '').toLowerCase();
  const matched = Object.keys(SPECIES_COAT_PRESETS).find(k => k !== 'default' && key.includes(k));
  const pool = SPECIES_COAT_PRESETS[matched || 'default'];
  return pool[Math.floor(random() * pool.length)];
}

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
  else if (/forest|timberline|woods|tree|moss|shrine/.test(src)) tags.push('ancient forest', 'mossy shrine', 'glowing runes');
  else if (/crypt|dungeon|vault|stone|catacomb/.test(src)) tags.push('stone dungeon', 'torchlight', 'ancient ruins');
  else if (/port|vespera|dock|ship|harbor|sea/.test(src)) tags.push('wooden docks', 'harbor lanterns', 'dark ocean');
  else if (/aurelia|plaza|guild|market|cobblestone/.test(src)) tags.push('fantasy medieval guild city', 'cobblestone plaza', 'banners');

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
  if (/sword|blade|strike|slash|parry|fight|ambush|battle/.test(src)) tags.push('dynamic action pose', 'combat stance', 'weapons drawn');
  if (/spell|magic|arcane|foxfire|mana|glow|rune|hex/.test(src)) tags.push('glowing magic aura', 'floating sparks');
  if (/transform|morph|fur spreads|tail bursts|ears prick|muzzle/.test(src)) tags.push('transformation sequence', 'glowing shift aura');
  if (/blush|kiss|embrace|naked|nude|undress|shirtless|thigh|hips|heat|moan|breathless|skin/.test(src)) {
    tags.push(getComfySettings().matureVisuals ? 'intimate pose, suggestive framing, detailed anatomy, warm rim lighting, expressive blush' : 'romantic tension, warm close framing, soft blush');
  }

  if (tags.length === 0) tags.push('fantasy adventure scene', 'dynamic composition', 'atmospheric environment');
  if (/solo/.test(formOrRace)) tags.push('solo');
  return [...new Set(tags)].join(', ');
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
  if (!fullFeral && extra?.characterClass && !/bathhouse|hot spring|soak|swim/i.test(lowerScene)) {
    parts.push(`${extra.characterClass} adventure attire`);
  }
  if (extra?.bodyAnatomy?.mutations?.length > 0) {
    const mutTags = compileAnatomyBooruTags(extra.bodyAnatomy, { form }).join(', ');
    if (mutTags) parts.push(mutTags);
  }
  if (cleanCustomTags) parts.push(cleanCustomTags);
  if (textureTags) parts.push(textureTags);
  if (activeDuo) {
    const duoSpecies = inferSpeciesTags(activeDuo.species || activeDuo.description || '');
    parts.push(`together with ${activeDuo.name}${duoSpecies ? `, ${duoSpecies}` : ''}${activeDuo.coat ? `, ${activeDuo.coat}` : ''}`);
  }
  parts.push(booruSceneTags);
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
    state?.character?.portraitIdentity || '',
    state?.companions || [],
    {
      sex: state?.character?.sex,
      characterClass: state?.character?.class,
      timeOfDay: state?.timeOfDay,
      bodyAnatomy: state?.bodyAnatomy,
      combat: state?.combat,
      zoneChemistry: state?.zoneChemistry,
      imageMode: lastEntry?.imageMode || '',
    },
  );
}

export async function requestImage(prompt, options = {}) {
  const opts = typeof options === 'string' ? { provider: options } : options;
  const cfg = getComfySettings();
  const provider = isLocalImageProvider(opts.provider || cfg.provider) ? (opts.provider || cfg.provider) : DEFAULT_IMAGE_PROVIDER;
  return requestComfyImage(prompt, { ...cfg, ...opts, provider });
}

// --- Animated Dice Roller ------------------------------------------------

/**
 * Roll a single die with a simulated animation delay, returning a promise
 * that resolves once the "animation" is complete.
 *
 * @param {number} sides Number of sides on the die (default 20).
 * @returns {Promise<{sides: number, result: number, animationDuration: number}>}
 */
export function rollDiceAnimated(sides = 20) {
  const animationDuration = 200 + Math.floor(Math.random() * 201); // 200-400ms

  return new Promise((resolve) => {
    setTimeout(() => {
      resolve({
        sides,
        result: 1 + Math.floor(Math.random() * sides),
        animationDuration,
      });
    }, animationDuration);
  });
}

/**
 * Roll multiple dice with staggered animation delays so they feel like a
 * real handful hitting the table one after another.
 *
 * @param {number} count Number of dice to roll.
 * @param {number} sides Sides per die (default 20).
 * @returns {Promise<Array<{sides: number, result: number, animationDuration: number}>>}
 */
export function rollMultipleAnimated(count, sides = 20) {
  const rolls = [];
  const stagger = 80; // ms between each die

  for (let i = 0; i < count; i++) {
    rolls.push(
      new Promise((resolve) => {
        const delay = 200 + Math.floor(Math.random() * 201) + i * stagger;
        setTimeout(() => {
          resolve({
            sides,
            result: 1 + Math.floor(Math.random() * sides),
            animationDuration: delay,
          });
        }, delay);
      }),
    );
  }

  return Promise.all(rolls);
}

// --- Audio / Sound Effects -----------------------------------------------

/**
 * Return a suggested ambient sound description for a given scene type.
 *
 * @param {string} sceneType Lowercase scene category (e.g. 'forest', 'tavern').
 * @returns {{ key: string, description: string } | null}
 */
export function getAmbientForScene(sceneType) {
  const key = (sceneType || '').toLowerCase().trim();
  if (key && AMBIENT_SOUNDS[key]) {
    return { key, description: AMBIENT_SOUNDS[key] };
  }

  // Fuzzy fallbacks for common scene descriptors.
  const fuzzy = {
    woods: 'forest',
    jungle: 'forest',
    grove: 'forest',
    inn: 'tavern',
    pub: 'tavern',
    bar: 'tavern',
    crypt: 'dungeon',
    tomb: 'dungeon',
    cavern: 'cave',
    grotto: 'cave',
    shore: 'coast',
    beach: 'coast',
    ocean: 'coast',
    bazaar: 'market',
    shop: 'market',
    shrine: 'temple',
    cathedral: 'temple',
    church: 'temple',
    dunes: 'desert',
    wasteland: 'desert',
    marsh: 'swamp',
    bog: 'swamp',
    fen: 'swamp',
    tundra: 'arctic',
    glacier: 'arctic',
    town: 'city',
    village: 'city',
    metropolis: 'city',
    siege: 'battlefield',
    war: 'battlefield',
    fort: 'castle',
    keep: 'castle',
    palace: 'castle',
  };

  const mapped = fuzzy[key];
  if (mapped && AMBIENT_SOUNDS[mapped]) {
    return { key: mapped, description: AMBIENT_SOUNDS[mapped] };
  }

  return null;
}

/**
 * Return a suggested weather-based sound description.
 *
 * @param {string} weather Lowercase weather keyword (e.g. 'rain', 'storm').
 * @returns {{ weather: string, description: string } | null}
 */
export function getSoundForWeather(weather) {
  const w = (weather || '').toLowerCase().trim();
  if (!w) return null;

  const weatherSounds = {
    rain: 'steady rainfall on rooftops and leaves, occasional distant thunder',
    storm: 'howling wind, crashing thunder, heavy rain lashing against windows',
    snow: 'muffled quiet, soft snowfall, crunching footsteps in fresh powder',
    wind: 'whistling gusts through narrow passages, rattling shutters',
    fog: 'deadened echoes, muffled footsteps, distant foghorn',
    hail: 'staccato ice pellets against stone, sharp cracks on rooftops',
    clear: 'crickets chirping, gentle breeze, leaves rustling softly',
    overcast: 'low wind, muted echoes, heavy still air',
    blizzard: 'screaming wind, white-out howl, ice particles scouring surfaces',
    heatwave: 'cicada drone, shimmering heat haze, crackling dry earth',
    drizzle: 'light pattering drops, wet cobblestones, soft mist',
    thunderstorm: 'rolling thunder, flashes of lightning, torrential downpour',
  };

  if (weatherSounds[w]) {
    return { weather: w, description: weatherSounds[w] };
  }

  return null;
}

// --- Session Stats -------------------------------------------------------

/**
 * Compute aggregate statistics from the current game-state object.
 *
 * @param {object} state A game-state shape (the schema depends on the
 *   consuming application).  This function uses safe optional chaining so
 *   it degrades gracefully when fields are absent.
 * @returns {{
 *   totalTurns: number,
 *   combatEncounters: number,
 *   npcsMet: number,
 *   locationsDiscovered: number,
 *   questsCompleted: number,
 *   goldEarned: number,
 *   achievementsUnlocked: number,
 *   playTime: string,
 *   wordsWritten: number,
 * }}
 */
export function computeSessionStats(state = {}) {
  const rawHistory = Array.isArray(state.history) ? state.history : [];
  const texts = rawHistory
    .map(entry => (typeof entry === 'string' ? entry : entry?.text || ''))
    .filter(Boolean);

  const historyText = texts.join(' ');
  const wordsWritten = historyText ? historyText.split(/\s+/).filter(Boolean).length : 0;

  const combatKeywords = /\b(attack|combat|initiative|roll|damage|hp|armor|weapon|slash|stab|shoot|spell|fireball)\b/i;
  const combatEncounters = texts.filter((turn) => combatKeywords.test(turn)).length;

  const npcPattern = /\b[A-Z][a-z]+ (?:the )?[A-Z][a-z]+\b/g;
  const npcs = new Set();
  for (const turn of texts) {
    const matches = turn.match(npcPattern) || [];
    for (const m of matches) npcs.add(m.toLowerCase());
  }
  const npcsMet = npcs.size;

  const locationPattern = /\b(?:in|at|to|from) the ([A-Z][a-z]+(?: [A-Z][a-z]+)*)\b/g;
  const locations = new Set();
  for (const turn of texts) {
    let m;
    while ((m = locationPattern.exec(turn)) !== null) {
      locations.add(m[1].toLowerCase());
    }
  }
  const locationsDiscovered = locations.size;

  const questPattern = /\b(quest|mission|task) (?:complete|finished|done|accomplished)\b/i;
  const questLinePattern = /\bcompleted (?:the |a )?(?:quest|mission|task)[:.]?\s*["']?([^"'.]+)/gi;
  const questSet = new Set();
  for (const turn of texts) {
    let m;
    while ((m = questLinePattern.exec(turn)) !== null) {
      questSet.add(m[1].toLowerCase().trim());
    }
  }
  const questsCompleted =
    questSet.size > 0
      ? questSet.size
      : texts.filter((t) => questPattern.test(t)).length;

  let goldEarned = 0;
  const goldPattern = /\b(?:earned?|received?|found|looted?|gained?|collected?|rewarded?)\s+(\d+)\s+(?:gold|gp|coins)\b/gi;
  for (const turn of texts) {
    let m;
    while ((m = goldPattern.exec(turn)) !== null) {
      goldEarned += parseInt(m[1], 10) || 0;
    }
  }

  const achievementPattern = /\bachievement (?:unlocked|earned|gained)[:.]?\s*["']?([^"'.]+)/gi;
  const achievementSet = new Set();
  for (const turn of texts) {
    let m;
    while ((m = achievementPattern.exec(turn)) !== null) {
      achievementSet.add(m[1].toLowerCase().trim());
    }
  }
  const achievementsUnlocked = achievementSet.size;

  const totalTurns = rawHistory.length;
  const secondsEstimate = totalTurns * 30;
  const minutes = Math.floor(secondsEstimate / 60);
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  const playTime =
    hours > 0
      ? `${hours}h ${remainingMinutes}m`
      : `${remainingMinutes}m`;

  return {
    totalTurns,
    combatEncounters,
    npcsMet,
    locationsDiscovered,
    questsCompleted,
    goldEarned,
    achievementsUnlocked,
    playTime,
    wordsWritten,
  };
}

// Voice input (speech-to-text)
export function isVoiceInputSupported() {
  return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function createSpeechRecognizer() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) return null;
  const recognition = new SpeechRecognition();
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.lang = 'en-US';
  return recognition;
}

