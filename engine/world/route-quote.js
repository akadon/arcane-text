// Shared Map <-> Engine Travel Route Quote (single source of truth for travel fares & discounts).
// Consumed identically by ContextMap.jsx (display) and engine/turn/prepare.js (deduction).

import { getPointcrawlRoutes } from './world-graph.js';

const DISCOUNT_RANKS = new Set(['Iron', 'Silver', 'Gold', 'Mithril', 'Adamantite']);

export function quoteTravelRoutes(state = {}, destination = '') {
  const origin = state?.currentLocation || 'Aurelia Crossing';
  const routes = getPointcrawlRoutes(state?.worldGraph, origin, destination);
  const hasCharter = (state?.safehouse?.upgrades || []).includes('guild_charter');
  const rankMult = DISCOUNT_RANKS.has(state?.guildRank) ? 0.5 : 1;
  const gold = Number(state?.resources?.gold) || 0;

  return routes.map(rt => {
    const rawCost = Number(rt.goldCost) || 0;
    const effectiveCost = rawCost <= 0
      ? 0
      : hasCharter
        ? 0
        : Math.ceil(rawCost * rankMult);
    return {
      ...rt,
      rawCost,
      effectiveCost,
      affordable: gold >= effectiveCost,
      discountNote: hasCharter && rawCost > 0
        ? 'Free (Guild Charter)'
        : rankMult < 1 && rawCost > 0
          ? `${state.guildRank} Plate 50% off`
          : '',
    };
  });
}
