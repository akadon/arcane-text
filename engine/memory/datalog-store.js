/**
 * Immutable Datalog-Style EAVT Triplestore & Transitive Witness Query Engine
 * (Volume 2, Frontier 4.3).
 * Stores canonical world facts as immutable [entity, attribute, value, turn, asserted] datoms
 * with instant time-travel snapshots and transitive epistemic witness queries.
 */

export function createDatalogStore(initialDatoms = []) {
  return Object.freeze({
    datoms: Object.freeze(initialDatoms.map((d) => Object.freeze({ ...d }))),
  });
}

/**
 * Assert or retract a fact, returning a new immutable store without mutating history.
 */
export function transactDatoms(store, entries = [], turn = 1) {
  const next = [...(store?.datoms || [])];
  for (const entry of entries) {
    if (!entry || !entry.e || !entry.a) continue;
    next.push(
      Object.freeze({
        e: String(entry.e),
        a: String(entry.a),
        v: entry.v,
        t: Number(entry.t ?? turn),
        added: entry.added !== false,
      })
    );
  }
  return Object.freeze({ datoms: Object.freeze(next) });
}

/**
 * Materialize active [e, a, v] facts as of a given turn (bi-temporal time-travel).
 */
export function materializeAsOf(store, asOfTurn = Infinity) {
  const active = new Map();
  for (const d of store?.datoms || []) {
    if (d.t > asOfTurn) continue;
    const key = `${d.e}|${d.a}|${String(d.v)}`;
    if (d.added) active.set(key, d);
    else active.delete(key);
  }
  return [...active.values()];
}

/**
 * Pattern query over active datoms using null/undefined as wildcards.
 */
export function queryDatoms(store, pattern = {}, asOfTurn = Infinity) {
  const active = materializeAsOf(store, asOfTurn);
  return active.filter((d) => {
    if (pattern.e != null && d.e !== pattern.e) return false;
    if (pattern.a != null && d.a !== pattern.a) return false;
    if (pattern.v != null && d.v !== pattern.v) return false;
    return true;
  });
}

/**
 * Transitive witness query: returns all actors who directly witnessed a fact
 * OR were told about it via `told_about` chains up to maxHops.
 */
export function queryTransitiveWitnesses(store, factId, { asOfTurn = Infinity, maxHops = 3 } = {}) {
  const direct = queryDatoms(store, { a: 'witnessed', v: factId }, asOfTurn).map((d) => d.e);
  const known = new Set(direct);
  let frontier = [...direct];

  for (let hop = 0; hop < maxHops && frontier.length > 0; hop += 1) {
    const nextFrontier = [];
    for (const speaker of frontier) {
      const told = queryDatoms(store, { e: speaker, a: 'told', v: null }, asOfTurn);
      for (const edge of told) {
        const listener = String(edge.v);
        if (!known.has(listener)) {
          known.add(listener);
          nextFrontier.push(listener);
        }
      }
    }
    frontier = nextFrontier;
  }

  return [...known];
}
