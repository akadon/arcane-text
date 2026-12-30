// Compare-And-Swap (CAS) revision tracking, tab-local sync, cross-tab BroadcastChannel, and persist status events.

export const revisionBySlot = new Map();
const TAB_ID = `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
let syncChannel = null;

function getSyncChannel() {
  if (syncChannel || typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return syncChannel;
  try { syncChannel = new BroadcastChannel('arcane_saves_sync'); syncChannel.unref?.(); } catch { syncChannel = null; }
  return syncChannel;
}

export function broadcastSave(username, slot, saveRevision) {
  try { getSyncChannel()?.postMessage({ tabId: TAB_ID, username, slot, saveRevision }); } catch { /* ignore */ }
}

export function recordTabRevision(username, slot, saveRevision) {
  const owner = username || 'default';
  revisionBySlot.set(`${owner}:${slot}`, saveRevision);
  if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
    try {
      window.dispatchEvent(new CustomEvent('arcane-save-revision', { detail: { username: owner, slot, saveRevision } }));
    } catch { /* ignore */ }
  }
}

export function subscribeSaveSync(handler) {
  const ch = getSyncChannel();
  if (!ch || typeof handler !== 'function') return () => {};
  const listener = (e) => { if (e?.data && e.data.tabId !== TAB_ID) handler(e.data); };
  ch.addEventListener('message', listener);
  return () => ch.removeEventListener('message', listener);
}

export function emitPersistStatus(storeRef, state, detail = '') {
  const status = { state, detail, at: new Date().toISOString() };
  if (storeRef) storeRef.lastPersistStatus = status;
  if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
    try { window.dispatchEvent(new CustomEvent('arcane-persist-status', { detail: status })); } catch { /* ignore */ }
  }
}

export function resolveExpectedRev(state, options = {}) {
  if (options?.force) return null;
  if (options?.expectedRevision !== undefined && options?.expectedRevision !== null && Number.isFinite(Number(options.expectedRevision))) {
    return Number(options.expectedRevision);
  }
  return Number(state?.saveRevision) > 0 ? Number(state.saveRevision) : null;
}

export function checkLocalConflict(storeRef, data, slot, expectedRev) {
  const existingRev = Number(data?.[`slot_${slot}`]?.saveRevision) || 0;
  if (expectedRev !== null && existingRev > expectedRev) {
    emitPersistStatus(storeRef, 'conflict', 'Another tab saved a newer revision of this adventure.');
    const err = new Error(`Save conflict: stored revision ${existingRev} is newer than expected base ${expectedRev}`);
    err.code = 'SAVE_CONFLICT';
    err.existingRevision = existingRev;
    err.expectedRevision = expectedRev;
    throw err;
  }
  return existingRev;
}
