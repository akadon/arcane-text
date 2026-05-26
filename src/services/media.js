// --- Constants -----------------------------------------------------------

export const TTS_VOLUME = 0.9;
export const TTS_RATE = 0.95;

export const IMAGE_PROVIDERS = {
  pollinations: {
    name: 'Pollinations',
    baseUrl: 'https://image.pollinations.ai/prompt/',
    defaultParams: 'width=512&height=512&nologo=true',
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
export function speakNarration(text, voiceIndex = 0) {
  if (!isTtsSupported()) return;

  // Cancel anything currently speaking so we don't overlap.
  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  const voices = getVoices();

  if (voices.length > 0 && voiceIndex < voices.length) {
    utterance.voice = voices[voiceIndex];
  }

  utterance.volume = TTS_VOLUME;
  utterance.rate = TTS_RATE;

  window.speechSynthesis.speak(utterance);
}

/**
 * Immediately cancel any in-progress or queued speech.
 */
export function stopSpeaking() {
  if (!isTtsSupported()) return;
  window.speechSynthesis.cancel();
}

// --- Image Generation ----------------------------------------------------

/**
 * Generate (or retrieve) an image for a given prompt.
 *
 * @param {string} prompt   The image description.
 * @param {string} provider Key in IMAGE_PROVIDERS (default 'pollinations').
 * @returns {string}        A URL to the generated image.
 */
export async function generateImage(prompt, provider = 'pollinations') {
  const cfg = IMAGE_PROVIDERS[provider] || IMAGE_PROVIDERS.pollinations;

  switch (provider) {
    case 'pollinations':
      return `${cfg.baseUrl}${encodeURIComponent(prompt)}?${cfg.defaultParams}`;

    case 'picsum':
      // Seeds a deterministic placeholder so repeated calls for the same
      // prompt return the same image.
      return `${cfg.baseUrl}${encodeURIComponent(prompt)}/${cfg.defaultParams}`;

    case 'placehold':
      return `${cfg.baseUrl}${cfg.defaultParams}${encodeURIComponent(prompt)}`;

    default:
      // Generic fallback: base URL + encoded prompt + query string.
      return `${cfg.baseUrl}${encodeURIComponent(prompt)}?${cfg.defaultParams}`;
  }
}

/**
 * Build a rich, comma-separated prompt string suitable for image generation
 * from the current scene context.
 *
 * @param {string} scene     Description of the scene / action taking place.
 * @param {string} character Name or description of the main character.
 * @param {string} location  The location name or description.
 * @param {string} weather   Weather or atmospheric conditions.
 * @returns {string}         A detailed prompt.
 */
export function generateSceneImagePrompt(scene, character, location, weather) {
  const parts = ['fantasy art', 'digital painting'];

  if (character) parts.push(`${character} in the foreground`);
  if (scene) parts.push(scene);
  if (location) parts.push(`set in ${location}`);
  if (weather) parts.push(`${weather} atmosphere`);

  parts.push('dramatic lighting', 'high detail', 'cinematic composition');

  return parts.join(', ');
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
  // history is expected to be an array of turn/action strings.
  const history = Array.isArray(state.history) ? state.history : [];

  const historyText = history.join(' ');
  const wordsWritten = historyText ? historyText.split(/\s+/).filter(Boolean).length : 0;

  // Heuristic: count turns that mention combat-related keywords.
  const combatKeywords = /\b(attack|combat|initiative|roll|damage|hp|armor|weapon|slash|stab|shoot|spell|fireball)\b/i;
  const combatEncounters = history.filter((turn) =>
    typeof turn === 'string' && combatKeywords.test(turn),
  ).length;

  // Heuristic: count unique NPC names mentioned (capitalized proper nouns
  // that look like character names). This is a rough estimate.
  const npcPattern = /\b[A-Z][a-z]+ (?:the )?[A-Z][a-z]+\b/g;
  const npcs = new Set();
  for (const turn of history) {
    if (typeof turn !== 'string') continue;
    const matches = turn.match(npcPattern) || [];
    for (const m of matches) npcs.add(m.toLowerCase());
  }
  const npcsMet = npcs.size;

  // Heuristic: unique location-like mentions.
  const locationPattern = /\b(?:in|at|to|from) the ([A-Z][a-z]+(?: [A-Z][a-z]+)*)\b/g;
  const locations = new Set();
  for (const turn of history) {
    if (typeof turn !== 'string') continue;
    let m;
    while ((m = locationPattern.exec(turn)) !== null) {
      locations.add(m[1].toLowerCase());
    }
  }
  const locationsDiscovered = locations.size;

  // Count quest completions.
  const questPattern = /\b(quest|mission|task) (?:complete|finished|done|accomplished)\b/i;
  const questLinePattern = /\bcompleted (?:the |a )?(?:quest|mission|task)[:.]?\s*["']?([^"'.]+)/gi;
  const questSet = new Set();
  for (const turn of history) {
    if (typeof turn !== 'string') continue;
    let m;
    while ((m = questLinePattern.exec(turn)) !== null) {
      questSet.add(m[1].toLowerCase().trim());
    }
  }
  const questsCompleted =
    questSet.size > 0
      ? questSet.size
      : history.filter((t) => typeof t === 'string' && questPattern.test(t)).length;

  // Gold earned — look for explicit "earned X gold" or "received X gp" patterns.
  let goldEarned = 0;
  const goldPattern = /\b(?:earned?|received?|found|looted?|gained?|collected?|rewarded?)\s+(\d+)\s+(?:gold|gp|coins)\b/gi;
  for (const turn of history) {
    if (typeof turn !== 'string') continue;
    let m;
    while ((m = goldPattern.exec(turn)) !== null) {
      goldEarned += parseInt(m[1], 10) || 0;
    }
  }

  // Achievements — look for explicit unlock mentions.
  const achievementPattern = /\bachievement (?:unlocked|earned|gained)[:.]?\s*["']?([^"'.]+)/gi;
  const achievementSet = new Set();
  for (const turn of history) {
    if (typeof turn !== 'string') continue;
    let m;
    while ((m = achievementPattern.exec(turn)) !== null) {
      achievementSet.add(m[1].toLowerCase().trim());
    }
  }
  const achievementsUnlocked = achievementSet.size;

  const totalTurns = history.length;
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

// Voice activity levels for visual indicator
export function getVoiceLevel(analyser) {
  // if analyser node is provided, return RMS volume 0-1
}
