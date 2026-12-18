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
    if (mem) { mem.set(id, record); return record; }
    return store.put(record);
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
  const header = ({ id, character, savedAt, currentLocation, day, turn, guidedMode }) => ({
    id, character: { name: character?.name, class: character?.class },
    savedAt, currentLocation, day, turn, guidedMode,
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

function findCentralSizes(bytes, view) {
  const map = new Map();
  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minOffset; i -= 1) {
    if (view.getUint32(i, true) === 0x06054B50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) return map;
  const cdSize = view.getUint32(eocdOffset + 12, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  const decoder = new TextDecoder('utf-8');
  let cursor = cdOffset;
  const end = Math.min(bytes.length, cdOffset + cdSize);
  while (cursor + 46 <= end) {
    if (view.getUint32(cursor, true) !== 0x02014B50) break;
    const method = view.getUint16(cursor + 10, true);
    const crc = view.getUint32(cursor + 16, true);
    const compSize = view.getUint32(cursor + 20, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const name = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLen));
    map.set(localOffset, { name, method, crc, compSize });
    cursor += 46 + nameLen + extraLen + commentLen;
  }
  return map;
}
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  }
  return (c ^ 0xFFFFFFFF) >>> 0;
}

export function buildZipArchive(files = []) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const dataBytes = file.data instanceof Uint8Array
      ? file.data
      : typeof file.data === 'string'
        ? encoder.encode(file.data)
        : new Uint8Array(file.data || 0);
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034B50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // STORE
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014B50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);

    localParts.push(local, dataBytes);
    centralParts.push(central);
    offset += local.length + size;
  }

  let centralSize = 0;
  for (const c of centralParts) centralSize += c.length;

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054B50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const total = offset + centralSize + 22;
  const out = new Uint8Array(total);
  let cursor = 0;
  for (const part of localParts) { out.set(part, cursor); cursor += part.length; }
  for (const part of centralParts) { out.set(part, cursor); cursor += part.length; }
  out.set(eocd, cursor);
  return out;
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

export function parseZipArchive(zipInput) {
  const bytes = zipInput instanceof Uint8Array ? zipInput : new Uint8Array(zipInput || 0);
  if (bytes.length < 22) throw new Error('Invalid archive: file too small');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder('utf-8');
  const centralMap = findCentralSizes(bytes, view);
  const entries = [];
  let offset = 0;

  while (offset + 30 <= bytes.length) {
    const sig = view.getUint32(offset, true);
    if (sig !== 0x04034B50) break;
    const flags = view.getUint16(offset + 6, true);
    const cd = centralMap.get(offset);
    const method = cd?.method ?? view.getUint16(offset + 8, true);
    if (method !== 0) throw new Error(`Unsupported ZIP compression method (${method}); expected STORE`);
    const localCrc = view.getUint32(offset + 14, true);
    const localCompSize = view.getUint32(offset + 18, true);
    const expectedCrc = (flags & 0x08) && cd ? cd.crc : localCrc;
    const compSize = (localCompSize === 0 && cd) ? cd.compSize : localCompSize;
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLen + extraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > bytes.length) throw new Error('Corrupt ZIP archive: truncated file entry');
    const name = decoder.decode(bytes.subarray(nameStart, nameStart + nameLen));
    const data = bytes.slice(dataStart, dataEnd);
    if (crc32(data) !== expectedCrc) throw new Error(`Corrupt ZIP entry "${name}": CRC32 mismatch`);
    entries.push({ name, data });
    offset = dataEnd;
    if ((flags & 0x08) && offset + 12 <= bytes.length) {
      const ddSig = view.getUint32(offset, true);
      offset += ddSig === 0x08074B50 ? 16 : 12;
    }
  }

  if (entries.length === 0) throw new Error('No readable files found in ZIP archive');
  return entries;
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
