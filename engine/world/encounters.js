// Encounter builder — CR-balanced encounter generation, environmental clues, monster harvesting
import { BESTIARY, getLootRarityForDifficulty } from './systems';
import { createCombatEnemy } from '../rules/tactical-open';

export const ENVIRONMENTS = {
  forest: {
    monsters: ['wolf', 'dire_wolf', 'owlbear', 'treant', 'harpy', 'mirage_panther'],
    clues: ['torn fur on low branches', 'large claw marks on a trunk', 'a half-eaten deer carcass', 'strange howls echoing between trees', 'tracks leading into the undergrowth'],
    hazards: ['poisonous mushrooms', 'hidden ravine', 'thorny thicket', 'slippery moss on rocks'],
  },
  dungeon: {
    monsters: ['skeleton', 'gelatinous_cube', 'mimic', 'ghoul', 'wraith', 'mind_leech'],
    clues: ['scratch marks on the stone floor', 'a faint smell of decay', 'guttering torchlight that shouldn\'t be lit', 'distant clicking sounds', 'a trail of dried blood'],
    hazards: ['crumbling floor', 'poison dart trap', 'magical darkness', 'portcullis trap'],
  },
  cave: {
    monsters: ['darkmantle', 'rust_monster', 'troll', 'bulette', 'black_pudding', 'cloaker'],
    clues: ['guano on the floor', 'a massive shed skin', 'the ceiling glistens with slime', 'bones picked clean', 'a strange, rhythmic dripping'],
    hazards: ['unstable ceiling', 'underground river', 'toxic gas pocket', 'steep drop into darkness'],
  },
  mountain: {
    monsters: ['harpy', 'roc', 'troll', 'giant', 'manticore', 'young_shadow_dragon'],
    clues: ['massive feathers on the trail', 'a half-eaten mountain goat', 'claw marks on sheer rock faces', 'an eerie silence followed by wingbeats', 'bones in a nest of broken trees'],
    hazards: ['avalanche risk', 'thin air', 'sheer cliff face', 'sudden rockslide'],
  },
  swamp: {
    monsters: ['black_dragon', 'hydra', 'will_o_wisp', 'shambling_mound', 'green_hag', 'lizardfolk'],
    clues: ['bubbles rising from murky water', 'footprints filling with dark water', 'a strange green glow in the fog', 'half-submerged ruined structures', 'the smell of rot and methane'],
    hazards: ['quicksand', 'disease-infested water', 'poison gas bubble', 'entangling vines'],
  },
  desert: {
    monsters: ['fire_elemental', 'young_blue_dragon', 'roc', 'mummy', 'phase_spider', 'death_knight'],
    clues: ['tracks in the sand that stop abruptly', 'a weathered obelisk covered in runes', 'the bleached bones of a large creature', 'distant mirages that move against the wind', 'a buried chest, half-exposed'],
    hazards: ['sandstorm', 'sinkhole', 'extreme heat', 'dehydration risk'],
  },
  urban: {
    monsters: ['doppelganger', 'assassin', 'invisible_stalker', 'succubus', 'rakshasa', 'vampire'],
    clues: ['a wanted poster with a familiar face', 'whispers about strange disappearances', 'a dropped, bloodstained cloak', 'guards avoiding a certain alley', 'a symbol drawn on a wall — fresh'],
    hazards: ['collapsing building', 'angry mob', 'sewage flow', 'rooftop chase'],
  },
  coastal: {
    monsters: ['water_elemental', 'young_bronze_dragon', 'harpy', 'invisible_stalker', 'banshee', 'ghost_ship'],
    clues: ['shipwreck debris on the shore', 'strange lights out at sea', 'tide pools with unnatural colors', 'a message in a bottle, still wet', 'fishermen refusing to sail'],
    hazards: ['rogue wave', 'rip current', 'crumbling cliff edge', 'sudden storm'],
  },
  ruins: {
    monsters: ['golem', 'wraith', 'flameskull', 'stone_giant', 'demilich', 'death_knight'],
    clues: ['faded murals depicting a catastrophe', 'shattered guardian statues', 'an inscription in a dead language', 'fresh torches in an ancient hall', 'the sound of ghostly chanting'],
    hazards: ['collapsing archway', 'ancient curse', 'magical ward', 'crumbling staircase'],
  },
  scifi: {
    monsters: ['chrome_stalker', 'nanite_swarm', 'rift_automaton', 'cyber_hound', 'arcology_warden'],
    clues: ['flickering holo-warning runes', 'a puddle of iridescent coolant', 'boot-print scuffs beside a security seal', 'a cracked datashard still humming'],
    hazards: ['arcing conduit', 'nanite fog vent', 'laser perimeter grid', 'depressurizing airlock'],
  },
};

// Environmental clue generation
export function getEnvironmentalClue(environment, random = Math.random) {
  const env = ENVIRONMENTS[environment] || ENVIRONMENTS.forest;
  return env.clues[Math.floor(random() * env.clues.length)];
}

export function getEnvironmentalHazard(environment, random = Math.random) {
  const env = ENVIRONMENTS[environment] || ENVIRONMENTS.forest;
  return env.hazards[Math.floor(random() * env.hazards.length)];
}

export function getEnvironmentMonsters(environment) {
  const env = ENVIRONMENTS[environment] || ENVIRONMENTS.forest;
  return [...env.monsters];
}

// CR-balanced encounter builder
export function buildEncounter(partyLevel, environment, partySize = 1, random = Math.random) {
  const env = ENVIRONMENTS[environment] || ENVIRONMENTS.forest;
  const difficulty = getLootRarityForDifficulty('Medium', false, random);

  // Calculate encounter budget
  const xpThresholds = {
    1: { easy: 25, medium: 50, hard: 75, deadly: 100 },
    2: { easy: 50, medium: 100, hard: 150, deadly: 200 },
    3: { easy: 75, medium: 150, hard: 225, deadly: 400 },
    4: { easy: 125, medium: 250, hard: 375, deadly: 500 },
    5: { easy: 250, medium: 500, hard: 750, deadly: 1100 },
    6: { easy: 300, medium: 600, hard: 900, deadly: 1400 },
    7: { easy: 350, medium: 750, hard: 1100, deadly: 1700 },
    8: { easy: 450, medium: 900, hard: 1400, deadly: 2100 },
    9: { easy: 550, medium: 1100, hard: 1600, deadly: 2400 },
    10: { easy: 600, medium: 1200, hard: 1900, deadly: 2800 },
  };

  const thresholds = xpThresholds[Math.min(partyLevel, 10)] || xpThresholds[10];
  const budget = thresholds.medium * partySize;

  // Select monsters within budget
  const available = env.monsters
    .map(key => ({ key, name: BESTIARY[key]?.name || key, ...(BESTIARY[key] || { cr: 1 }) }))
    .filter(m => m.cr <= partyLevel + 2);

  const enemies = [];
  let remainingBudget = budget;

  while (remainingBudget > 0 && available.length > 0 && enemies.length < partySize * 3) {
    const candidates = available.filter(m => (m.cr * 100) <= remainingBudget);
    if (candidates.length === 0) break;

    const monster = candidates[Math.floor(random() * candidates.length)];
    const monsterData = BESTIARY[monster.key] || monster;
    const attack = monsterData?.attacks?.[0];
    const baseEnemy = createCombatEnemy({
      name: monsterData?.name || monster.name || monster.key,
      cr: monster.cr,
      hp: monsterData?.hp || (10 + monster.cr * 15),
      ac: monsterData?.ac || (10 + Math.floor(monster.cr / 2)),
      attackBonus: attack?.hit ?? monsterData?.attackBonus ?? (2 + Math.floor(monster.cr / 2)),
      damage: attack?.damage || monsterData?.damage || `1d6+${Math.floor(monster.cr / 2)}`,
      damageType: attack?.type || monsterData?.damageType || 'bludgeoning',
      abilities: monsterData?.abilities || [],
    }, partyLevel, random);
    enemies.push({
      ...baseEnemy,
      lootTier: difficulty,
      biome: environment,
    });
    remainingBudget -= monster.cr * 100;
  }

  return {
    enemies,
    environment,
    clues: [getEnvironmentalClue(environment, random), getEnvironmentalClue(environment, random)],
    hazard: random() < 0.3 ? getEnvironmentalHazard(environment, random) : null,
    difficulty,
    totalCr: enemies.reduce((sum, e) => sum + e.cr, 0),
    budgetUsed: budget - remainingBudget,
  };
}

// Monster part harvesting
export const MONSTER_PARTS = {
  wolf: [{ name: 'Wolf Pelt', type: 'hide', uses: ['cloak', 'gloves'] }, { name: 'Wolf Fang', type: 'bone', uses: ['dagger', 'necklace'] }],
  dire_wolf: [{ name: 'Dire Wolf Pelt', type: 'hide', uses: ['armor', 'cloak'] }, { name: 'Dire Fang', type: 'bone', uses: ['spear', 'amulet'] }],
  owlbear: [{ name: 'Owlbear Hide', type: 'hide', uses: ['armor'] }, { name: 'Owlbear Claw', type: 'bone', uses: ['weapon'] }, { name: 'Owlbear Beak', type: 'bone', uses: ['helmet'] }],
  dragon: [{ name: 'Dragon Scale', type: 'scale', uses: ['armor', 'shield'] }, { name: 'Dragon Fang', type: 'bone', uses: ['dagger'] }, { name: 'Dragon Blood', type: 'essence', uses: ['potion'] }],
  troll: [{ name: 'Troll Hide', type: 'hide', uses: ['armor'] }, { name: 'Troll Blood', type: 'essence', uses: ['healing potion'] }],
  basilisk: [{ name: 'Basilisk Eye', type: 'organ', uses: ['petrification antidote'] }, { name: 'Basilisk Scale', type: 'scale', uses: ['shield'] }],
  wraith: [{ name: 'Wraith Essence', type: 'essence', uses: ['enchantment'] }, { name: 'Ectoplasm', type: 'essence', uses: ['ghost touch weapon'] }],
  default: [{ name: 'Monster Parts', type: 'misc', uses: ['alchemy'] }],
};

export function harvestMonster(monsterName, random = Math.random) {
  const parts = MONSTER_PARTS[monsterName] || MONSTER_PARTS.default;
  const harvested = [];
  for (const part of parts) {
    if (random() < 0.6) {
      const partId = random !== Math.random
        ? `${part.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${Math.floor(random() * 0x7fffffff).toString(36)}`
        : `${part.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${Date.now().toString(36)}`;
      harvested.push({
        id: partId,
        ...part,
      });
    }
  }
  return harvested;
}
