// --- Rest Mechanics (#3) ---
export function checkRestSafety(location, weather, timeOfDay) {
  const dangerousLocations = ['dungeon', 'wilderness', 'ruins', 'cave', 'forest'];
  const locationLower = (location || '').toLowerCase();
  const isDangerous = dangerousLocations.some(d => locationLower.includes(d));
  const badWeather = ['storm', 'rain', 'snow'].includes(weather);
  const isNight = timeOfDay === 'night';

  if (!isDangerous && !badWeather) return { safe: true, chance: 0 };
  if (isDangerous && badWeather) return { safe: false, chance: 0.6 };
  if (isDangerous || isNight) return { safe: false, chance: 0.35 };
  return { safe: true, chance: 0.1 };
}

// --- Random Encounter Tables (#25) ---
export const ENCOUNTER_TABLES = {
  forest: [
    'A hunting wolf circles your camp, eyes gleaming in the dark.',
    'An old hermit offers to share his fire in exchange for news.',
    'Strange lights dance between the trees — wisps, or something worse.',
    'You stumble upon an ancient stone altar, moss-covered and humming faintly.',
    'A merchant caravan is camped nearby. They seem wary but not hostile.',
    'A dryad steps from an old oak tree. She has a request.',
  ],
  dungeon: [
    'Dripping echoes in the darkness ahead. Something moves.',
    'A collapsed passage reveals a hidden chamber beyond.',
    'Skeletal remains lie against the wall. A journal is clutched in bony fingers.',
    'A gelatinous cube oozes around the corner, filled with floating debris.',
    'Ancient runes on the wall glow faintly blue when you approach.',
    'You hear chanting echoing from somewhere deep below.',
  ],
  town: [
    'A street urchin tugs at your sleeve with a tip.',
    'The town watch is conducting a search. They eye you suspiciously.',
    'A traveling minstrel is performing in the square. The crowd is rapt.',
    'A wanted poster bears a face that looks remarkably like yours.',
    'A merchant offers you a "special deal" from beneath his stall.',
  ],
  mountain: [
    'A rockslide blocks the path ahead. There might be another way around.',
    'An eagle circles overhead, watching you with unsettling intelligence.',
    'The bones of a large creature jut from the snow. They are not old.',
    'A cave mouth exhales warm air. Something large breathes within.',
  ],
  swamp: [
    'Bubbles rise from murky water. The stench is overwhelming.',
    'A hunched figure poles a raft through the mist. It beckons.',
    'Will-o\'-wisps dance over the bog, promising to lead you to safety.',
    'An abandoned hut tilts on stilts above the muck. A light burns inside.',
  ],
};

export function getRandomEncounter(biome = 'forest', random = Math.random) {
  const table = ENCOUNTER_TABLES[biome] || ENCOUNTER_TABLES.forest;
  return table[Math.floor(random() * table.length)];
}
