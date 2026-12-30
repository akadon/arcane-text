import { PLACES } from '../catalog/content/places';
import { generateFaction } from '../world/factions';
import { generateName } from '../world/names';
import { createSeededRng } from '../rules/prng';
import { applyActiveModPacks } from '../rules/mod-loader';
import { hydrateTemplate } from './story-deck';
import { pickSeasonalArc } from './seasonal-arcs';
import { randomSpeciesCoat } from '../../media/prompts/media';
import { simulateWorldLegends, createHeroHooks } from '../world/legends-nemesis.js';
import { createFactionEntity } from '../world/factions-assets.js';
import { createAffordanceWorld } from './affordance-graph.js';
import { generateReligionsFromLegends, buildNpcSchedules, tickSettlement } from '../world/living-systems.js';

function seededRng(seedInput = 1337) {
  return createSeededRng(seedInput);
}

// Core anchor regions of one consistent living world:
// Starts in Aurelia Crossing (classic isekai MMORPG guild hub), radiating out
// to wilds, dungeons, gothic coasts, fey borders, and the distant sci-fi arcology Helios-9.
const CORE_ATLAS_NODES = [
  {
    name: 'Aurelia Crossing',
    subtitle: 'Adventurer Guild Hub',
    environment: 'town',
    regionStyle: 'isekai_hub',
    x: 0,
    y: 0,
    danger: 1,
    status: 'charted',
    faction: "Adventurer's Vanguard",
    speciesAttitude: 'cosmopolitan (beastfolk & humans trade freely under Guild Charter)',
    summary: 'A bustling circular walled city of cobblestone plazas, a towering Guild Hall, glowing bounty boards, market stalls, apothecaries, and four grand frontier gates.',
    landmarks: ['Guild Hall & Bounty Board', 'Fountain Market Plaza', 'Hearthstone Inn', 'North Frontier Gate'],
  },
  {
    name: 'Whispering Timberline',
    subtitle: 'Beast-Haunted Frontier Wood',
    environment: 'world',
    regionStyle: 'frontier_wilds',
    x: -115,
    y: -85,
    danger: 2,
    status: 'rumored',
    faction: 'Wildheart Circle',
    speciesAttitude: 'beastfolk_welcoming (shrine-kin and wild-touched find safe trails)',
    summary: 'Ancient cedar wilds just outside the West Gate where fox-shrines glow at dusk and hex-beasts stalk careless travelers.',
    landmarks: ['Old Ranger Watch', 'Fox-Lantern Shrine', 'Mossy Crossroads'],
  },
  {
    name: 'Hollowbone Crypts',
    subtitle: 'Sunken Dungeon Vault',
    environment: 'cave',
    regionStyle: 'dungeon_depths',
    x: 118,
    y: -78,
    danger: 3,
    status: 'rumored',
    faction: 'Crimson Veil Syndicate',
    summary: 'Collapsed limestone vaults beneath the eastern ridge, crawling with mimics, sealed relics, and treasure hunters.',
    landmarks: ['Iron Portcullis', 'Echoing Ossuary', 'Sealed Relic Chamber'],
  },
  {
    name: 'Vespera Port',
    subtitle: 'Smugglers & Lantern Harbor',
    environment: 'town',
    regionStyle: 'harbor_city',
    x: -135,
    y: 96,
    danger: 2,
    status: 'rumored',
    faction: 'Crimson Veil Syndicate',
    summary: 'A rain-slicked cliffside port of sea-lantern taverns, black-market auctions, and ships carrying forbidden curios across the mist.',
    landmarks: ['Tide Gate Docks', 'Night Bazaar', 'Harbormaster Tower'],
  },
  {
    name: 'Drowned Bellmire',
    subtitle: 'Flooded Marsh & Chapel',
    environment: 'world',
    regionStyle: 'sunken_gothic',
    x: 122,
    y: 102,
    danger: 3,
    status: 'rumored',
    faction: 'Wildheart Circle',
    summary: 'Misty fens where a sunken bell tolls beneath black water whenever an ancient oath or curse wakes.',
    landmarks: ['Sunken Bell Tower', 'Reed Causeway', 'Witch’s Stilt-Hut'],
  },
  {
    name: 'Moonthorn Glade',
    subtitle: 'Fey Border Court',
    environment: 'world',
    regionStyle: 'fey_court',
    x: -225,
    y: -15,
    danger: 4,
    status: 'unseen',
    faction: 'Wildheart Circle',
    summary: 'A twilight ring of silver birches where polite fey offer irresistible bargains, glamours, and body-warping charms.',
    landmarks: ['Ring of Thorns', 'Mirror Pool', 'Goblin Silk Market'],
  },
  {
    name: 'Helios-9 Arcology',
    subtitle: 'Sci-Fi Rift Spire City',
    environment: 'scifi',
    regionStyle: 'scifi_arcology',
    x: 225,
    y: -12,
    danger: 4,
    status: 'rumored',
    faction: 'Helios Directorate',
    summary: 'A gleaming futuristic spire-city risen around an ancient Rift—chrome skyways, neon transit rails, cybernetic clinics, plasma wards, and memory-brokers.',
    landmarks: ['Rift Bridge Checkpoint', 'Neon Transit Concourse', 'Synth-Clinic Row', 'Directorate Spire'],
  },
  {
    name: 'Crystal Rift Caverns',
    subtitle: 'Subterranean Aether Mines',
    environment: 'cave',
    regionStyle: 'crystal_depths',
    x: 15,
    y: -175,
    danger: 4,
    status: 'unseen',
    faction: 'Helios Directorate',
    speciesAttitude: 'pragmatic (Directorate surveyors value utility over bloodline)',
    summary: 'Bioluminescent crystal tunnels linking old dwarf shafts to the pulsing energy conduits beneath Helios-9.',
    landmarks: ['Luminous Vein', 'Subway Conduit', 'Shattered Vault'],
  },
  {
    name: 'Highcrown Bastion',
    subtitle: 'Purist Sun-Church Citadel',
    environment: 'town',
    regionStyle: 'purist_citadel',
    x: 170,
    y: -158,
    danger: 3,
    status: 'rumored',
    faction: 'Order of the Unblemished Sun',
    speciesAttitude: 'purist_human (suspicious of beastfolk & wild-hexed; Church inquisitors enforce purity tolls)',
    summary: 'A gleaming alabaster hill-fortress ruled by the Order of the Unblemished Sun, where inquisitors inspect travelers for hex-marks and sell consecrated wards.',
    landmarks: ['Sunspire Cathedral', 'Inquisitor Gatehouse', 'Sanctuary Market'],
  },
  {
    name: 'Fanghearth Warren',
    subtitle: 'Beastfolk Clan Sanctuary',
    environment: 'town',
    regionStyle: 'beastfolk_enclave',
    x: -205,
    y: 162,
    danger: 2,
    status: 'rumored',
    faction: 'Wildheart Circle',
    speciesAttitude: 'beastfolk_welcoming (kitsune, wolfkin, felinids & transformed kin enjoy clan hospitality and lower prices)',
    summary: 'Lantern-lit timber terraces carved around warm geothermal springs where beastfolk clans, hex-alchemists, and runaways trade freely.',
    landmarks: ['Cedar Hot Springs', 'Nine-Tail Tea House', 'Clan Forge'],
  },
];

const CORE_ATLAS_EDGES = [
  ['Aurelia Crossing', 'Whispering Timberline'],
  ['Aurelia Crossing', 'Hollowbone Crypts'],
  ['Aurelia Crossing', 'Vespera Port'],
  ['Aurelia Crossing', 'Drowned Bellmire'],
  ['Whispering Timberline', 'Moonthorn Glade'],
  ['Whispering Timberline', 'Crystal Rift Caverns'],
  ['Hollowbone Crypts', 'Crystal Rift Caverns'],
  ['Hollowbone Crypts', 'Helios-9 Arcology'],
  ['Hollowbone Crypts', 'Highcrown Bastion'],
  ['Crystal Rift Caverns', 'Highcrown Bastion'],
  ['Drowned Bellmire', 'Helios-9 Arcology'],
  ['Vespera Port', 'Moonthorn Glade'],
  ['Vespera Port', 'Fanghearth Warren'],
  ['Whispering Timberline', 'Fanghearth Warren'],
];

const EXTRA_OFFSETS = [
  { x: -12, y: 182, anchor: 'Drowned Bellmire' },
  { x: -215, y: -155, anchor: 'Whispering Timberline' },
  { x: 215, y: 155, anchor: 'Helios-9 Arcology' },
];

export const DEFAULT_HUB_LOCATION = 'Aurelia Crossing';

export function buildOpenWorld(seed = Date.now()) {
  const rand = seededRng(seed);

  // 5 persistent living regional factions anchored to real atlas places
  const factions = [
    { ...generateFaction('mercenary_company', "Adventurer's Vanguard", rand, 'fac_vanguard'), territory: ['Aurelia Crossing'], currentGoal: 'protect_frontier' },
    { ...generateFaction('thieves_guild', 'Crimson Veil Syndicate', rand, 'fac_syndicate'), territory: ['Vespera Port', 'Hollowbone Crypts'], currentGoal: 'control_underworld' },
    { ...generateFaction('academic_order', 'Helios Directorate', rand, 'fac_helios'), territory: ['Helios-9 Arcology', 'Crystal Rift Caverns'], currentGoal: 'harvest_rift_energy' },
    { ...generateFaction('druidic_circle', 'Wildheart Circle', rand, 'fac_wildheart'), territory: ['Whispering Timberline', 'Moonthorn Glade', 'Fanghearth Warren'], currentGoal: 'awaken_wild_magic' },
    { ...generateFaction('religious_order', 'Order of the Unblemished Sun', rand, 'fac_sun_church'), territory: ['Highcrown Bastion'], currentGoal: 'purge_wild_hexes' },
  ];

  const nodes = {};
  for (const base of CORE_ATLAS_NODES) {
    nodes[base.name] = {
      ...base,
      visitedCount: base.status === 'charted' ? 1 : 0,
      firstTurn: base.status === 'charted' ? 0 : null,
      lastTurn: base.status === 'charted' ? 0 : null,
    };
  }

  const edges = CORE_ATLAS_EDGES.map(([from, to]) => ({ from, to, turn: 0 }));

  // Add 3 procedural frontier places from PLACES catalog + any active Mod Pack places
  const basePlaceNames = new Set(PLACES.map(p => p.name));
  const placeCatalog = applyActiveModPacks({ places: PLACES }).places;
  const modCustomPlaces = placeCatalog.filter(p => p?.name && !basePlaceNames.has(p.name));
  const usedNames = new Set(Object.keys(nodes));
  const addPlaceNode = (candidate, slot, status = 'unseen') => {
    if (!candidate?.name || usedNames.has(candidate.name)) return;
    usedNames.add(candidate.name);
    const faction = factions[Math.floor(rand() * factions.length)].name;
    const rawEnv = String(candidate.environment || '');
    const env = /scifi|sci-fi|arcology|orbital|cyber|tech/i.test(rawEnv)
      ? 'scifi'
      : /dungeon|cave|mine|underworld/i.test(rawEnv)
        ? 'cave'
        : /town|city|market|tavern|fortress/i.test(rawEnv)
          ? 'town'
          : 'world';
    nodes[candidate.name] = {
      name: candidate.name,
      subtitle: candidate.label || 'Uncharted Site',
      environment: env,
      regionStyle: candidate.environment || 'frontier_wilds',
      x: slot.x,
      y: slot.y,
      danger: Number(candidate.danger) || (2 + Math.floor(rand() * 3)),
      status,
      faction,
      summary: hydrateTemplate(candidate.description || candidate.hook || 'An uncharted corner of the realm.', {
        faction,
        npc: generateName('human', '', rand),
        place: slot.anchor,
      }, rand),
      landmarks: [],
      visitedCount: 0,
      firstTurn: null,
      lastTurn: null,
    };
    edges.push({ from: slot.anchor, to: candidate.name, turn: 0 });
  };
  for (const slot of EXTRA_OFFSETS) {
    const candidate = placeCatalog[Math.floor(rand() * placeCatalog.length)];
    addPlaceNode(candidate, slot, 'unseen');
  }
  modCustomPlaces.slice(0, 6).forEach((modPlace, idx) => {
    const slot = EXTRA_OFFSETS[idx % EXTRA_OFFSETS.length];
    addPlaceNode(modPlace, { ...slot, x: slot.x + 14 * (idx + 1), y: slot.y - 12 * (idx + 1) }, 'rumored');
  });

  const worldGraph = {
    seed,
    current: DEFAULT_HUB_LOCATION,
    nodes,
    edges,
  };

  // 3 living background World Clocks that tick organically as time & turns advance
  const worldClocks = [
    {
      id: 'clock_beast_moon',
      name: 'The Wild Hex Spreads',
      progress: 1,
      max: 6,
      location: 'Whispering Timberline',
      faction: 'Wildheart Circle',
      summary: 'Travelers returning from the Timberline report strange animal-shifting hexes and glowing fox-shrines.',
    },
    {
      id: 'clock_helios_rift',
      name: 'Helios-9 Rift Surge',
      progress: 0,
      max: 6,
      location: 'Helios-9 Arcology',
      faction: 'Helios Directorate',
      summary: 'The futuristic spire-city across the eastern Rift is recruiting mercenaries and leaking strange magitek relics onto Aurelia’s black market.',
    },
    {
      id: 'clock_vespera_smugglers',
      name: 'Syndicate Harbor Lock',
      progress: 0,
      max: 5,
      location: 'Vespera Port',
      faction: 'Crimson Veil Syndicate',
      summary: 'The Crimson Veil is cornering rare curios and cursed artifacts arriving at Vespera’s docks.',
    },
  ];

  const story = {
    id: `open_world_${seed}`,
    title: 'Aurelia — Living Open World',
    genre: 'Open-World Fantasy / Magitek Frontier',
    difficulty: 'Medium',
    startLocation: DEFAULT_HUB_LOCATION,
    description: 'An open, random-chance living world anchored in the adventurer hub of Aurelia Crossing—stretch out into cursed woods, ancient dungeons, fey courts, or the distant sci-fi spires of Helios-9.',
    startPrompt: `You are the Game Master for an open-world, random-chance sandbox RPG set in a single consistent realm anchored at Aurelia Crossing.

THE LIVING WORLD:
- Starting Hub: Aurelia Crossing — a lively isekai-MMORPG adventurer city with a grand Guild Hall, glowing bounty boards, cobblestone Market Plaza, Hearthstone Inn, apothecaries, blacksmiths, and four frontier gates.
- Surrounding Realm (all connected in ONE consistent world): Whispering Timberline (beast-cursed woods & fox-shrines), Hollowbone Crypts (ancient dungeons), Vespera Port (smuggler harbor), Drowned Bellmire (gothic marsh), Moonthorn Glade (fey bargains), Crystal Rift Caverns, and across the eastern Rift lies Helios-9 Arcology—a gleaming futuristic sci-fi/magitek spire-city of neon rails, cybernetic clinics, and chrome towers.
- Open-Ended, Player-Led Play: There is NO fixed linear plot and NO rush. Quiet scenes (waking up, resting, eating, talking, shopping, strolling through town) stay calm and slice-of-life. Let the player roam freely, explore towns (including Helios-9), chat with locals, or take bounties at their own pace.
- No Forced Trouble: Never ambush, attack, kidnap, curse, or spring unsolicited crises out of nowhere. Only introduce danger, combat, or creative hexes when the player knowingly seeks trouble, enters a hazardous frontier/dungeon, or chooses a risky hook — always telegraphing warning signs first with a clear way to talk, avoid, or walk away.`,
    seed: {
      faction: "Adventurer's Vanguard",
      artifact: 'Unmarked Rift Relic',
      villain: '',
      secret: 'The eastern Rift linking Aurelia to Helios-9 is widening',
    },
  };

  // Persistent autonomous furry & fantasy SimAdventurers roaming the same world (no LLM cost)
  const roles = [
    { cls: 'Warrior', species: 'Wolfkin', archetype: 'vanguard', rank: 'Silver' },
    { cls: 'Cleric', species: 'Stagkin', archetype: 'healer', rank: 'Iron' },
    { cls: 'Rogue', species: 'Kitsune', archetype: 'trickster', rank: 'Iron' },
    { cls: 'Mage', species: 'Felinid', archetype: 'vanguard', rank: 'Gold' },
    { cls: 'Ranger', species: 'Aven', archetype: 'trickster', rank: 'Copper' },
    { cls: 'Warlock', species: 'Drakkin', archetype: 'trickster', rank: 'Silver' },
  ];
  const nodeNames = Object.keys(nodes);
  const simAdventurers = roles.map((r, i) => {
    const coat = randomSpeciesCoat(r.species, rand);
    return {
      id: `sim_${i + 1}`,
      name: generateName(r.species, '', rand),
      species: r.species,
      class: r.cls,
      coat,
      preset: r.archetype,
      rank: r.rank,
      level: 1 + (i % 3),
      location: nodeNames[i % nodeNames.length],
      bond: 0,
      recruited: false,
      description: `${r.species} ${r.cls} — ${coat}`,
      lastDeed: `Scouting ${nodeNames[i % nodeNames.length]}`,
    };
  });

  const zoneStates = {
    'Aurelia Crossing': 'hub_safe',
    'Whispering Timberline': 'wild_hex',
    'Helios-9 Arcology': 'rift_checkpoint',
  };

  const worldLegends = simulateWorldLegends({
    seed,
    ticks: 24,
    factions: factions.map(f => f.name),
  });
  const religions = generateReligionsFromLegends(worldLegends);
  const heroHooks = createHeroHooks('Wanderer').hooks;
  const factionAssets = factions.map((f, i) => createFactionEntity({ id: f.id || `fac_${i + 1}`, name: f.name, force: 3 + (i % 3), cunning: 3, wealth: 3 }));
  const settlements = {
    [DEFAULT_HUB_LOCATION]: tickSettlement({ name: DEFAULT_HUB_LOCATION, population: 640, prosperity: 65, safety: 72, priceIndex: 100 }),
    'Vespera Port': tickSettlement({ name: 'Vespera Port', population: 480, prosperity: 58, safety: 45, priceIndex: 105 }),
    'Helios-9 Arcology': tickSettlement({ name: 'Helios-9 Arcology', population: 1200, prosperity: 80, safety: 75, priceIndex: 112 }),
  };
  const sceneAffordances = createAffordanceWorld(
    { [DEFAULT_HUB_LOCATION]: { name: DEFAULT_HUB_LOCATION } },
    {
      bounty_board: { id: 'bounty_board', name: 'Guild Bounty Board', location: DEFAULT_HUB_LOCATION, portable: false, epistemicTopics: ['harbor_contracts'] },
      lantern_post: { id: 'lantern_post', name: 'Brass Lantern Post', location: DEFAULT_HUB_LOCATION, portable: false },
      sealed_satchel: { id: 'sealed_satchel', name: 'Courier Satchel', location: DEFAULT_HUB_LOCATION, portable: true, container: true, open: false },
    },
    DEFAULT_HUB_LOCATION
  );
  const npcSchedules = buildNpcSchedules([
    { name: 'Ottilie', role: 'clerk' },
    { name: 'Hask', role: 'guard' },
    { name: 'Voss', role: 'merchant' },
  ]);

  return {
    story,
    worldGraph,
    factions,
    factionAssets,
    worldClocks,
    simAdventurers,
    zoneStates,
    worldLegends,
    religions,
    heroHooks,
    settlements,
    sceneAffordances,
    npcSchedules,
    seasonalArc: pickSeasonalArc(seed),
    startLocation: DEFAULT_HUB_LOCATION,
    locationEnvironment: 'town',
  };
}
