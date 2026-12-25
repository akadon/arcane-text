// Deterministic Living World Ecology (zero LLM): Markov weather, shop hours, light level & rumor spread.

const WEATHER_MARKOV = {
  clear: [['clear', 0.55], ['overcast', 0.25], ['fog', 0.1], ['rain', 0.1]],
  overcast: [['overcast', 0.35], ['clear', 0.3], ['rain', 0.25], ['fog', 0.1]],
  rain: [['rain', 0.4], ['overcast', 0.3], ['storm', 0.1], ['clear', 0.2]],
  storm: [['rain', 0.55], ['overcast', 0.3], ['storm', 0.15]],
  fog: [['fog', 0.35], ['overcast', 0.3], ['clear', 0.35]],
  snow: [['snow', 0.45], ['overcast', 0.35], ['clear', 0.2]],
};

export function advanceWeatherMarkov(currentWeather = 'clear', biome = 'town', season = 'autumn', random = Math.random) {
  if (biome === 'scifi') return 'clear';
  const cur = WEATHER_MARKOV[currentWeather] ? currentWeather : 'clear';
  const roll = random();
  let acc = 0;
  for (const [next, weight] of WEATHER_MARKOV[cur]) {
    acc += weight;
    if (roll <= acc) {
      if (season === 'winter' && next === 'rain') return 'snow';
      return next;
    }
  }
  return cur;
}

export function getLocationAtmosphere(state = {}) {
  const time = String(state.timeOfDay || 'morning').toLowerCase();
  const env = String(state.locationEnvironment || 'town').toLowerCase();
  const weather = String(state.weather || 'clear').toLowerCase();

  const shopOpen = env === 'scifi' ? true : ['morning', 'afternoon', 'evening'].includes(time);
  const crowdDensity = env === 'cave' || env === 'world'
    ? 'sparse'
    : time === 'night'
      ? 'quiet'
      : time === 'afternoon'
        ? 'busy'
        : 'moderate';
  const lightLevel = env === 'cave'
    ? 'dark'
    : time === 'night'
      ? (env === 'scifi' ? 'neon_dim' : 'dim')
      : ['fog', 'storm'].includes(weather)
        ? 'dim'
        : 'bright';
  const visibilityPenalty = lightLevel === 'dark' ? -3 : lightLevel === 'dim' ? -1 : 0;

  return { shopOpen, crowdDensity, lightLevel, visibilityPenalty };
}

export function propagateRumorsAcrossGraph(worldGraph = {}, rumors = [], currentDay = 1) {
  const edges = Array.isArray(worldGraph?.edges) ? worldGraph.edges : [];
  const adj = new Map();
  for (const e of edges) {
    if (!e?.from || !e?.to) continue;
    if (!adj.has(e.from)) adj.set(e.from, new Set());
    if (!adj.has(e.to)) adj.set(e.to, new Set());
    adj.get(e.from).add(e.to);
    adj.get(e.to).add(e.from);
  }
  return (Array.isArray(rumors) ? rumors : []).map(r => {
    const knownAt = new Set(Array.isArray(r.knownAt) ? r.knownAt : (r.origin ? [r.origin] : []));
    if ((Number(currentDay) || 1) > (Number(r.lastSpreadDay) || 0)) {
      const frontier = [...knownAt];
      for (const loc of frontier) {
        for (const nb of (adj.get(loc) || [])) knownAt.add(nb);
      }
    }
    return { ...r, knownAt: [...knownAt], lastSpreadDay: currentDay };
  });
}
