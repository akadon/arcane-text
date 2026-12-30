/**
 * Inform 7 Object-Affordance Precondition/Effect Graph & Pure-JS Shadowcast FOV
 * (Volume 2, Frontier 1.3 & 1.6).
 * Enforces three-tier physical reachability (visible / touchable / carried),
 * STRIPS-style canonical verbs, epistemic examine topic unlocks (Invariant #3),
 * and deterministic dungeon generation + shadowcasting line-of-sight.
 */

export function createAffordanceWorld(rooms = {}, objects = {}, heroRoom = 'start') {
  return {
    heroRoom,
    rooms: structuredClone(rooms),
    objects: structuredClone(objects),
    discourseTopics: [],
  };
}

export function getObjectReachability(world, objectId) {
  const obj = world?.objects?.[objectId];
  if (!obj) return { exists: false, visible: false, touchable: false, carried: false, reason: 'missing' };

  if (obj.location === 'hero') {
    return { exists: true, visible: true, touchable: true, carried: true, reason: 'carried' };
  }

  if (obj.location === world.heroRoom) {
    const distant = Boolean(obj.distant);
    return {
      exists: true,
      visible: !obj.hidden,
      touchable: !obj.hidden && !distant,
      carried: false,
      reason: obj.hidden ? 'hidden' : distant ? 'distant' : 'in_room',
    };
  }

  const container = world.objects?.[obj.location];
  if (container) {
    const parentReach = getObjectReachability(world, container.id || obj.location);
    const transparent = Boolean(container.transparent);
    const open = Boolean(container.open);
    return {
      exists: true,
      visible: parentReach.visible && (open || transparent) && !obj.hidden,
      touchable: parentReach.touchable && open && !obj.hidden,
      carried: false,
      reason: open ? 'inside_open_container' : transparent ? 'behind_glass' : 'inside_closed_container',
    };
  }

  return { exists: true, visible: false, touchable: false, carried: false, reason: 'other_room' };
}

/**
 * Execute a deterministic STRIPS-style affordance verb on an object.
 * Supported verbs: examine, take, drop, open, close, unlock, put_in, use.
 */
export function executeAffordanceAction(world, verb, objectId, targetId = null) {
  const next = structuredClone(world);
  const obj = next.objects?.[objectId];
  const reach = getObjectReachability(next, objectId);
  if (!reach.exists || !obj) {
    return { ok: false, state: world, reason: 'object_not_found', unlockedTopics: [] };
  }

  if (verb === 'examine') {
    if (!reach.visible) return { ok: false, state: world, reason: 'not_visible', unlockedTopics: [] };
    const topics = Array.isArray(obj.epistemicTopics) ? obj.epistemicTopics : [objectId];
    const unlocked = [];
    for (const topic of topics) {
      if (!next.discourseTopics.includes(topic)) {
        next.discourseTopics.push(topic);
        unlocked.push(topic);
      }
    }
    return { ok: true, state: next, reason: 'examined', unlockedTopics: unlocked };
  }

  if (verb === 'take') {
    if (!reach.touchable) return { ok: false, state: world, reason: 'not_touchable', unlockedTopics: [] };
    if (!obj.portable) return { ok: false, state: world, reason: 'not_portable', unlockedTopics: [] };
    obj.location = 'hero';
    return { ok: true, state: next, reason: 'taken', unlockedTopics: [] };
  }

  if (verb === 'drop') {
    if (!reach.carried) return { ok: false, state: world, reason: 'not_carried', unlockedTopics: [] };
    obj.location = next.heroRoom;
    return { ok: true, state: next, reason: 'dropped', unlockedTopics: [] };
  }

  if (verb === 'open') {
    if (!reach.touchable) return { ok: false, state: world, reason: 'not_touchable', unlockedTopics: [] };
    if (!obj.container && !obj.door) return { ok: false, state: world, reason: 'not_openable', unlockedTopics: [] };
    if (obj.locked) return { ok: false, state: world, reason: 'locked', unlockedTopics: [] };
    obj.open = true;
    return { ok: true, state: next, reason: 'opened', unlockedTopics: [] };
  }

  if (verb === 'close') {
    if (!reach.touchable) return { ok: false, state: world, reason: 'not_touchable', unlockedTopics: [] };
    if (!obj.open) return { ok: false, state: world, reason: 'already_closed', unlockedTopics: [] };
    obj.open = false;
    return { ok: true, state: next, reason: 'closed', unlockedTopics: [] };
  }

  if (verb === 'unlock') {
    if (!reach.touchable) return { ok: false, state: world, reason: 'not_touchable', unlockedTopics: [] };
    if (!obj.locked) return { ok: false, state: world, reason: 'not_locked', unlockedTopics: [] };
    const keyId = targetId || obj.keyId;
    const keyReach = keyId ? getObjectReachability(next, keyId) : { carried: false };
    if (!keyReach.carried || (obj.keyId && keyId !== obj.keyId)) {
      return { ok: false, state: world, reason: 'missing_key', unlockedTopics: [] };
    }
    obj.locked = false;
    return { ok: true, state: next, reason: 'unlocked', unlockedTopics: [] };
  }

  if (verb === 'put_in') {
    const dest = next.objects?.[targetId];
    const destReach = getObjectReachability(next, targetId);
    if (!reach.carried) return { ok: false, state: world, reason: 'not_carried', unlockedTopics: [] };
    if (!dest || !dest.container || !destReach.touchable || !dest.open) {
      return { ok: false, state: world, reason: 'invalid_container', unlockedTopics: [] };
    }
    obj.location = targetId;
    return { ok: true, state: next, reason: 'placed_in_container', unlockedTopics: [] };
  }

  if (verb === 'use') {
    if (!reach.touchable && !reach.carried) return { ok: false, state: world, reason: 'not_reachable', unlockedTopics: [] };
    return { ok: true, state: next, reason: 'used', unlockedTopics: [] };
  }

  return { ok: false, state: world, reason: 'unknown_verb', unlockedTopics: [] };
}

/**
 * Enumerate every legally afforded (verb, objectId) pair for the current scene.
 */
export function listLegalAffordances(world) {
  const pairs = [];
  for (const [id, obj] of Object.entries(world?.objects || {})) {
    const reach = getObjectReachability(world, id);
    if (reach.visible) pairs.push({ verb: 'examine', objectId: id, label: obj.name || id });
    if (reach.touchable && obj.portable && !reach.carried) {
      pairs.push({ verb: 'take', objectId: id, label: obj.name || id });
    }
    if (reach.carried) pairs.push({ verb: 'drop', objectId: id, label: obj.name || id });
    if (reach.touchable && (obj.container || obj.door) && !obj.open && !obj.locked) {
      pairs.push({ verb: 'open', objectId: id, label: obj.name || id });
    }
    if (reach.touchable && obj.locked && obj.keyId && getObjectReachability(world, obj.keyId).carried) {
      pairs.push({ verb: 'unlock', objectId: id, targetId: obj.keyId, label: obj.name || id });
    }
  }
  return pairs;
}

/**
 * Deterministic seeded PRNG for headless roguelike dungeon generation.
 */
function mulberry32(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pure-JS Digger dungeon generator (0 = floor, 1 = wall).
 */
export function generateDungeonGrid(width = 21, height = 15, seed = 1337, roomCount = 4) {
  const rand = mulberry32(seed);
  const grid = Array.from({ length: height }, () => Array(width).fill(1));
  const rooms = [];

  for (let i = 0; i < roomCount * 4 && rooms.length < roomCount; i += 1) {
    const rw = 3 + Math.floor(rand() * 4);
    const rh = 3 + Math.floor(rand() * 3);
    const rx = 1 + Math.floor(rand() * Math.max(1, width - rw - 2));
    const ry = 1 + Math.floor(rand() * Math.max(1, height - rh - 2));
    const cx = Math.floor(rx + rw / 2);
    const cy = Math.floor(ry + rh / 2);

    for (let y = ry; y < ry + rh; y += 1) {
      for (let x = rx; x < rx + rw; x += 1) grid[y][x] = 0;
    }

    if (rooms.length > 0) {
      const prev = rooms[rooms.length - 1];
      let x = prev.cx;
      let y = prev.cy;
      while (x !== cx) {
        grid[y][x] = 0;
        x += x < cx ? 1 : -1;
      }
      while (y !== cy) {
        grid[y][x] = 0;
        y += y < cy ? 1 : -1;
      }
    }
    rooms.push({ x: rx, y: ry, w: rw, h: rh, cx, cy });
  }

  return { width, height, grid, rooms };
}

/**
 * Exact Bresenham line-of-sight predicate for witness-network sightlines.
 */
export function hasLineOfSight(grid, x0, y0, x1, y1) {
  const height = grid.length;
  const width = height > 0 ? grid[0].length : 0;
  let cx = x0;
  let cy = y0;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  while (true) {
    if (cx < 0 || cy < 0 || cx >= width || cy >= height) return false;
    if ((cx !== x0 || cy !== y0) && (cx !== x1 || cy !== y1) && grid[cy][cx] === 1) {
      return false;
    }
    if (cx === x1 && cy === y1) return true;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      cx += sx;
    }
    if (e2 < dx) {
      err += dx;
      cy += sy;
    }
  }
}

/**
 * Deterministic grid visibility field within radius using exact line-of-sight.
 */
export function computeShadowcastFov(grid, originX, originY, radius = 6) {
  const visible = new Set();
  const height = grid.length;
  const width = height > 0 ? grid[0].length : 0;
  const r2 = radius * radius;

  for (let y = Math.max(0, originY - radius); y <= Math.min(height - 1, originY + radius); y += 1) {
    for (let x = Math.max(0, originX - radius); x <= Math.min(width - 1, originX + radius); x += 1) {
      const dist2 = (x - originX) ** 2 + (y - originY) ** 2;
      if (dist2 <= r2 && hasLineOfSight(grid, originX, originY, x, y)) {
        visible.add(`${x},${y}`);
      }
    }
  }
  return visible;
}
