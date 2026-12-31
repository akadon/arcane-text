import { ITEM_PRICES } from './catalog.js';

// --- Regional Price Modifiers ---
const REGION_MULTIPLIERS = {
  town:     1.0,
  city:     1.0,
  capital:  0.9,
  village:  1.2,
  wilderness: 1.5,
  dungeon:  2.0,
  cave:     1.7,
  desert:   1.6,
  swamp:    1.4,
  mountain: 1.5,
  tundra:   1.7,
  coast:    0.95,
  port:     0.95,
  forest:   1.1,
  ruins:    1.3,
  underdark: 2.0,
  scifi:    1.15,
  helios:   1.15,
  vanguard: 0.95,
};

export function getRegionalPriceModifier(region) {
  if (!region) return 1.0;
  const regionLower = region.toLowerCase();
  for (const [key, mult] of Object.entries(REGION_MULTIPLIERS)) {
    if (regionLower.includes(key)) return mult;
  }
  return 1.0;
}

export function getChaDiscount(chaModifier = 0) {
  // CHA modifier: positive CHA gives up to 20% discount; negative CHA increases cost up to +30%.
  return Math.max(-0.3, Math.min(0.2, (chaModifier || 0) * 0.08));
}

export function getChaPricePct(chaModifier = 0) {
  return Math.round(-getChaDiscount(chaModifier) * 100) || 0;
}

// --- Price Calculations ---
export function getBuyPrice(itemKey, shop, chaModifier = 0, repBuyMult = 1.0) {
  const priceData = ITEM_PRICES[itemKey];
  if (!priceData) return null;
  const basePrice = priceData.gp;
  const chaDiscount = getChaDiscount(chaModifier);
  const regionalMult = shop?.regionalMultiplier || 1.0;
  const repMult = Number.isFinite(Number(repBuyMult)) && Number(repBuyMult) > 0 ? Number(repBuyMult) : 1.0;
  const adjusted = basePrice * (1 - chaDiscount) * regionalMult * repMult;
  return Math.max(0.01, Math.round(adjusted * 100) / 100);
}

export function getSellPrice(itemKey, repSellMult = 1.0) {
  const priceData = ITEM_PRICES[itemKey];
  if (!priceData) return null;
  const repMult = Number.isFinite(Number(repSellMult)) && Number(repSellMult) > 0 ? Number(repSellMult) : 1.0;
  // Sell at 50% of base price scaled by local reputation
  return Math.max(0.01, Math.round(priceData.gp * 0.5 * repMult * 100) / 100);
}

export function hagglePrice(currentPrice, persuasionMod, random = Math.random) {
  // DC 15 Persuasion check
  const roll = Math.floor(random() * 20) + 1 + (persuasionMod || 0);
  const dc = 15;
  const success = roll >= dc;
  let finalPrice = currentPrice;
  let discountPct = 0;
  if (success) {
    discountPct = 0.2;
    // Extra discount for exceeding DC
    const exceedBy = roll - dc;
    discountPct += Math.min(0.15, exceedBy * 0.03); // up to 15% extra
    finalPrice = Math.round(currentPrice * (1 - discountPct) * 100) / 100;
  }
  return {
    success,
    roll,
    dc,
    originalPrice: currentPrice,
    finalPrice: Math.max(0.01, finalPrice),
    discountPct: Math.round(discountPct * 100),
    message: success
      ? `Haggle success! (${roll} vs DC ${dc}). ${Math.round(discountPct * 100)}% discount!`
      : `Haggle failed (${roll} vs DC ${dc}). Price unchanged.`,
  };
}
