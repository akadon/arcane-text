// ═══════════════════════════════════════════════════════════════
// ECONOMY SIMULATION
// ═══════════════════════════════════════════════════════════════
export const ECONOMY = {
  regions: {
    farmlands: { basePrices: 1.0, exports: ['grain', 'livestock', 'cloth'], imports: ['metal', 'luxuries'], wealth: 'moderate' },
    mining_town: { basePrices: 1.2, exports: ['ore', 'gems', 'metal'], imports: ['grain', 'cloth'], wealth: 'prosperous' },
    port_city: { basePrices: 1.3, exports: ['fish', 'imported goods', 'spices'], imports: ['ore', 'grain'], wealth: 'wealthy' },
    frontier: { basePrices: 1.5, exports: ['furs', 'timber', 'monster parts'], imports: ['everything'], wealth: 'poor' },
    capital: { basePrices: 0.9, exports: ['crafted goods', 'luxuries', 'culture'], imports: ['raw materials'], wealth: 'opulent' },
    swamp_village: { basePrices: 1.4, exports: ['herbs', 'monster parts', 'peat'], imports: ['metal', 'grain'], wealth: 'poor' },
    mountain_hold: { basePrices: 1.1, exports: ['stone', 'gems', 'armor'], imports: ['grain', 'fish'], wealth: 'prosperous' },
    forest_outpost: { basePrices: 1.3, exports: ['timber', 'furs', 'herbs'], imports: ['metal', 'luxuries'], wealth: 'moderate' },
  },
  tradeGoods: {
    grain: { basePrice: 2, unit: 'sack', weight: '50lbs' },
    metal: { basePrice: 15, unit: 'ingot', weight: '10lbs' },
    gems: { basePrice: 100, unit: 'gem', weight: 'neg.' },
    furs: { basePrice: 20, unit: 'pelt', weight: '5lbs' },
    spices: { basePrice: 50, unit: 'pouch', weight: '1lb' },
    herbs: { basePrice: 10, unit: 'bundle', weight: '2lbs' },
    monster_parts: { basePrice: 30, unit: 'specimen', weight: '3lbs' },
    timber: { basePrice: 5, unit: 'log', weight: '100lbs' },
    cloth: { basePrice: 8, unit: 'bolt', weight: '10lbs' },
    fish: { basePrice: 3, unit: 'barrel', weight: '30lbs' },
    livestock: { basePrice: 25, unit: 'head', weight: 'varies' },
    luxuries: { basePrice: 200, unit: 'crate', weight: '20lbs' },
  },
};

export function getRegionPrices(regionName) {
  const region = ECONOMY.regions[regionName] || ECONOMY.regions.farmlands;
  const prices = {};
  for (const [good, def] of Object.entries(ECONOMY.tradeGoods)) {
    const isExport = region.exports.includes(good);
    const isImport = region.imports.includes(good);
    const scarcity = isImport ? 1.5 : isExport ? 0.7 : 1.0;
    prices[good] = Math.max(1, Math.floor(def.basePrice * scarcity * region.basePrices));
  }
  return prices;
}

export function simulatePriceFluctuation(basePrice, daysElapsed, random = Math.random) {
  const volatility = 0.15;
  const drift = (random() - 0.5) * volatility * Math.sqrt(daysElapsed);
  const shock = (random() < 0.05) ? (random() - 0.5) * 0.5 : 0;
  return Math.max(1, Math.floor(basePrice * (1 + drift + shock)));
}

// ═══════════════════════════════════════════════════════════════
// FACTION WARFARE SIMULATION
// ═══════════════════════════════════════════════════════════════
export const FACTION_ACTIONS = [
  { action: 'raid', description: 'Launch a raid against rival territory', aggressorBonus: 2, defenderPenalty: 1 },
  { action: 'fortify', description: 'Build defenses and prepare for attack', aggressorBonus: 0, defenderPenalty: -2 },
  { action: 'ally', description: 'Form an alliance with another faction', aggressorBonus: 0, defenderPenalty: 0, diplomatic: true },
  { action: 'espionage', description: 'Plant spies and gather intelligence', aggressorBonus: 1, defenderPenalty: 1 },
  { action: 'trade_war', description: 'Economic pressure and embargo', aggressorBonus: 1, defenderPenalty: 0, economic: true },
  { action: 'propaganda', description: 'Spread rumors to undermine reputation', aggressorBonus: 0, defenderPenalty: 1, social: true },
  { action: 'assassinate', description: 'Remove key leadership', aggressorBonus: 3, defenderPenalty: 2, risky: true },
  { action: 'recruit', description: 'Bolster forces with new members', aggressorBonus: -1, defenderPenalty: -1, internal: true },
  { action: 'expand', description: 'Expand territory into neutral ground', aggressorBonus: 0, defenderPenalty: 0, expansionist: true },
];

export function simulateFactionTurn(faction, allFactions, random = Math.random) {
  const action = FACTION_ACTIONS[Math.floor(random() * FACTION_ACTIONS.length)];
  const targetIdx = Math.floor(random() * allFactions.length);
  const target = allFactions[targetIdx];
  return {
    faction: faction.name,
    action: action.action,
    target: target.name !== faction.name ? target.name : null,
    description: target.name !== faction.name ? `${faction.name} ${action.description} against ${target.name}` : `${faction.name} focuses on ${action.action}`,
  };
}
