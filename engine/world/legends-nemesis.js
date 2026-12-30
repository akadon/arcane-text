/**
 * Emergent History Graphs (Dwarf Fortress Legends + Caves of Qud Sultan Gospels),
 * Shadow of Mordor Nemesis Hierarchy, and Wildermyth Hero Hooks
 * (Volume 2, Frontier 1.6).
 */

const SULTAN_EPITHETS = Object.freeze([
  'the Salt-Crowned',
  'of the Glass Cistern',
  'the Debt-Breaker',
  'Who Spoke to Rust',
  'of the Twin Lanterns',
]);

const LEGEND_VERBS = Object.freeze(['forged', 'betrayed', 'slew', 'allied_with', 'sealed']);

const NEMESIS_RANKS = Object.freeze(['grunt', 'captain', 'warchief']);
const GRUDGE_TIERS = Object.freeze(['resentful', 'vengeful', 'murderous']);

function seededRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Pre-simulate 20..50 historical ticks at campaign genesis plus 3..5 Sultan Gospels
 * so lore_oracle and codex_historian query verified causal history.
 */
export function simulateWorldLegends({ seed = 42, ticks = 24, factions = ['Dock Guild', 'Cinder Pact', 'Lantern Wardens', 'Salt Syndicate'] } = {}) {
  const rng = seededRng(seed);
  const events = [];
  const conspiracies = [];
  const standingMatrix = {};

  for (const f of factions) {
    standingMatrix[f] = {};
    for (const other of factions) {
      if (f !== other) standingMatrix[f][other] = 0;
    }
  }

  const startYear = 810;
  for (let t = 0; t < ticks; t += 1) {
    const a = factions[Math.floor(rng() * factions.length)];
    let b = factions[Math.floor(rng() * factions.length)];
    if (a === b) b = factions[(factions.indexOf(a) + 1) % factions.length];
    const verb = LEGEND_VERBS[Math.floor(rng() * LEGEND_VERBS.length)];
    const year = startYear + t * 3;
    const location = `Sector-${1 + Math.floor(rng() * 6)}`;

    events.push({ id: `leg_${t + 1}`, year, actor: a, verb, target: b, location });
    const delta = verb === 'allied_with' ? 2 : verb === 'betrayed' || verb === 'slew' ? -3 : -1;
    standingMatrix[a][b] += delta;
    standingMatrix[b][a] += delta;

    if (verb === 'betrayed' && conspiracies.length < 3) {
      conspiracies.push({
        id: `consp_${conspiracies.length + 1}`,
        plotter: a,
        victim: b,
        year,
        active: true,
        clueHook: `Encrypted ledger from ${location} implicating ${a}`,
      });
    }
  }

  const sultans = Array.from({ length: 3 }, (_, idx) => {
    const favored = factions[idx % factions.length];
    const rival = factions[(idx + 1) % factions.length];
    return {
      id: `sultan_${idx + 1}`,
      name: `Sovereign ${['Vael', 'Orrin', 'Kess'][idx]} ${SULTAN_EPITHETS[idx % SULTAN_EPITHETS.length]}`,
      favoredFaction: favored,
      rivalFaction: rival,
      delveSite: `Vault of ${['Vael', 'Orrin', 'Kess'][idx]}`,
      relicProvenance: `Signet forged under ${favored} charter`,
    };
  });

  return { events, conspiracies, sultans, standingMatrix };
}

/**
 * Promote a surviving or victorious antagonist along the Nemesis hierarchy:
 * grunt -> captain -> warchief, escalating grudge tiers and attaching scars/resistances.
 */
export function promoteNemesis(nemesis = {}, outcome = {}) {
  const currentRankIdx = Math.max(0, NEMESIS_RANKS.indexOf(nemesis.rank || 'grunt'));
  const nextRankIdx = outcome.defeatedHero || outcome.survivedEncounter
    ? Math.min(NEMESIS_RANKS.length - 1, currentRankIdx + 1)
    : currentRankIdx;

  const currentGrudgeIdx = Math.max(0, GRUDGE_TIERS.indexOf(nemesis.grudgeTier || 'resentful'));
  const nextGrudgeIdx = Math.min(GRUDGE_TIERS.length - 1, currentGrudgeIdx + 1);

  const scars = new Set(nemesis.scars || []);
  const resistances = new Set(nemesis.resistances || []);
  if (outcome.damageType) {
    scars.add(`${outcome.damageType}_scar`);
    resistances.add(outcome.damageType);
  }

  return {
    id: nemesis.id || 'nemesis_1',
    name: nemesis.name || 'Unnamed Rival',
    faction: nemesis.faction || 'Unknown',
    rank: NEMESIS_RANKS[nextRankIdx],
    grudgeTier: GRUDGE_TIERS[nextGrudgeIdx],
    scars: [...scars],
    resistances: [...resistances],
    encounters: Number(nemesis.encounters || 0) + 1,
  };
}

/**
 * Wildermyth-style Hero Hooks (flaw, oath, legacy scar) that steer storylets
 * and persist visual continuity tags.
 */
export function createHeroHooks(heroName = 'Hero', overrides = {}) {
  return {
    heroName,
    hooks: [
      overrides.flaw || { type: 'flaw', tag: 'stubborn_pride', label: 'Never refuses a public challenge' },
      overrides.oath || { type: 'oath', tag: 'debt_of_lanterns', label: 'Sworn to protect the dock clerks' },
      overrides.scar || { type: 'scar', tag: 'cinder_mark', label: 'Faint burn across the left knuckle', visualCue: 'cinder burn on left knuckle' },
    ],
  };
}
