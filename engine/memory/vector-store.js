// Pure Local Key-Value + 384-Dim Semantic Vector Memory Engine (zero React/network imports).
// Persists inside state.memoryBank (SAVE_VERSION=9 compatible) and mirrors to IndexedDB memory_vectors.

import { getReputationProfile } from '../world/reputation.js';
import { itemPromptLabel } from '../world/item-generator.js';

export const VECTOR_DIM = 384;
const MAX_ATOMS = 400;

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'at', 'by', 'for', 'with',
  'from', 'into', 'this', 'that', 'is', 'are', 'was', 'were', 'be', 'been', 'have',
  'has', 'had', 'do', 'does', 'did', 'you', 'your', 'they', 'their', 'them', 'she',
  'her', 'him', 'his', 'its', 'but', 'not', 'just', 'then', 'than', 'very', 'about',
]);

// Curated TTRPG semantic concept clusters so queries match meaning even without exact words.
const CONCEPT_CLUSTERS = [
  ['gold', 'coin', 'coins', 'gp', 'pay', 'paid', 'payment', 'price', 'reward', 'bounty', 'fee', 'buy', 'sell', 'money', 'purse'],
  ['escort', 'mission', 'quest', 'job', 'contract', 'client', 'hired', 'hire', 'deliver', 'delivery', 'destination', 'task', 'objective'],
  ['fox', 'vixen', 'canine', 'dog', 'wolf', 'feral', 'quadruped', 'ears', 'tail', 'muzzle', 'fur', 'paws', 'ruff', 'kitsune', 'hex', 'transform', 'morph'],
  ['inn', 'tavern', 'shrine', 'camp', 'sleep', 'rest', 'bed', 'room', 'shelter', 'bath', 'spring', 'pool', 'hearth'],
  ['fight', 'combat', 'attack', 'ambush', 'bandit', 'guard', 'patrol', 'outrider', 'spear', 'arrow', 'bow', 'sword', 'wound', 'kill', 'threat'],
  ['item', 'gear', 'pack', 'bag', 'satchel', 'key', 'ring', 'potion', 'lantern', 'cloak', 'bundle', 'artifact', 'relic', 'scroll', 'letter'],
  ['promise', 'deal', 'oath', 'vow', 'swear', 'agreed', 'agreement', 'debt', 'owe', 'bargain', 'trust', 'betray', 'rude', 'insult', 'grudge'],
  ['travel', 'road', 'trail', 'path', 'forest', 'woods', 'timberline', 'city', 'town', 'market', 'plaza', 'port', 'gate', 'north', 'south'],
];

const TOKEN_TO_CLUSTER = new Map();
CONCEPT_CLUSTERS.forEach((words, idx) => {
  for (const w of words) TOKEN_TO_CLUSTER.set(w, `cluster_${idx}`);
});

function fnvHash(str, seed = 2166136261) {
  let h = seed;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9' -]+/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 2 && !STOP_WORDS.has(w));
}

export function embedText(text = '') {
  const vec = new Float32Array(VECTOR_DIM);
  const tokens = tokenize(text);
  if (tokens.length === 0) return vec;

  const addFeature = (feat, weight = 1.0) => {
    const h1 = fnvHash(feat, 2166136261);
    const h2 = fnvHash(feat, 2654435761);
    const idx = h1 % VECTOR_DIM;
    const sign = (h2 & 1) === 0 ? 1 : -1;
    vec[idx] += sign * weight;
  };

  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    addFeature(`w:${tok}`, 1.2);
    const cluster = TOKEN_TO_CLUSTER.get(tok);
    if (cluster) addFeature(`c:${cluster}`, 1.35);
    if (i + 1 < tokens.length) addFeature(`b:${tok}_${tokens[i + 1]}`, 0.9);
    if (tok.length >= 4) {
      const padded = ` ${tok} `;
      for (let g = 0; g <= padded.length - 3; g += 1) {
        addFeature(`t:${padded.slice(g, g + 3)}`, 0.25);
      }
    }
  }

  let norm = 0;
  for (let i = 0; i < VECTOR_DIM; i += 1) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm);
  if (norm > 0) {
    for (let i = 0; i < VECTOR_DIM; i += 1) vec[i] /= norm;
  }
  return vec;
}

export function cosineSimilarity(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0;
  for (let i = 0; i < a.length; i += 1) dot += a[i] * b[i];
  return Math.max(0, Math.min(1, dot));
}

export function createEmptyMemoryBank() {
  return {
    missionAnchor: '',
    kv: { hero: {}, npcs: {}, places: {}, quests: {} },
    atoms: [],
    aliases: {},
    updatedTurn: 0,
  };
}

export function resolveCanonicalName(name = '', aliases = {}) {
  const clean = String(name || '').trim();
  if (!clean) return '';
  const lower = clean.toLowerCase();
  return aliases[lower] || clean;
}

export function upsertMemoryBank(rawBank, patch = {}) {
  const base = rawBank && typeof rawBank === 'object'
    ? {
        missionAnchor: String(rawBank.missionAnchor || ''),
        kv: {
          hero: { ...(rawBank.kv?.hero || {}) },
          npcs: { ...(rawBank.kv?.npcs || {}) },
          places: { ...(rawBank.kv?.places || {}) },
          quests: { ...(rawBank.kv?.quests || {}) },
        },
        atoms: Array.isArray(rawBank.atoms) ? rawBank.atoms.slice() : [],
        aliases: { ...(rawBank.aliases || {}) },
        updatedTurn: Number(rawBank.updatedTurn || 0),
      }
    : createEmptyMemoryBank();

  const turn = Number(patch.turn ?? base.updatedTurn ?? 0);
  base.updatedTurn = Math.max(base.updatedTurn, turn);

  if (patch.aliases && typeof patch.aliases === 'object') {
    for (const [alias, canonical] of Object.entries(patch.aliases)) {
      const a = String(alias || '').trim().toLowerCase();
      const c = String(canonical || '').trim();
      if (a && c && a !== c.toLowerCase()) base.aliases[a] = c;
    }
  }

  if (typeof patch.missionAnchor === 'string' && patch.missionAnchor.trim()) {
    base.missionAnchor = patch.missionAnchor.trim().slice(0, 260);
  }

  if (patch.kvPatch && typeof patch.kvPatch === 'object') {
    if (patch.kvPatch.hero) Object.assign(base.kv.hero, patch.kvPatch.hero);
    if (patch.kvPatch.npcs) {
      for (const [rawName, info] of Object.entries(patch.kvPatch.npcs)) {
        const canon = resolveCanonicalName(rawName, base.aliases);
        if (!canon) continue;
        base.kv.npcs[canon] = { ...(base.kv.npcs[canon] || {}), ...(info || {}), lastTurn: turn };
      }
    }
    if (patch.kvPatch.places) {
      for (const [loc, info] of Object.entries(patch.kvPatch.places)) {
        if (!loc) continue;
        base.kv.places[loc] = { ...(base.kv.places[loc] || {}), ...(info || {}), lastTurn: turn };
      }
    }
    if (patch.kvPatch.quests) {
      for (const [qTitle, info] of Object.entries(patch.kvPatch.quests)) {
        if (!qTitle) continue;
        base.kv.quests[qTitle] = { ...(base.kv.quests[qTitle] || {}), ...(info || {}), lastTurn: turn };
      }
    }
  }

  const incoming = Array.isArray(patch.atoms) ? patch.atoms : [];
  for (const raw of incoming) {
    const text = String(raw?.text || '').trim().slice(0, 260);
    if (text.length < 8) continue;
    const entities = [...new Set(
      (Array.isArray(raw.entities) ? raw.entities : [])
        .map(e => resolveCanonicalName(e, base.aliases))
        .filter(Boolean),
    )].slice(0, 8);
    const subject = resolveCanonicalName(raw.subject || entities[0] || '', base.aliases);
    const kind = String(raw.kind || 'event').trim().toLowerCase();
    const importance = Math.max(1, Math.min(10, Math.round(Number(raw.importance) || 5)));

    // Supersede older conflicting atoms if requested or exact text duplicate
    if (raw.supersedesId) {
      base.atoms = base.atoms.map(a => (a.id === raw.supersedesId ? { ...a, superseded: true } : a));
    }
    const dupIdx = base.atoms.findIndex(a => !a.superseded && a.text.toLowerCase() === text.toLowerCase());
    if (dupIdx >= 0) {
      base.atoms[dupIdx] = { ...base.atoms[dupIdx], turn, importance: Math.max(base.atoms[dupIdx].importance || 5, importance) };
      continue;
    }

    const id = raw.id || `mem_t${turn}_${fnvHash(`${kind}:${subject}:${text}`).toString(16)}`;
    base.atoms.push({
      id,
      turn,
      day: Number(raw.day || 1),
      location: String(raw.location || '').slice(0, 60),
      kind,
      subject,
      entities,
      importance,
      text,
      superseded: false,
    });
  }

  // Keep pinned/high-importance memories forever; trim oldest low-importance atoms past cap
  if (base.atoms.length > MAX_ATOMS) {
    const active = base.atoms.filter(a => !a.superseded);
    active.sort((a, b) => {
      const pinDiff = (b.importance >= 9 ? 1 : 0) - (a.importance >= 9 ? 1 : 0);
      if (pinDiff !== 0) return pinDiff;
      return (b.turn || 0) - (a.turn || 0);
    });
    base.atoms = active.slice(0, MAX_ATOMS).sort((a, b) => (a.turn || 0) - (b.turn || 0));
  }

  return base;
}

const vectorCache = new Map();
function getAtomVector(atom) {
  const key = `${atom.id}:${atom.text.length}`;
  let vec = vectorCache.get(key);
  if (!vec) {
    vec = embedText(`${atom.subject || ''} ${(atom.entities || []).join(' ')} ${atom.text}`);
    if (vectorCache.size > 1200) vectorCache.clear();
    vectorCache.set(key, vec);
  }
  return vec;
}

export function queryMemoryBank(bank, queryText = '', { entities = [], limit = 7, currentTurn = 0, hiddenTerms = [] } = {}) {
  const atoms = (bank?.atoms || []).filter(a => a && !a.superseded && a.text);
  if (atoms.length === 0) return [];

  const aliases = bank?.aliases || {};
  const normEntities = new Set(entities.map(e => resolveCanonicalName(e, aliases).toLowerCase()).filter(Boolean));
  const qLower = String(queryText || '').toLowerCase();
  const qVec = embedText(`${queryText} ${[...normEntities].join(' ')}`);
  const blocked = hiddenTerms.map(t => String(t || '').toLowerCase()).filter(t => t.length >= 3);

  const scored = [];
  for (const atom of atoms) {
    const lowerText = atom.text.toLowerCase();
    if (blocked.some(b => lowerText.includes(b))) continue;

    const sim = cosineSimilarity(qVec, getAtomVector(atom));
    let entityHit = 0;
    const atomEnts = (atom.entities || []).map(e => String(e || '').toLowerCase());
    for (const ent of atomEnts) {
      if (normEntities.has(ent) || (ent.length >= 3 && qLower.includes(ent))) {
        entityHit = 1;
        break;
      }
    }
    const imp = Math.min(1, Math.max(0, (atom.importance || 5) / 10));
    const age = Math.max(0, (currentTurn || 0) - (atom.turn || 0));
    const recency = 1 / (1 + age * 0.08);

    const score = 0.55 * sim + 0.25 * entityHit + 0.15 * imp + 0.05 * recency;
    if (score >= 0.14 || entityHit > 0 || atom.importance >= 9) {
      scored.push({ atom, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map(s => s.atom);
}

/**
 * Builds the ultra-compact (~140-token) [STATE SHEET] for depth-0 prompt injection
 * and returns both the formatted prompt text and the exact recalled memory atoms.
 */
export function buildCompactStateSheet(state = {}, actionQuery = '') {
  const c = state.character || {};
  const loc = state.currentLocation || 'Aurelia Crossing';
  const rep = getReputationProfile(state, loc);
  const bank = state.memoryBank || createEmptyMemoryBank();
  const lastProse = [...(state.history || [])].reverse().find(e => e?.type === 'narration')?.text || '';
  const sceneContext = `${actionQuery || ''} ${loc} ${String(lastProse).slice(0, 420)}`;

  // Detect entities mentioned in query or last narration
  const mentionedNpcs = [];
  const sceneLower = sceneContext.toLowerCase();
  for (const name of Object.keys(state.npcMemory || {})) {
    if (name.length >= 3 && sceneLower.includes(name.toLowerCase())) {
      const canon = resolveCanonicalName(name, bank.aliases);
      if (!mentionedNpcs.includes(canon)) mentionedNpcs.push(canon);
    }
  }

  const hidden = (state.curses || []).filter(cu => !cu.removed && !cu.revealed).map(cu => cu.name).filter(Boolean);
  const recalled = queryMemoryBank(bank, sceneContext, {
    entities: [...mentionedNpcs, loc],
    limit: 6,
    currentTurn: state.turn || 0,
    hiddenTerms: hidden,
  });

  const equipped = Object.values(state.equipment || {}).filter(Boolean).map(i => itemPromptLabel(i));
  const pack = (state.inventory || []).slice(0, 8).map(i => itemPromptLabel(i));
  const packExtra = Math.max(0, (state.inventory || []).length - pack.length);
  const activeQuests = (state.quests?.active || []).slice(0, 3).map(q => {
    const obj = (q.objectives || []).find(o => o && !o.done)?.text;
    return obj ? `${q.title} [${obj}]` : q.title;
  });
  const conds = (state.conditions || []).map(cd => cd.name).filter(Boolean);

  const lines = [
    `[STATE SHEET · T${state.turn || 0} · D${state.day || 1} ${state.timeOfDay || 'morning'} · ${state.weather || 'clear'} · ${loc}]`,
  ];
  if (bank.missionAnchor) lines.push(`WHY HERE: ${bank.missionAnchor}`);
  lines.push(
    `HERO: ${c.name || 'Wanderer'} Lv${state.level || 1} ${c.race || 'Human'} ${c.class || 'Adventurer'}${c.form ? ` [Form: ${c.form}]` : ''} | HP ${c.hp ?? 10}/${c.maxHp ?? 10} | AC ${state.armorClass ?? 10} | XP ${state.xp || 0}/${(state.level || 1) * 100} | Gold ${state.resources?.gold || 0}gp | Rep ${rep.label}(${rep.score >= 0 ? '+' : ''}${rep.score}, prices ${rep.priceDeltaPct >= 0 ? '+' : ''}${rep.priceDeltaPct}%)${conds.length ? ` | Cond: ${conds.join(', ')}` : ''}`,
  );
  if (c.formDescription) lines.push(`BODY: ${String(c.formDescription).slice(0, 140)}`);
  lines.push(`GEAR: ${equipped.join(', ') || 'none'} | Pack: ${pack.join(', ') || 'empty'}${packExtra > 0 ? ` (+${packExtra})` : ''}`);
  if (activeQuests.length) lines.push(`QUEST: ${activeQuests.join(' | ')}`);
  if (mentionedNpcs.length) {
    const npcBits = mentionedNpcs.slice(0, 4).map(name => {
      const mem = state.npcMemory?.[name] || {};
      const kvNpc = bank.kv?.npcs?.[name] || {};
      const tags = [kvNpc.role, kvNpc.voice, kvNpc.bondNote, `rel ${mem.relationship ?? 0}`].filter(Boolean);
      return `${name} (${tags.join(', ')})`;
    });
    lines.push(`HERE: ${npcBits.join(' | ')}`);
  }
  if (recalled.length) {
    lines.push(`RECALL: ${recalled.map(a => `[T${a.turn}] ${a.text}`).join(' | ')}`);
  }

  return { text: lines.join('\n'), recalled };
}
