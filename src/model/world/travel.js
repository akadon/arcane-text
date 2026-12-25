// ═══════════════════════════════════════════════════════════════
// OVERLAND TRAVEL SYSTEM
// ═══════════════════════════════════════════════════════════════
export const TRAVEL = {
  paces: {
    fast: { speed: 1.33, perception: -5, stealth: false, description: 'Cover more ground quickly. -5 passive perception. No stealth.' },
    normal: { speed: 1.0, perception: 0, stealth: false, description: 'Steady travel pace. Normal perception.' },
    slow: { speed: 0.67, perception: 0, stealth: true, description: 'Move carefully. Can use stealth. Better foraging.' },
  },
  terrains: {
    road: { modifier: 1.0, difficulty: 'easy', milesPerDay: 24 },
    grassland: { modifier: 0.8, difficulty: 'moderate', milesPerDay: 18 },
    forest: { modifier: 0.6, difficulty: 'moderate', milesPerDay: 12 },
    hills: { modifier: 0.7, difficulty: 'moderate', milesPerDay: 14 },
    mountain: { modifier: 0.4, difficulty: 'hard', milesPerDay: 8 },
    swamp: { modifier: 0.3, difficulty: 'hard', milesPerDay: 6 },
    desert: { modifier: 0.5, difficulty: 'hard', milesPerDay: 10 },
    tundra: { modifier: 0.4, difficulty: 'hard', milesPerDay: 8 },
    water_river: { modifier: 1.2, difficulty: 'easy', milesPerDay: 30 },
    water_ocean: { modifier: 1.0, difficulty: 'moderate', milesPerDay: 48 },
  },
  foraging: {
    abundant: { dc: 10, rations: '2d6', water: 'plentiful' },
    moderate: { dc: 13, rations: '1d6', water: 'some sources' },
    scarce: { dc: 16, rations: '1d4', water: 'limited' },
    barren: { dc: 20, rations: '1', water: 'none' },
  },
};

export function getTravelDistance(pace, terrain, hours) {
  const paceMod = TRAVEL.paces[pace]?.speed || 1;
  const terrainMod = TRAVEL.terrains[terrain]?.modifier || 0.5;
  const baseSpeed = 3; // miles per hour base
  return Math.round(baseSpeed * paceMod * terrainMod * hours * 10) / 10;
}

export function getForagingDC(terrain) {
  const abundance = { road: 'moderate', grassland: 'abundant', forest: 'abundant', hills: 'moderate', mountain: 'scarce', swamp: 'moderate', desert: 'barren', tundra: 'scarce' };
  return TRAVEL.foraging[abundance[terrain] || 'moderate'];
}

export function checkNavigation(terrain, weather, hasMap) {
  let dc = 10;
  if (terrain === 'forest' || terrain === 'swamp') dc += 2;
  if (terrain === 'mountain') dc += 3;
  if (weather === 'fog' || weather === 'storm') dc += 3;
  if (hasMap) dc -= 5;
  return dc;
}
