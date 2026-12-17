// --- Constants -----------------------------------------------------------

import { DEFAULT_NOVA_CHECKPOINT, DEFAULT_SDXL_VAE, requestComfyImage } from './comfyui';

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
  pollinations: {
    name: 'Pollinations',
    baseUrl: '/img/prompt/',
    defaultParams: 'width=768&height=512&nologo=true',
    free: true,
  },
  picsum: {
    name: 'Lorem Picsum',
    baseUrl: 'https://picsum.photos/seed/',
    defaultParams: '512/512',
    free: true,
    note: 'Placeholder images based on seed text, not AI-generated',
  },
  placehold: {
    name: 'Placehold.co',
    baseUrl: 'https://placehold.co/',
    defaultParams: '512x512?text=',
    free: true,
    note: 'Simple placeholder with overlaid text',
  },
};

export function getComfySettings() {
  const defaults = {
    provider: DEFAULT_IMAGE_PROVIDER,
    checkpoint: DEFAULT_NOVA_CHECKPOINT,
    vae: DEFAULT_SDXL_VAE,
    sampler: 'euler_ancestral',
    scheduler: 'karras',
    steps: 28,
    cfg: 4.5,
    loraName: 'none',
    loraStrength: 0.75,
    hiresFix: true,
    matureVisuals: true,
  };
  try {
    const raw = JSON.parse(localStorage.getItem(COMFY_SETTINGS_KEY) || '{}');
    return { ...defaults, ...raw };
  } catch {
    return defaults;
  }
}

export function setComfySettings(patch = {}) {
  const next = { ...getComfySettings(), ...patch };
  try { localStorage.setItem(COMFY_SETTINGS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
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
  { id: 'painterly', label: 'Furry Fantasy Painted', prompt: 'masterpiece, best quality, amazing quality, high resolution, ultra-detailed, absurdres, newest, detailed fluffy fur, painterly fantasy RPG illustration, volumetric lighting, rich colors' },
  { id: 'dark', label: 'Dark Fantasy', prompt: 'masterpiece, best quality, ultra-detailed, absurdres, newest, dark fantasy concept art, chiaroscuro lighting, gothic atmosphere, detailed fur and armor' },
  { id: 'cinematic', label: 'Cinematic', prompt: 'masterpiece, best quality, amazing quality, ultra-detailed, absurdres, newest, cinematic lighting, depth of field, rim light, dramatic angle' },
  { id: 'watercolor', label: 'Watercolor Storybook', prompt: 'masterpiece, best quality, high resolution, newest, watercolor and ink fantasy illustration, textured paper, warm atmosphere' },
  { id: 'anime', label: 'Anime / Kemono', prompt: 'masterpiece, best quality, amazing quality, ultra-detailed, absurdres, newest, kemono, crisp lineart, vibrant shading, expressive eyes' },
  { id: 'comic', label: 'Graphic Fantasy', prompt: 'masterpiece, best quality, high resolution, newest, bold ink lines, fantasy graphic novel panel, dramatic shading' },
];

export const IMAGE_ASPECTS = [
  { id: 'landscape', label: 'Landscape (1152×896)', width: 1152, height: 896 },
  { id: 'square', label: 'Square (1024×1024)', width: 1024, height: 1024 },
  { id: 'portrait', label: 'Portrait (832×1216)', width: 832, height: 1216 },
];

const IMAGE_SETTINGS_KEY = 'at_image_settings';
const AUTO_IMAGE_KEY = 'at_auto_illustrate';
const IMAGE_COOLDOWN_KEY = 'at_last_image_request';
export const IMAGE_COOLDOWN_SECONDS = 45;

export function isLocalImageProvider(provider = getComfySettings().provider || DEFAULT_IMAGE_PROVIDER) {
  return !!IMAGE_PROVIDERS[provider]?.local;
}

export function getImageCooldown() {
  if (isLocalImageProvider()) return 0;
  const last = Number(localStorage.getItem(IMAGE_COOLDOWN_KEY) || 0);
  if (!last) return 0;
  return Math.max(0, Math.ceil(IMAGE_COOLDOWN_SECONDS - (Date.now() - last) / 1000));
}

function markImageRequest(retryAfter = IMAGE_COOLDOWN_SECONDS) {
  const backdate = Math.max(0, IMAGE_COOLDOWN_SECONDS - Math.max(0, Number(retryAfter) || IMAGE_COOLDOWN_SECONDS));
  localStorage.setItem(IMAGE_COOLDOWN_KEY, String(Date.now() - backdate * 1000));
}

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

export function characterPortraitSignature(character = {}) {
  return [
    character.name,
    character.race,
    character.class,
    character.sex,
    character.form,
    character.formDescription,
    character.portraitIdentity,
  ].map(value => String(value || '')).join('|');
}

const SPECIES_TAG_MAP = [
  { re: /kitsune|nine-tail|foxfolk|vixen|fox/i, tags: 'furry, anthro, fox, vulpine, fluffy fox tail, animal ears, muzzle, paws' },
  { re: /wolfkin|lupine|dreadwolf|wolf/i, tags: 'furry, anthro, wolf, canine, thick wolf tail, fangs, lupine ears, muscular, fur' },
  { re: /felinid|lynx|panther|cat|tiger|lion|sphinx/i, tags: 'furry, anthro, feline, lynx ears, sleek tail, whiskers, claws, fur' },
  { re: /drakkin|dragon|wyvern|wyrm|kobold|scalie|ember/i, tags: 'furry, scalie, anthro dragon, horns, reptilian scales, dragon tail, clawed hands' },
  { re: /stagkin|cervid|deer|elk/i, tags: 'furry, anthro deer, antlers, cervid, soft fur, amber eyes, forest mystic' },
  { re: /aven|griffin|avian|tengu|bird|raven|owl/i, tags: 'furry, avian, anthro griffin, feathered wings, plumage, sharp beak, talons' },
  { re: /siren|shark|aquatic|tidekin|leviathan|abyssal|gill/i, tags: 'furry, aquatic, anthro shark-siren, glowing fins, gills, pearlescent scales, tail' },
  { re: /fey|dryad|thorn|faun|satyr|archfey/i, tags: 'feywild creature, horns, botanical antlers, leaf crown, glowing eyes, enchanted aura' },
  { re: /synth|cyborg|chrome|nanite|circuit|paragon|rift-ascended/i, tags: 'magitek cyborg, synth, chrome plating, glowing cyan energy seams, futuristic visor' },
];

function inferSpeciesTags(text = '') {
  const s = String(text || '');
  const found = SPECIES_TAG_MAP.find(m => m.re.test(s));
  return found ? found.tags : '';
}

export function generateCharacterPortraitPrompt(character = {}, style = IMAGE_STYLES[0].prompt) {
  const form = String(character.form || '').replace(/\s+/g, ' ').trim();
  const race = String(character.race || 'Human').trim();
  const cls = String(character.class || 'Adventurer').trim();
  const sexRaw = String(character.sex || '').toLowerCase();
  const soloTag = sexRaw === 'male' ? '1boy, male, solo' : sexRaw === 'female' ? '1girl, female, solo' : 'solo';
  const transformed = form && !/^(human|original|normal|true|mortal)$/i.test(form);
  const fullFeral = transformed && /^(red fox|silver wolf|dire lynx|crested wyvern|wyvern)$/i.test(form);
  const speciesTags = inferSpeciesTags(transformed ? form : race);
  const isFurryRaceOrForm = Boolean(speciesTags);

  const formDescription = character.formDescription
    ? String(character.formDescription).replace(/\s+/g, ' ').slice(0, 260)
    : '';
  const identityAnchor = character.portraitIdentity
    ? String(character.portraitIdentity).replace(/\s+/g, ' ').slice(0, 120)
    : '';

  const subjectLine = transformed
    ? (fullFeral
      ? `feral ${form}, quadruped animal anatomy, four legs, paws and tail, expressive eyes`
      : `${soloTag}, ${speciesTags || `adult ${form} form`}, ${form}`)
    : `${soloTag}, ${isFurryRaceOrForm ? speciesTags : 'adult human'}, ${race} ${cls}`;

  const matureTag = getComfySettings().matureVisuals ? 'alluring fantasy silhouette, expressive pose' : '';
  const details = [
    style,
    `full body character portrait of ${character.name || 'an adult adventurer'}`,
    subjectLine,
    `${cls} adventure attire`,
    identityAnchor,
    transformed ? formDescription : '',
    transformed ? '' : (character.description ? String(character.description).replace(/\s+/g, ' ').slice(0, 260) : ''),
    matureTag,
    'looking at viewer, detailed fluffy fur, full figure head to toe, BREAK, depth of field, atmospheric RPG background',
  ].filter(Boolean);
  return details.join(', ');
}

/**
 * Build a Pollinations (or configured) image URL.
 * `options` accepts either a provider string (legacy) or an object with
 * provider, width, height, seed, model and enhance.
 */
export async function generateImage(prompt, options = {}) {
  const opts = typeof options === 'string' ? { provider: options } : options;
  const provider = opts.provider || DEFAULT_IMAGE_PROVIDER;
  const cfg = IMAGE_PROVIDERS[provider] || IMAGE_PROVIDERS[DEFAULT_IMAGE_PROVIDER];

  switch (provider) {
    case 'nova_furry_xl':
    case 'ideogram':
      return `${cfg.baseUrl}/prompt`;

    case 'pollinations': {
      // Classic free tier: one anonymous image at a time, at most 768x768,
      // 45 seconds apart. Model/enhance/high-res are paid — keep this URL free.
      const params = new URLSearchParams({
        width: String(Math.min(768, opts.width || 768)),
        height: String(Math.min(768, opts.height || 512)),
        nologo: 'true',
        safe: 'true',
        seed: String(opts.seed ?? Math.floor(Math.random() * 1_000_000_000)),
      });
      return `${cfg.baseUrl}${encodeURIComponent(prompt)}?${params.toString()}`;
    }

    case 'picsum':
      return `${cfg.baseUrl}${encodeURIComponent(prompt)}/${cfg.defaultParams}`;

    case 'placehold':
      return `${cfg.baseUrl}${cfg.defaultParams}${encodeURIComponent(prompt)}`;

    default:
      return `${cfg.baseUrl}${encodeURIComponent(prompt)}?${cfg.defaultParams}`;
  }
}

/**
 * Build a rich, comma-separated prompt suitable for image generation.
 */
export const SPECIES_COAT_PRESETS = {
  kitsune: [
    'russet-copper fur with cream chest fluff, white-tipped fluffy fox tail, amber slit eyes, lithe agile build',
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
    'russet sand-lynx fur with cream underside, piercing amber pupils, sharp clawed paws',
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

export function proseToBooruTags(prose = '', location = '', weather = '', formOrRace = '') {
  const src = `${prose || ''} ${location || ''} ${weather || ''}`.toLowerCase();
  const tags = [];

  // Lighting & Atmosphere
  if (/night|midnight|moon|starlight/.test(src)) tags.push('night', 'moonlight', 'dramatic shadows');
  else if (/dusk|evening|sunset|twilight/.test(src)) tags.push('twilight', 'warm lantern glow');
  else if (/morning|dawn/.test(src)) tags.push('morning light', 'sunbeams');
  if (/rain|storm|downpour/.test(src)) tags.push('rain', 'wet fur', 'glistening');
  else if (/fog|mist/.test(src)) tags.push('mist', 'foggy atmosphere');
  else if (/snow|frost|winter/.test(src)) tags.push('snowfall', 'frost');

  // Location / Biome props
  if (/helios|arcology|synth|neon|conduit|clinic/.test(src)) tags.push('scifi cyberpunk city', 'neon glow', 'chrome magitek');
  else if (/bathhouse|hot spring|pool|steam|tub|soak/.test(src)) tags.push('hot springs', 'bathhouse', 'rising steam', 'wet fur');
  else if (/tavern|inn|hearth|ale|mug|table/.test(src)) tags.push('fantasy tavern', 'wooden beams', 'hearth firelight');
  else if (/forest|timberline|woods|tree|moss|shrine/.test(src)) tags.push('ancient forest', 'mossy shrine', 'glowing runes');
  else if (/crypt|dungeon|vault|stone|catacomb/.test(src)) tags.push('stone dungeon', 'torchlight', 'ancient ruins');
  else if (/port|vespera|dock|ship|harbor|sea/.test(src)) tags.push('wooden docks', 'harbor lanterns', 'dark ocean');
  else if (/aurelia|plaza|guild|market|cobblestone/.test(src)) tags.push('fantasy medieval guild city', 'cobblestone plaza', 'banners');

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

export function generateSceneImagePrompt(scene, character, location, weather, style = IMAGE_STYLES[0].prompt, form = '', customTags = '', identityAnchor = '', companions = []) {
  const speciesTags = inferSpeciesTags(form);
  const booruSceneTags = proseToBooruTags(scene, location, weather, form);
  const lowerScene = String(scene || '').toLowerCase();
  const activeDuo = (companions || []).find(c => c?.name && lowerScene.includes(String(c.name).toLowerCase()));
  const parts = [style];

  if (character) {
    const currentForm = String(form || '').replace(/\s+/g, ' ').trim();
    parts.push(`${activeDuo ? 'duo, 2characters, ' : 'solo, '}${character}${speciesTags ? `, ${speciesTags}` : currentForm ? `, ${currentForm}` : ''}`);
  } else if (speciesTags) {
    parts.push(speciesTags);
  }
  if (identityAnchor) parts.push(String(identityAnchor).replace(/\s+/g, ' ').slice(0, 140));
  if (activeDuo) {
    const duoSpecies = inferSpeciesTags(activeDuo.species || activeDuo.description || '');
    parts.push(`together with ${activeDuo.name}${duoSpecies ? `, ${duoSpecies}` : ''}${activeDuo.coat ? `, ${activeDuo.coat}` : ''}`);
  }
  if (customTags) parts.push(String(customTags).slice(0, 180));
  parts.push(booruSceneTags);
  if (location) parts.push(`scenery, ${location}`);

  parts.push('BREAK', 'detailed background, depth of field, volumetric lighting');

  return parts.join(', ');
}

export function currentScenePrompt(state, styleId = 'painterly') {
  const style = IMAGE_STYLES.find(s => s.id === styleId) || IMAGE_STYLES[0];
  const narration = [...(state?.history || [])]
    .reverse()
    .find(entry => entry.type === 'narration')?.text || '';
  const formOrRace = state?.character?.form || state?.character?.race || '';
  return generateSceneImagePrompt(
    narration,
    state?.character?.name,
    state?.currentLocation,
    state?.weather,
    style.prompt,
    formOrRace,
    '',
    state?.character?.portraitIdentity || '',
    state?.companions || [],
  );
}

// Fetch the generated JPEG so a 402/429 can be reported cleanly instead of
// rendering Pollinations' error card as if it were the scene.
export async function requestImage(prompt, options = {}) {
  const opts = typeof options === 'string' ? { provider: options } : options;
  const comfyCfg = getComfySettings();
  const provider = opts.provider || comfyCfg.provider || DEFAULT_IMAGE_PROVIDER;
  if (isLocalImageProvider(provider)) {
    return requestComfyImage(prompt, { ...comfyCfg, ...opts, provider });
  }
  const cooldown = getImageCooldown();
  if (cooldown > 0) {
    return { ok: false, error: `Free images are limited to one per ${IMAGE_COOLDOWN_SECONDS}s. Ready in ${cooldown}s.`, retryAfter: cooldown };
  }
  const url = await generateImage(prompt, opts);
  try {
    let res = await fetch(url, { signal: AbortSignal.timeout(120000) });
    if (res.status >= 500) {
      await new Promise(resolve => setTimeout(resolve, 1500));
      res = await fetch(url, { signal: AbortSignal.timeout(120000) });
    }
    if (res.status === 402 || res.status === 429) {
      const retryAfter = parseInt(res.headers.get('Retry-After') || String(IMAGE_COOLDOWN_SECONDS), 10) || IMAGE_COOLDOWN_SECONDS;
      markImageRequest(retryAfter);
      return { ok: false, error: `The free image budget is in use. Ready in ${retryAfter}s.`, retryAfter };
    }
    if (!res.ok) {
      return { ok: false, error: `Image service returned HTTP ${res.status}.` };
    }
    const blob = await res.blob();
    markImageRequest();
    return { ok: true, url, localUrl: URL.createObjectURL(blob), blob };
  } catch (err) {
    return { ok: false, error: err.name === 'TimeoutError' ? 'The image request timed out.' : (err.message || 'The image service is unreachable.') };
  }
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

