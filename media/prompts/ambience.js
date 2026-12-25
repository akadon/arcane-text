import { AMBIENT_SOUNDS } from './speech.js';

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
