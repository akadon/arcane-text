// Deterministic Regional Market Simulator (zero LLM): supply/demand driven by clocks, factions, and biome.

export function computeMarketSnapshot(state = {}, locationName = state.currentLocation) {
  const loc = String(locationName || 'Aurelia Crossing');
  const node = state.worldGraph?.nodes?.[loc] || {};
  const env = node.environment || state.locationEnvironment || 'town';
  let mult = 1.0;
  const scarcityTags = [];
  const notes = [];

  for (const c of (state.worldClocks || [])) {
    if (c.location === loc && c.progress > 0 && c.progress < c.max) {
      const ratio = c.progress / Math.max(1, c.max);
      if (ratio >= 0.5) {
        mult += 0.12;
        scarcityTags.push('crisis_premium');
        notes.push(`${c.name} strains local supply (+12%).`);
      }
    }
  }

  const zone = state.zoneStates?.[loc];
  if (zone === 'besieged' || zone === 'cursed') {
    mult += 0.15;
    scarcityTags.push(zone);
  } else if (zone === 'prospering') {
    mult -= 0.08;
    scarcityTags.push('surplus');
  }

  const crossRealmDemand = env === 'scifi' ? 'fantasy_relics' : 'magitek_parts';
  if (env === 'scifi') notes.push('Helios-9 pays extra for authentic fantasy relics.');
  else if (env === 'town') notes.push('Town artisans pay extra for salvaged magitek parts.');

  return {
    location: loc,
    priceMultiplier: Math.max(0.7, Math.min(1.8, Number(mult.toFixed(2)))),
    scarcityTags,
    crossRealmDemand,
    notes,
  };
}
