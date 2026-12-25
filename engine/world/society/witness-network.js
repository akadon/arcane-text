// Graph-enforced Witness Knowledge Propagation (zero LLM).
// NPCs know local events immediately, adjacent-node events after 1+ day, and NEVER distant same-day events.

export function getAdjacentLocations(worldGraph = {}, loc = '') {
  const adj = new Set();
  for (const e of (worldGraph?.edges || [])) {
    if (e?.from === loc && e.to) adj.add(e.to);
    else if (e?.to === loc && e.from) adj.add(e.from);
  }
  return adj;
}

export function getWitnessScopedEvents(state = {}, npcName = '') {
  const mem = state?.npcMemory?.[npcName] || {};
  const npcLoc = mem.location || state?.currentLocation || '';
  const currentDay = Number(state?.day) || 1;
  const currentTurn = Number(state?.turn) || 0;
  const adj = getAdjacentLocations(state?.worldGraph, npcLoc);

  return (state?.causalEvents || []).filter(ev => {
    if (!ev || ev.visibility === 'engine_hidden') return false;
    if (!ev.location || ev.location === npcLoc) return true;
    if (adj.has(ev.location)) {
      const evDay = Number(ev.day) || (ev.turn != null && currentTurn - ev.turn >= 6 ? currentDay - 1 : currentDay);
      return currentDay - evDay >= 1;
    }
    return false;
  });
}
