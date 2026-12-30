/**
 * Stars/Worlds Without Number Faction-Turn Asset Simulator &
 * Mount & Blade Bannerlord Dynamic Regional Economy (Volume 2, Frontier 3.4).
 */

/**
 * Create a SWN/WWN faction with 6 ratings (Force, Cunning, Wealth, HP, FacCreds, Assets).
 */
export function createFactionEntity(overrides = {}) {
  const force = Number(overrides.force ?? 3);
  const cunning = Number(overrides.cunning ?? 3);
  const wealth = Number(overrides.wealth ?? 3);
  return {
    id: overrides.id || 'faction_1',
    name: overrides.name || 'Dock Guild',
    force,
    cunning,
    wealth,
    hp: overrides.hp ?? (force + cunning + wealth) * 2,
    facCreds: overrides.facCreds ?? 6,
    assets: Array.isArray(overrides.assets) ? overrides.assets : [],
  };
}

/**
 * Execute one deterministic SWN/WWN Faction Turn: income accrual + asset clash.
 */
export function runFactionAssetTurn(attacker, defender, { attackRoll = 6, defendRoll = 4, damage = 3 } = {}) {
  const nextAttacker = structuredClone(attacker);
  const nextDefender = structuredClone(defender);

  // Income = ceil(wealth / 2) + floor((force + cunning) / 4)
  const income = Math.ceil(nextAttacker.wealth / 2) + Math.floor((nextAttacker.force + nextAttacker.cunning) / 4);
  nextAttacker.facCreds += income;

  const atkScore = attackRoll + nextAttacker.force;
  const defScore = defendRoll + nextDefender.cunning;
  let winner = 'tie';
  if (atkScore > defScore) {
    winner = nextAttacker.id;
    nextDefender.hp = Math.max(0, nextDefender.hp - damage);
  } else if (defScore > atkScore) {
    winner = nextDefender.id;
    nextAttacker.hp = Math.max(0, nextAttacker.hp - Math.max(1, Math.floor(damage / 2)));
  }

  return {
    winner,
    incomeEarned: income,
    attacker: nextAttacker,
    defender: nextDefender,
  };
}

/**
 * Bannerlord Dynamic Regional Economy price solver with geometric inertia:
 *   newPrice = basePrice * (demand / max(1, supply))
 *   smoothedPrice = oldPrice * (newPrice / oldPrice)^0.2
 * Automatically responds to war, raided caravans, and shortages without oscillation spikes.
 */
export function updateRegionalCommodityPrice({
  basePrice = 100,
  oldPrice = 100,
  supply = 50,
  demand = 50,
  warDisruption = 0,
  inertiaExponent = 0.2,
} = {}) {
  const effectiveSupply = Math.max(5, Number(supply) * (1 - Math.min(0.85, Math.max(0, warDisruption))));
  const rawRatio = Math.max(0.25, Math.min(4.0, Number(demand) / effectiveSupply));
  const targetPrice = basePrice * rawRatio;
  const safeOld = Math.max(1, Number(oldPrice));
  const smoothed = safeOld * Math.pow(targetPrice / safeOld, inertiaExponent);

  return {
    price: Number(smoothed.toFixed(2)),
    targetPrice: Number(targetPrice.toFixed(2)),
    scarcityIndex: Number(rawRatio.toFixed(3)),
  };
}
