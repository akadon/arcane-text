import { crc32, buildZipArchive, parseZipArchive } from '../infrastructure/saves/zip.js';
export { crc32, buildZipArchive, parseZipArchive };

// Hybrid v8 Persistence: IndexedDB for saves, SHA-256 deduplicated WebP media, causal events,
// timeline branches, plus pure-JS ZIP (.arcane.zip) export/import and SSR-safe memory fallback.

const DB_NAME = 'arcane_text_v8';
const DB_VERSION = 1;
const MEMORY_FALLBACK = {
  saves: new Map(),
  media: new Map(),
  events: new Map(),
  timelines: new Map(),
};

function hasIndexedDb() {
  return typeof globalThis !== 'undefined' && typeof globalThis.indexedDB !== 'undefined';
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
  const db = await openArcaneDb().catch(() => null);
  if (!db) {
    const mem = MEMORY_FALLBACK[storeName];
    return runner(null, mem);
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    let result;
    const req = runner(store, null);
    if (req && typeof req === 'object' && 'onsuccess' in req) {
      req.onsuccess = () => { result = req.result; };
    } else {
      result = req;
    }
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

export async function putSaveRecord(id, payload) {
  const record = { id, ...payload, updatedAt: new Date().toISOString() };
  return dbTx('saves', 'readwrite', (store, mem) => {
    const incomingRev = Number(record.saveRevision) || 0;
    if (mem) {
      const existingRev = Number(mem.get(id)?.saveRevision) || 0;
      if (existingRev > 0 && incomingRev > 0 && existingRev > incomingRev) return mem.get(id);
      mem.set(id, record);
      return record;
    }
    const check = store.get(id);
    check.onsuccess = () => {
      const existingRev = Number(check.result?.saveRevision) || 0;
      if (existingRev > 0 && incomingRev > 0 && existingRev > incomingRev) return;
      store.put(record);
    };
    return check;
  });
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
      sceneIllustrations: (snap.sceneIllustrations || []).map(stripEphemeral),
      portraitHistory: (snap.portraitHistory || []).map(stripEphemeral),
    };
  };
  const collectMediaHashes = (target, hashes) => {
    if (!target || typeof target !== 'object') return;
    if (target.characterPortrait?.mediaHash) hashes.add(target.characterPortrait.mediaHash);
    for (const img of (target.sceneIllustrations || [])) {
      if (img?.mediaHash) hashes.add(img.mediaHash);
    }
    for (const entry of (target.portraitHistory || [])) {
      if (entry?.mediaHash) hashes.add(entry.mediaHash);
    }
  };
  const cleanState = {
    ...state,
    undoStack: [],
    redoStack: [],
    characterPortrait: stripEphemeral(state.characterPortrait),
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
  const campaignEntry = entries.find(e => e.name === 'campaign.json');
  if (!campaignEntry) throw new Error('Archive is missing campaign.json');
  const campaign = JSON.parse(new TextDecoder('utf-8').decode(campaignEntry.data));
  let mediaCount = 0;
  for (const entry of entries) {
    const m = entry.name.match(/^media\/([^/]+)\.(webp|png|jpg|jpeg)$/i);
    if (!m) continue;
    const hash = m[1];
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
