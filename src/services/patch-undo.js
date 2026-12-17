// Compact structural JSON patch & inverse-patch engine for low-RAM undo/redo & timeline branching.
//
// Patch value forms (all JSON-serializable so they survive localStorage / IndexedDB):
//   '__DELETE__'                          -> remove the key
//   { __nestedPatch: { key: <patch> } }   -> recurse into a plain object (values may themselves be patches)
//   { __arrayPatch: { start, tail } }     -> result = base.slice(0, start).concat(tail)
//   <any other value>                     -> replace wholesale (deep-cloned)
//
// The append-aware array form matters: `history` is append-only and grows every turn, so storing it
// wholesale in both forward & inverse patches made every timeline entry O(campaign length) and blew
// through the ~5 MB localStorage quota after a few dozen turns. Appends now cost only the new entries.

// Engine/UI bookkeeping that must never be captured inside a patch: patching these would recurse
// timelines into themselves or resurrect transient UI state on undo.
const IGNORED_KEYS = new Set([
  'undoStack', 'redoStack', 'loading', 'toast', 'activeModal',
  'patchTimeline', 'timelineBranches', 'activeBranchId',
]);

// Keys that are per-device preferences or transient UI, not part of a campaign's game state.
export const GAME_META_KEYS = new Set([
  ...IGNORED_KEYS,
  'screen', 'username', 'theme', 'fontSize', 'gameStarted',
]);

const MAX_NESTED_DEPTH = 3;
const DELETE = '__DELETE__';

function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function isNestedPatch(val) {
  return isPlainObject(val) && isPlainObject(val.__nestedPatch) && Object.keys(val).length === 1;
}

function isArrayPatch(val) {
  return isPlainObject(val) && isPlainObject(val.__arrayPatch) && Object.keys(val).length === 1
    && Number.isInteger(val.__arrayPatch.start) && Array.isArray(val.__arrayPatch.tail);
}

function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    for (const k of keysA) {
      if (!Object.prototype.hasOwnProperty.call(b, k) || !deepEqual(a[k], b[k])) return false;
    }
    return true;
  }
  return false;
}

function cloneVal(v) {
  if (v === null || typeof v !== 'object') return v;
  return JSON.parse(JSON.stringify(v));
}

function commonPrefixLength(a, b) {
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && (Object.is(a[i], b[i]) || deepEqual(a[i], b[i]))) i++;
  return i;
}

// Returns the patch that turns `prev` into `next`, or undefined when they are equal.
function diffValue(prev, next, depth) {
  if (deepEqual(prev, next)) return undefined;
  if (next === undefined) return DELETE;

  if (Array.isArray(prev) && Array.isArray(next)) {
    const start = commonPrefixLength(prev, next);
    // Only worth it when a meaningful shared prefix exists (append / tail edits).
    if (start > 0 && start * 2 >= prev.length) {
      return { __arrayPatch: { start, tail: cloneVal(next.slice(start)) } };
    }
    return cloneVal(next);
  }

  if (isPlainObject(prev) && isPlainObject(next) && depth < MAX_NESTED_DEPTH) {
    const sub = {};
    for (const key of new Set([...Object.keys(prev), ...Object.keys(next)])) {
      const d = diffValue(prev[key], next[key], depth + 1);
      if (d !== undefined) sub[key] = d;
    }
    if (Object.keys(sub).length === 0) return cloneVal(next);
    // Keep whichever representation serializes smaller (small objects are cheaper wholesale).
    const nested = { __nestedPatch: sub };
    return patchByteSize(nested) < patchByteSize(next) ? nested : cloneVal(next);
  }

  return cloneVal(next);
}

function applyValue(base, patch) {
  if (isNestedPatch(patch)) {
    const out = isPlainObject(base) ? { ...base } : {};
    for (const [key, sub] of Object.entries(patch.__nestedPatch)) {
      if (sub === DELETE) delete out[key];
      else out[key] = applyValue(out[key], sub);
    }
    return out;
  }
  if (isArrayPatch(patch)) {
    const { start, tail } = patch.__arrayPatch;
    const arr = Array.isArray(base) ? base : [];
    return [...arr.slice(0, start), ...cloneVal(tail)];
  }
  return cloneVal(patch);
}

export function computeStatePatch(beforeState = {}, afterState = {}) {
  const forward = {};
  const inverse = {};
  const keys = new Set([...Object.keys(beforeState || {}), ...Object.keys(afterState || {})]);
  for (const key of keys) {
    if (IGNORED_KEYS.has(key)) continue;
    const prev = beforeState?.[key];
    const next = afterState?.[key];
    const f = diffValue(prev, next, 0);
    if (f === undefined) continue;
    forward[key] = f;
    inverse[key] = diffValue(next, prev, 0);
  }
  return { forward, inverse };
}

export function applyStatePatch(state = {}, patch = {}) {
  const next = { ...state };
  for (const [key, val] of Object.entries(patch || {})) {
    if (IGNORED_KEYS.has(key)) continue;
    if (val === DELETE) delete next[key];
    else next[key] = applyValue(next[key], val);
  }
  return next;
}

// Shallow capture of every campaign-relevant key (shares immutable sub-objects with the live state).
// Used for undo snapshots and timeline branches so that switching/undoing never leaks gold, curses,
// XP, clocks, etc. across branches the way a hand-picked field list did.
export function snapshotGameState(state = {}) {
  const snap = {};
  for (const [key, val] of Object.entries(state || {})) {
    if (GAME_META_KEYS.has(key)) continue;
    snap[key] = val;
  }
  if (snap.worldGraph) snap.worldGraph = cloneVal(snap.worldGraph);
  if (snap.combat) snap.combat = cloneVal(snap.combat);
  return snap;
}

export function patchByteSize(entry) {
  if (entry === undefined) return 0;
  try {
    return JSON.stringify(entry ?? null).length;
  } catch {
    return 0;
  }
}

export function createPatchTimelineEntry({ id, parentId = null, label = '', turn = 0, forward, inverse, rngSeed = null }) {
  return {
    id: id || `node_${turn}_${Date.now().toString(36)}`,
    parentId,
    label: String(label || `Turn ${turn}`).slice(0, 80),
    turn,
    rngSeed,
    forward,
    inverse,
    createdAt: new Date().toISOString(),
  };
}
