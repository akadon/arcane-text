// Deterministic seeded PRNG (Mulberry32) for byte-reproducible worlds, dice, and headless replays.

export function seedFromInput(input) {
  if (typeof input === 'number' && Number.isFinite(input)) {
    return (Math.abs(Math.floor(input)) >>> 0) || 1337;
  }
  const str = String(input || 'aurelia');
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1337;
}

export function mulberry32Step(seed) {
  let a = ((Number(seed) || 1337) + 0x6D2B79F5) >>> 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { nextSeed: a, value };
}

export function createSeededRng(initialSeed = 1337) {
  let current = seedFromInput(initialSeed);
  const next = () => {
    const step = mulberry32Step(current);
    current = step.nextSeed;
    return step.value;
  };
  next.getSeed = () => current;
  return next;
}

export function rollSeededDie(seed, sides = 20) {
  const { nextSeed, value } = mulberry32Step(seed);
  const s = Math.max(2, Math.floor(Number(sides) || 20));
  return { nextSeed, result: Math.floor(value * s) + 1 };
}

export function pickSeededItem(seed, items = []) {
  if (!Array.isArray(items) || items.length === 0) return { nextSeed: seed >>> 0, item: null };
  const { nextSeed, value } = mulberry32Step(seed);
  return { nextSeed, item: items[Math.floor(value * items.length)] };
}

export function stableStateHash(value) {
  const seen = new WeakSet();
  const canonicalize = (v) => {
    if (v === null || typeof v !== 'object') return v;
    if (seen.has(v)) return null;
    seen.add(v);
    if (Array.isArray(v)) return v.map(canonicalize);
    const out = {};
    for (const k of Object.keys(v).sort()) {
      out[k] = canonicalize(v[k]);
    }
    return out;
  };
  const json = JSON.stringify(canonicalize(value)) || '';
  let hash = 2166136261;
  for (let i = 0; i < json.length; i++) {
    hash ^= json.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
