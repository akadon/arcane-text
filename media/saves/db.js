import { crc32, buildZipArchive, parseZipArchive } from './zip.js';
export { crc32, buildZipArchive, parseZipArchive };

// Hybrid v8 Persistence: IndexedDB for saves, SHA-256 deduplicated WebP media, causal events,
// timeline branches, plus pure-JS ZIP (.arcane.zip) export/import and SSR-safe memory fallback.

const DB_NAME = 'arcane_text_v8';
const DB_VERSION = 2;
const MEMORY_FALLBACK = {
  saves: new Map(),
  media: new Map(),
  events: new Map(),
  timelines: new Map(),
  memory_vectors: new Map(),
};

export function hasIndexedDb() {
  return typeof globalThis !== 'undefined' && typeof globalThis.indexedDB !== 'undefined';
}

function makeSaveConflictError(existingRev, expectedRev, existingRecord) {
  const err = new Error(`Save conflict: stored revision ${existingRev} is newer than expected base ${expectedRev}`);
  err.code = 'SAVE_CONFLICT';
  err.existingRevision = existingRev;
  err.expectedRevision = expectedRev;
  err.existingRecord = existingRecord || null;
  return err;
}

let cachedDbPromise = null;

export function openArcaneDb() {
  if (!hasIndexedDb()) return Promise.resolve(null);
  if (cachedDbPromise) return cachedDbPromise;
  cachedDbPromise = new Promise((resolve, reject) => {
    const req = globalThis.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('saves')) db.createObjectStore('saves', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('media')) db.createObjectStore('media', { keyPath: 'hash' });
      if (!db.objectStoreNames.contains('events')) db.createObjectStore('events', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('timelines')) db.createObjectStore('timelines', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('memory_vectors')) db.createObjectStore('memory_vectors', { keyPath: 'id' });
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => { cachedDbPromise = null; };
      resolve(db);
    };
    req.onerror = () => {
      cachedDbPromise = null;
      reject(req.error);
    };
  });
  return cachedDbPromise;
}

export async function requestPersistentStorage() {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
  } catch { /* ignore */ }
  return false;
}

export async function sha256Hex(bytes) {
  const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (globalThis.crypto?.subtle?.digest) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 2166136261;
  for (let i = 0; i < buf.length; i++) {
    h ^= buf[i];
    h = Math.imul(h, 16777619);
  }
  return `fnv_${(h >>> 0).toString(16).padStart(8, '0')}_${buf.length}`;
}

export async function compressBlobToWebp(blob, maxEdge = 1024, quality = 0.82) {
  if (!blob) return null;
  if (blob.type === 'image/webp' && blob.size <= 160 * 1024) return blob;
  try {
    if (typeof createImageBitmap === 'function' && typeof OffscreenCanvas === 'function') {
      const bmp = await createImageBitmap(blob);
      const scale = Math.min(1, maxEdge / Math.max(bmp.width || 1, bmp.height || 1));
      const w = Math.max(1, Math.round(bmp.width * scale));
      const h = Math.max(1, Math.round(bmp.height * scale));
      const canvas = new OffscreenCanvas(w, h);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(bmp, 0, 0, w, h);
      bmp.close?.();
      return await canvas.convertToBlob({ type: 'image/webp', quality });
    }
  } catch { /* fallback to original blob */ }
  return blob;
}

async function dbTx(storeName, mode, runner) {
  if (!hasIndexedDb()) {
    const mem = MEMORY_FALLBACK[storeName];
    return runner(null, mem);
  }
  const db = await openArcaneDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    let result;
    const req = runner(store, null);
    if (req && typeof req === 'object' && 'addEventListener' in req) {
      req.addEventListener('success', () => { result = req.result; });
    } else if (req && typeof req === 'object' && 'onsuccess' in req) {
      const prev = req.onsuccess;
      req.onsuccess = (ev) => {
        prev?.call(req, ev);
        result = req.result;
      };
    } else {
      result = req;
    }
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

export async function putSaveRecord(id, payload, options = {}) {
  const force = Boolean(options.force);
  const rawExpected = options.expectedRevision ?? payload?._expectedRevision;
  const expectedRev = !force && rawExpected !== undefined && rawExpected !== null && Number.isFinite(Number(rawExpected))
    ? Number(rawExpected)
    : null;
  const cleanPayload = { ...(payload || {}) };
  delete cleanPayload._expectedRevision;
  const record = { id, ...cleanPayload, updatedAt: new Date().toISOString() };
  const incomingRev = Number(record.saveRevision) || 0;
  let conflictErr = null;
  const res = await dbTx('saves', 'readwrite', (store, mem) => {
    if (mem) {
      const existing = mem.get(id);
      const existingRev = Number(existing?.saveRevision) || 0;
      if (!force && expectedRev !== null && existingRev > expectedRev) {
        conflictErr = makeSaveConflictError(existingRev, expectedRev, existing);
        return existing;
      }
      if (!force && existingRev > 0 && incomingRev > 0 && existingRev > incomingRev) return existing;
      const finalRec = force && existingRev >= incomingRev ? { ...record, saveRevision: existingRev + 1 } : record;
      mem.set(id, finalRec);
      return finalRec;
    }
    const check = store.get(id);
    check.onsuccess = () => {
      const existing = check.result;
      const existingRev = Number(existing?.saveRevision) || 0;
      if (!force && expectedRev !== null && existingRev > expectedRev) {
        conflictErr = makeSaveConflictError(existingRev, expectedRev, existing);
        return;
      }
      if (!force && existingRev > 0 && incomingRev > 0 && existingRev > incomingRev) return;
      const finalRec = force && existingRev >= incomingRev ? { ...record, saveRevision: existingRev + 1 } : record;
      store.put(finalRec);
    };
    return check;
  });
  if (conflictErr) throw conflictErr;
  return res;
}

export async function putMemoryVectors(campaignId, atoms = []) {
  if (!campaignId || !Array.isArray(atoms) || atoms.length === 0) return false;
  const record = { id: `memvec:${campaignId}`, campaignId, atoms: atoms.slice(-400), updatedAt: new Date().toISOString() };
  await dbTx('memory_vectors', 'readwrite', (store, mem) => {
    if (mem) { mem.set(record.id, record); return record; }
    return store.put(record);
  });
  return true;
}

export async function getMemoryVectors(campaignId) {
  if (!campaignId) return [];
  const rec = await dbTx('memory_vectors', 'readonly', (store, mem) => {
    if (mem) return mem.get(`memvec:${campaignId}`) || null;
    return store.get(`memvec:${campaignId}`);
  });
  return Array.isArray(rec?.atoms) ? rec.atoms : [];
}

export async function getSaveRecord(id) {
  return dbTx('saves', 'readonly', (store, mem) => {
    if (mem) return mem.get(id) || null;
    return store.get(id);
  });
}

// --- Zero-Dependency ZIP (STORE mode + CRC32) for portable .arcane.zip campaign bundles ---

export async function storeMediaBlob(blob, meta = {}) {
  const webp = await compressBlobToWebp(blob, meta.maxEdge || 1024, meta.quality || 0.82);
  if (!webp) return null;
  const arr = new Uint8Array(await webp.arrayBuffer());
  const hash = await sha256Hex(arr);
  const existing = await getMediaBlobRecord(hash);
  if (existing) return hash;
  const record = {
    hash,
    mime: webp.type || 'image/webp',
    bytes: arr,
    size: arr.byteLength,
    kind: meta.kind || 'scene',
    createdAt: new Date().toISOString(),
  };
  await dbTx('media', 'readwrite', (store, mem) => {
    if (mem) { mem.set(hash, record); return record; }
    return store.put(record);
  });
  return hash;
}

export async function getMediaBlobRecord(hash) {
  if (!hash) return null;
  return dbTx('media', 'readonly', (store, mem) => {
    if (mem) return mem.get(hash) || null;
    return store.get(hash);
  });
}

export async function getMediaObjectUrl(hash) {
  const record = await getMediaBlobRecord(hash);
  if (!record?.bytes || typeof URL === 'undefined' || typeof Blob === 'undefined') return null;
  return URL.createObjectURL(new Blob([record.bytes], { type: record.mime || 'image/webp' }));
}

export async function putCausalEvent(eventTuple) {
  if (!eventTuple?.id) return null;
  return dbTx('events', 'readwrite', (store, mem) => {
    if (mem) { mem.set(eventTuple.id, eventTuple); return eventTuple; }
    return store.put(eventTuple);
  });
}

export async function putTimelineBranch(branch) {
  if (!branch?.id) return null;
  return dbTx('timelines', 'readwrite', (store, mem) => {
    if (mem) { mem.set(branch.id, branch); return branch; }
    return store.put(branch);
  });
}

export async function deleteSaveRecord(id) {
  return dbTx('saves', 'readwrite', (store, mem) => {
    if (mem) { mem.delete(id); return true; }
    return store.delete(id);
  });
}

// Walk one record at a time so opening the menu doesn't retain every
// campaign history, undo log and illustration in a single getAll result.
export async function listSaveHeaders() {
  const header = ({ id, character, savedAt, currentLocation, day, turn, guidedMode, roleMode }) => ({
    id, character: { name: character?.name, class: character?.class },
    savedAt, currentLocation, day, turn, guidedMode, roleMode,
  });
  return dbTx('saves', 'readonly', (store, mem) => {
    if (mem) return Array.from(mem.values(), header);
    const entries = [];
    const request = store.openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      entries.push(header(cursor.value));
      cursor.continue();
    };
    return entries;
  });
}

export async function listSaveRecords(prefix = '') {
  return dbTx('saves', 'readonly', (store, mem) => {
    if (mem) {
      return Array.from(mem.values()).filter(rec => !prefix || String(rec.id || '').startsWith(prefix));
    }
    return new Promise((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? req.result : [];
        resolve(list.filter(rec => !prefix || String(rec.id || '').startsWith(prefix)));
      };
      req.onerror = () => reject(req.error);
    });
  });
}

function extFromMime(mime) {
  if (/png/i.test(mime || '')) return 'png';
  if (/jpe?g/i.test(mime || '')) return 'jpg';
  return 'webp';
}

function mimeFromExt(ext) {
  if (/png/i.test(ext || '')) return 'image/png';
  if (/jpe?g/i.test(ext || '')) return 'image/jpeg';
  return 'image/webp';
}

export async function exportCampaignBundle(state, username, slot = 'auto') {
  const stripEphemeral = (img) => (
    img?.mediaHash && img?.url && (img.url.startsWith('blob:') || img.url.startsWith('data:'))
      ? { ...img, url: '' }
      : img
  );
  const stripSnapshotMedia = (snap) => {
    if (!snap || typeof snap !== 'object') return snap;
    return {
      ...snap,
      characterPortrait: stripEphemeral(snap.characterPortrait),
      worldMapArt: stripEphemeral(snap.worldMapArt),
      sceneIllustrations: (snap.sceneIllustrations || []).map(stripEphemeral),
      portraitHistory: (snap.portraitHistory || []).map(stripEphemeral),
    };
  };
  const collectMediaHashes = (target, hashes) => {
    if (!target || typeof target !== 'object') return;
    if (target.characterPortrait?.mediaHash) hashes.add(target.characterPortrait.mediaHash);
    if (target.worldMapArt?.mediaHash) hashes.add(target.worldMapArt.mediaHash);
    for (const img of (target.sceneIllustrations || [])) {
      if (img?.mediaHash) hashes.add(img.mediaHash);
    }
    for (const entry of (target.portraitHistory || [])) {
      if (entry?.mediaHash) hashes.add(entry.mediaHash);
    }
  };
  const cleanState = {
    ...state,
    version: state.version || 8,
    storyId: state.story?.id || state.storyId,
    storyTitle: state.story?.title || state.storyTitle,
    storySnapshot: state.story || state.storySnapshot || null,
    undoStack: [],
    redoStack: [],
    characterPortrait: stripEphemeral(state.characterPortrait),
    worldMapArt: stripEphemeral(state.worldMapArt),
    sceneIllustrations: (state.sceneIllustrations || []).map(stripEphemeral),
    portraitHistory: (state.portraitHistory || []).map(stripEphemeral),
    timelineBranches: (state.timelineBranches || []).map(b => (
      b?.snapshot ? { ...b, snapshot: stripSnapshotMedia(b.snapshot) } : b
    )),
  };
  const files = [{ name: 'campaign.json', data: JSON.stringify(cleanState, null, 2) }];
  const hashes = new Set();
  collectMediaHashes(state, hashes);
  for (const branch of (state.timelineBranches || [])) {
    if (branch?.snapshot) collectMediaHashes(branch.snapshot, hashes);
  }
  for (const hash of hashes) {
    const rec = await getMediaBlobRecord(hash);
    if (rec?.bytes) files.push({ name: `media/${hash}.${extFromMime(rec.mime)}`, data: rec.bytes });
  }
  const zip = buildZipArchive(files);
  return {
    filename: `${(state.character?.name || username || 'arcane').replace(/[^a-z0-9]+/gi, '_')}_${slot}.arcane.zip`,
    bytes: zip,
  };
}

export async function importCampaignBundle(zipInput) {
  const entries = parseZipArchive(zipInput);
  if (entries.length > 250) throw new Error('Archive exceeds maximum entry limit');
  let totalBytes = 0;
  for (const e of entries) {
    totalBytes += e.data?.byteLength || 0;
    if (totalBytes > 128 * 1024 * 1024) throw new Error('Archive exceeds maximum uncompressed size');
  }
  const campaignEntry = entries.find(e => e.name === 'campaign.json');
  if (!campaignEntry) throw new Error('Archive is missing campaign.json');
  const campaign = JSON.parse(new TextDecoder('utf-8').decode(campaignEntry.data));
  let mediaCount = 0;
  for (const entry of entries) {
    const m = entry.name.match(/^media\/([a-zA-Z0-9_-]{4,128})\.(webp|png|jpg|jpeg)$/i);
    if (!m) continue;
    const declaredHash = m[1];
    const computedHash = await sha256Hex(entry.data);
    // Reject forged SHA-256 hex names (64 hex chars) whose content doesn't match
    const hash = /^[a-f0-9]{64}$/i.test(declaredHash) && declaredHash.toLowerCase() !== computedHash.toLowerCase()
      ? computedHash
      : declaredHash;
    const mime = mimeFromExt(m[2]);
    const record = {
      hash,
      mime,
      bytes: entry.data,
      size: entry.data.byteLength,
      kind: 'imported',
      createdAt: new Date().toISOString(),
    };
    await dbTx('media', 'readwrite', (store, mem) => {
      if (mem) { mem.set(hash, record); return record; }
      return store.put(record);
    });
    mediaCount += 1;
  }
  return { campaign, mediaCount };
}

export async function pruneUnreferencedMedia(keepHashes = []) {
  const keep = new Set((Array.isArray(keepHashes) ? keepHashes : []).filter(Boolean));
  let pruned = 0;
  let kept = 0;
  await dbTx('media', 'readwrite', (store, mem) => {
    if (mem) {
      for (const hash of [...mem.keys()]) {
        if (keep.has(hash)) kept += 1;
        else { mem.delete(hash); pruned += 1; }
      }
      return { pruned, kept };
    }
    const req = store.getAllKeys();
    req.addEventListener('success', () => {
      for (const hash of (req.result || [])) {
        if (keep.has(hash)) kept += 1;
        else { store.delete(hash); pruned += 1; }
      }
    });
    return req;
  });
  return { pruned, kept };
}
