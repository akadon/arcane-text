import { SEXES } from '../../data/gameData';
import { getStartingHP } from '../../services/character-systems';
import { generateName } from '../../services/names';
import { randomSpeciesCoat } from '../../services/media';

export const STAT_NAMES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const STAT_MIN = 8;

function recommendedAllocFor(cls) {
  const primary = Object.entries(cls?.stats || {}).filter(([, v]) => v > 0).map(([k]) => k);
  const alloc = { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 };
  if (primary.length === 1) {
    const p = primary[0];
    alloc[p] += 8;
    alloc[p === 'dex' ? 'con' : 'dex'] += 4;
    alloc[p === 'con' ? 'wis' : 'con'] += 2;
  } else if (primary.length === 2) {
    alloc[primary[0]] += 6;
    alloc[primary[1]] += 2;
    if (!primary.includes('dex')) alloc.dex += 4;
    else alloc.wis += 2;
    if (!primary.includes('con')) alloc.con += 2;
    else alloc.dex += 2;
  } else if (primary.length >= 3) {
    const sorted = [...primary].sort((a, b) => (cls.stats[b] || 0) - (cls.stats[a] || 0));
    alloc[sorted[0]] += 6;
    alloc[sorted[1]] += 4;
    alloc[sorted[2]] += 2;
    if (!primary.includes('dex')) alloc.dex += 2;
    else alloc.con += 2;
  } else {
    return { str: 10, dex: 12, con: 11, int: 10, wis: 10, cha: 9 };
  }
  return alloc;
}


export function rollHeroProfile(choices, { races, classes, backgrounds }, random = Math.random) {
  const pick = arr => arr[Math.floor(random() * arr.length)];
  const species = races.find(r => r.name === choices.race) || pick(races);
  const role = classes.find(k => k.name === choices.role) || pick(classes);
  const past = backgrounds.find(b => b.name === choices.past) || pick(backgrounds);
  const name = choices.name?.trim() || generateName(species.id || 'human');
  const alloc = Object.fromEntries(STAT_NAMES.map(stat => [stat, STAT_MIN]));
  for (let i = STAT_MIN * STAT_NAMES.length; i < 62; i++) {
    alloc[pick(STAT_NAMES.filter(stat => alloc[stat] < 16))]++;
  }
  const motive = pick([
    'The rent is due in two days, and the last job paid in promises.',
    'A winter of odd jobs left just enough coin for the journey here.',
    'A promised apprenticeship fell through. A room for the night comes first.',
    'The caravan left without paying its crew. Now every copper counts.',
  ]);
  return {
    species, role, past, alloc, name,
    sex: (SEXES.find(s => s.id === choices.sex) || pick(SEXES)).label,
    appearance: choices.look?.trim() || randomSpeciesCoat(species.name),
    tale: choices.tale?.trim() || `${name} arrives in Aurelia Crossing. ${motive}`,
  };
}

export function buildAdventure(roleMode, custom, openWorldSeed, { races, classes, backgrounds }) {
  const mode = roleMode === 'gm' ? 'gm' : 'player';
  const readyRace = custom?.species || races.find(r => /kitsune/i.test(r.name)) || races[0];
  const readyCls = custom?.role || classes.find(c => /mage|rogue/i.test(c.name)) || classes[0];
  const readyBg = custom?.past || backgrounds[0];
  const readyAlloc = custom?.alloc || recommendedAllocFor(readyCls);
  const readyStats = {};
  for (const k of STAT_NAMES) {
    readyStats[k] = (readyAlloc[k] || STAT_MIN) + (readyRace?.stats?.[k] || 0) + (readyCls?.stats?.[k] || 0) + (readyBg?.stats?.[k] || 0);
  }
  const conMod = Math.floor(((readyStats.con ?? 10) - 10) / 2);
  const hp = Math.max(10, getStartingHP(readyCls?.name || 'Mage', conMod));
  const readyItems = [
    ...(readyCls?.items || []),
    ...(readyBg?.items || []),
    {
      name: 'Healing Draught',
      type: 'consumable',
      slot: 'none',
      stats: { healing: 12 },
      identified: true,
      rarity: 'common',
      description: 'A guild-issue crimson tonic that heals wounds quickly in combat or exploration.',
    },
  ];

  return {
    roleMode: mode,
    combatStyle: 'story',
    story: null,
    openWorldSeed,
    difficulty: 'Medium',
    character: {
      name: custom?.name || 'Mira',
      sex: custom?.sex || 'Female',
      race: readyRace?.name || 'Kitsune',
      class: readyCls?.name || 'Mage',
      background: readyBg?.name || 'Guild Initiate',
      description: custom?.tale || `A sharp-eyed ${readyRace?.name || 'Kitsune'} ${readyCls?.name || 'Mage'} arriving in Aurelia Crossing ready for adventure.`,
      portraitIdentity: custom?.portraitIdentity || custom?.appearance || randomSpeciesCoat(readyRace?.name || 'Kitsune'),
      visualLock: custom?.portraitIdentity || custom?.appearance || randomSpeciesCoat(readyRace?.name || 'Kitsune'),
      hp,
      maxHp: hp,
      stats: readyStats,
      status: [],
    },
    startingItems: readyItems,
  };
}
