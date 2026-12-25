const MODIFIERS = [
  'Forgotten', 'Sunken', 'Ashen', 'Frozen', 'Gilded', 'Haunted', 'Holy', 'Cursed',
  'Overgrown', 'Drowned', 'Shattered', 'Whispering', 'Moonlit', 'Bloodstained', 'Silent',
  'Windswept', 'Crystal', 'Shadowed', 'Burning', 'Abandoned',
];

const FEATURES = [
  'candles burn without wind',
  'the stones remember every footstep',
  'a bell rings only when someone lies',
  'the air tastes of iron and rain',
  'old roots push through the paving',
  'the shadows point the wrong way',
  'a distant song never quite resolves',
  'the walls are warm to the touch',
  'fresh footprints cross the floor and vanish',
  'the smell of bread hides something older',
  'rain falls upward beyond the threshold',
  'every mirror has been turned to the wall',
];

const HOOKS = [
  'A local {keeper} knows why {secret} is hidden here.',
  'A frightened child offers {treasure} in exchange for protection from {danger}.',
  'Someone has painted a {mark} on the door and no one will explain it.',
  'The last visitor left a journal with the final page torn out.',
  'A faction called {faction} has been seen asking about {artifact}.',
  'At night, {danger} can be heard repeating a name that is not its own.',
  'The keeper refuses to enter the deepest room after dark.',
  'A rival party is already here, pretending to be travelers.',
  'An old debt is owed to {faction}, and the collector has arrived.',
  'The place is a copy of somewhere else, but one detail is wrong.',
  'A sealed letter is addressed to the player in familiar handwriting.',
  'The local children dare each other to touch the {mark} and run.',
];

const ENVIRONMENTS = [
  {
    key: 'town', label: 'Town', tags: ['urban', 'civilization'],
    types: ['Market Square', 'Temple District', 'Guildhall', 'Riverside', 'Old Quarter', 'Cemetery'],
  },
  {
    key: 'city', label: 'City', tags: ['urban', 'capital'],
    types: ['Grand Bazaar', 'Noble Quarter', 'Undercity', 'Harbor Docks', 'Cathedral', 'Prison'],
  },
  {
    key: 'temple', label: 'Temple', tags: ['sacred', 'divine'],
    types: ['Ruined Temple', 'Mountain Shrine', 'Sunken Chapel', 'Oracle Hall', 'Monastery', 'Catacombs'],
  },
  {
    key: 'forest', label: 'Forest', tags: ['wilderness', 'nature'],
    types: ['Ancient Grove', 'Hunting Trail', 'Moonlit Clearing', 'Spider Wood', 'Ranger Camp', 'Hollow Tree'],
  },
  {
    key: 'dungeon', label: 'Dungeon', tags: ['underground', 'danger'],
    types: ['Collapsed Hall', 'Flooded Cell', 'Prison Block', 'Ritual Chamber', 'Treasure Vault', 'Bone Pit'],
  },
  {
    key: 'cave', label: 'Cave', tags: ['underground', 'nature'],
    types: ['Crystal Cavern', 'Echo Grotto', 'Lava Tube', 'Bat Colony', 'Underground Lake', 'Fungal Warren'],
  },
  {
    key: 'mountain', label: 'Mountain', tags: ['wilderness', 'highland'],
    types: ['Wind Pass', 'Frozen Peak', 'Eagle Nest', 'Stone Bridge', 'Avalanche Scar', "Hermit's Cave"],
  },
  {
    key: 'swamp', label: 'Swamp', tags: ['wilderness', 'wetland'],
    types: ['Sunken Village', 'Reed Maze', 'Witch Hut', 'Drowned Barrow', 'Crocodile Pool', "Will-o'-Wisp Fen"],
  },
  {
    key: 'desert', label: 'Desert', tags: ['wilderness', 'arid'],
    types: ['Buried Pyramid', 'Dune Sea', 'Oasis', 'Bone Market', 'Sandstorm Ruins', 'Mirage Palace'],
  },
  {
    key: 'coast', label: 'Coast', tags: ['wilderness', 'sea'],
    types: ['Shipwreck Cove', 'Lighthouse', 'Tide Caves', 'Fishing Village', 'Salt Marsh', 'Storm Cliff'],
  },
  {
    key: 'ruins', label: 'Ruins', tags: ['ancient', 'danger'],
    types: ['Fallen Keep', 'Broken Aqueduct', 'Overgrown Forum', 'Shattered Tower', 'Plague Quarter', 'Sealed Gate'],
  },
  {
    key: 'tavern', label: 'Tavern', tags: ['social', 'urban'],
    types: ['Common Room', 'Wine Cellar', 'Gambling Den', 'Stable Yard', 'Private Booth', 'Rooftop'],
  },
  {
    key: 'market', label: 'Market', tags: ['social', 'trade'],
    types: ['Night Bazaar', 'Spice Row', 'Black Market', 'Auction House', 'Curio Stall', 'Bonded Servants Row'],
  },
  {
    key: 'graveyard', label: 'Graveyard', tags: ['sacred', 'death'],
    types: ['Weeping Cemetery', 'Mausoleum', 'Mass Grave', 'Ghost Road', 'Ossuary', "Gravekeeper's Cottage"],
  },
  {
    key: 'tower', label: 'Tower', tags: ['arcane', 'landmark'],
    types: ["Wizard's Tower", 'Bell Tower', 'Watchtower', 'Broken Spire', 'Observatory', 'Clock Tower'],
  },
  {
    key: 'mine', label: 'Mine', tags: ['underground', 'industry'],
    types: ['Abandoned Shaft', 'Crystal Vein', 'Collapsed Tunnel', "Miner's Camp", 'Deep Pit', "Foreman's Office"],
  },
  {
    key: 'island', label: 'Island', tags: ['sea', 'isolated'],
    types: ['Skull Island', 'Coral Atoll', "Hermit's Isle", 'Storm Anchorage', 'Ruined Villa', 'Mermaid Rock'],
  },
  {
    key: 'fey', label: 'Feywild', tags: ['fey', 'dream'],
    types: ['Fairy Ring', 'Hedge Maze', 'Court of Thorns', 'Mirror Pool', 'Goblin Market', 'Dreaming Grove'],
  },
  {
    key: 'fortress', label: 'Fortress', tags: ['military', 'stone'],
    types: ['Outer Wall', 'Great Hall', 'Dungeon Keep', 'Armory', 'Siege Camp', "Commander's Tower"],
  },
  {
    key: 'underworld', label: 'Underworld', tags: ['death', 'infernal'],
    types: ['Ashen Gate', 'River of Souls', 'Bone Court', 'Hellforge', 'Chained Abyss', 'Memory Well'],
  },
];

const usedNames = new Set();

export const PLACES = ENVIRONMENTS.flatMap((environment, environmentIndex) =>
  environment.types.map((type, typeIndex) => {
    const modifier = MODIFIERS[(environmentIndex * 3 + typeIndex) % MODIFIERS.length];
    let name = `${modifier} ${type}`;
    if (usedNames.has(name)) name = `${name} of ${environment.label}`;
    if (usedNames.has(name)) name = `${name} ${environmentIndex + 1}`;
    usedNames.add(name);

    const feature = FEATURES[(environmentIndex + typeIndex * 2) % FEATURES.length];
    const hook = HOOKS[(environmentIndex * 2 + typeIndex) % HOOKS.length];
    const description = `A ${environment.label.toLowerCase()} ${type.toLowerCase()} where ${feature}. ${hook}`;

    return {
      id: `place_${environment.key}_${typeIndex + 1}`,
      name,
      type,
      environment: environment.key,
      environmentLabel: environment.label,
      tags: [...environment.tags, 'location'],
      description,
      sensory: `Use the senses: ${feature}. The air, sound and light should suggest {mood}.`,
      hook,
      hooks: [
        hook,
        `Someone here remembers {secret}, but will only speak for {payment}.`,
        `A hidden door waits behind {mark}; opening it reveals {danger}.`,
      ],
      encounterSeeds: [
        `A {creature} is drawn to {artifact} in this ${type.toLowerCase()}.`,
        `{faction} agents arrive looking for {keeper}.`,
        `The place itself reacts when {trigger} happens.`,
      ],
      treasureSeeds: [
        `A cache of {treasure} lies where no one looks.`,
        `An old shrine holds {relic}, but taking it wakes {danger}.`,
      ],
      npcSeeds: [
        `{keeper} runs this place and hides {secret}.`,
        `A nervous {role} offers help in exchange for {payment}.`,
      ],
      placeholders: ['{keeper}', '{secret}', '{danger}', '{faction}', '{artifact}', '{mark}', '{treasure}', '{creature}', '{trigger}', '{relic}'],
      aiPrompt: `Describe ${name} as a ${environment.label} location in a tabletop RPG. Use this sensory detail: ${feature}. Seed the scene with a local figure ({keeper}), a hidden thread ({secret}) and a visible danger ({danger}). Do not resolve the hidden thread; leave room for the player's choices.`,
      count: 1,
    };
  })
);

export function getRandomPlace({ environment, type } = {}, random = Math.random) {
  let pool = PLACES;
  if (environment) pool = pool.filter(place => place.environment === String(environment).toLowerCase());
  if (type) pool = pool.filter(place => place.type.toLowerCase().includes(String(type).toLowerCase()));
  if (pool.length === 0) pool = PLACES;
  return pool[Math.floor(random() * pool.length)];
}

export function searchPlaces(query = '') {
  const q = String(query).toLowerCase();
  if (!q) return PLACES;
  return PLACES.filter(place =>
    `${place.name} ${place.type} ${place.environmentLabel} ${place.description} ${place.tags.join(' ')}`.toLowerCase().includes(q)
  );
}
