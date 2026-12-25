// Client-side SillyTavern Character Card V3 (ccv3) & V2 (chara) PNG chunk reader/writer.
// Pure binary Uint8Array parser/serializer with zero external dependencies.

const PNG_SIG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

// Minimal 1x1 transparent PNG fallback when exporting without an embedded portrait image.
const FALLBACK_PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGMAAQAABQABDQottAAAAABJRU5ErkJggg==';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function utf8Encode(str) {
  return new TextEncoder().encode(String(str || ''));
}

function utf8Decode(bytes) {
  return new TextDecoder('utf-8').decode(bytes);
}

function toBase64Utf8(str) {
  const bytes = utf8Encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function fromBase64Utf8(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return utf8Decode(bytes);
}

function writeU32BE(val) {
  const out = new Uint8Array(4);
  out[0] = (val >>> 24) & 0xff;
  out[1] = (val >>> 16) & 0xff;
  out[2] = (val >>> 8) & 0xff;
  out[3] = val & 0xff;
  return out;
}

function readU32BE(bytes, offset) {
  return ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
}

export function buildMinimalPngBytes() {
  const bin = atob(FALLBACK_PNG_BASE64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function isPng(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 24) return false;
  for (let i = 0; i < 8; i++) if (bytes[i] !== PNG_SIG[i]) return false;
  return true;
}

function parsePngChunks(bytes) {
  if (!isPng(bytes)) throw new Error('Not a valid PNG byte buffer.');
  const chunks = [];
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const len = readU32BE(bytes, offset);
    const type = utf8Decode(bytes.subarray(offset + 4, offset + 8));
    const dataStart = offset + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > bytes.length) break;
    chunks.push({ type, data: bytes.subarray(dataStart, dataEnd) });
    offset = dataEnd + 4;
    if (type === 'IEND') break;
  }
  return chunks;
}

function makeTextChunk(keyword, value) {
  const keyBytes = utf8Encode(keyword);
  const valBytes = utf8Encode(value);
  const data = new Uint8Array(keyBytes.length + 1 + valBytes.length);
  data.set(keyBytes, 0);
  data[keyBytes.length] = 0;
  data.set(valBytes, keyBytes.length + 1);
  return { type: 'tEXt', data };
}

function serializePngChunks(chunks) {
  const parts = [PNG_SIG];
  for (const chunk of chunks) {
    const typeBytes = utf8Encode(chunk.type);
    const payloadForCrc = new Uint8Array(4 + chunk.data.length);
    payloadForCrc.set(typeBytes, 0);
    payloadForCrc.set(chunk.data, 4);
    parts.push(writeU32BE(chunk.data.length), payloadForCrc, writeU32BE(crc32(payloadForCrc)));
  }
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let ptr = 0;
  for (const p of parts) {
    out.set(p, ptr);
    ptr += p.length;
  }
  return out;
}

export function buildCharacterCardV3Payload(state = {}) {
  const ch = state.character || {};
  const form = ch.form || 'Human';
  const tags = [
    'arcane-text',
    ch.race || 'Human',
    ch.class || 'Adventurer',
    ...(ch.formTags || []),
  ].filter(Boolean);

  return {
    spec: 'chara_card_v3',
    spec_version: '3.0',
    data: {
      name: ch.name || state.username || 'Wanderer',
      description: [
        `${ch.name || 'Wanderer'} is a level ${state.level || 1} ${ch.race || 'Human'} ${ch.class || 'Adventurer'} (${form}).`,
        (ch.portraitIdentity || ch.appearance) ? `Appearance: ${ch.portraitIdentity || ch.appearance}.` : '',
        ch.formDescription ? `Current form traits: ${ch.formDescription}.` : '',
        ch.description || ch.backstory || state.story?.prompt || state.storyConfig?.setting || '',
      ].filter(Boolean).join('\n'),
      personality: ch.personality || state.narrativeMood || 'Resilient, curious, and observant.',
      scenario: `Spotted in ${state.currentLocation || 'Aurelia Crossing'} amidst the ${state.guildRank || 'Copper'} Guild circuit.`,
      first_mes: `"Hail, traveler. Keep an eye on the Rift clouds today—${state.currentLocation || 'Aurelia Crossing'} never stays quiet for long."`,
      mes_example: '',
      system_prompt: '',
      tags,
      creator: 'Arcane Text',
      character_version: '2.0',
      extensions: {
        arcaneText: {
          level: state.level || 1,
          race: ch.race || 'Human',
          class: ch.class || 'Adventurer',
          form,
          formTags: ch.formTags || [],
          portraitSeed: ch.portraitSeed || 42,
        },
      },
    },
  };
}

export function writeCharacterCardPng(pngBytes, cardPayload) {
  const baseBytes = pngBytes && pngBytes.length > 0 ? pngBytes : buildMinimalPngBytes();
  const payload = cardPayload?.spec ? cardPayload : buildCharacterCardV3Payload(cardPayload);
  const v3B64 = toBase64Utf8(JSON.stringify(payload));
  const v2Obj = { ...(payload.data || {}), spec: 'chara_card_v2', spec_version: '2.0' };
  const v2B64 = toBase64Utf8(JSON.stringify(v2Obj));

  const existing = parsePngChunks(baseBytes).filter(chunk => {
    if (chunk.type !== 'tEXt') return true;
    const nul = chunk.data.indexOf(0);
    const key = nul >= 0 ? utf8Decode(chunk.data.subarray(0, nul)) : '';
    return key !== 'ccv3' && key !== 'chara';
  });

  const withoutEnd = existing.filter(c => c.type !== 'IEND');
  const end = existing.find(c => c.type === 'IEND') || { type: 'IEND', data: new Uint8Array(0) };

  return serializePngChunks([
    ...withoutEnd,
    makeTextChunk('ccv3', v3B64),
    makeTextChunk('chara', v2B64),
    end,
  ]);
}

export function readCharacterCardPng(pngBytes) {
  const chunks = parsePngChunks(pngBytes);
  const found = {};
  for (const chunk of chunks) {
    if (chunk.type !== 'tEXt') continue;
    const nul = chunk.data.indexOf(0);
    if (nul < 0) continue;
    const key = utf8Decode(chunk.data.subarray(0, nul)).toLowerCase();
    if (key === 'ccv3' || key === 'chara') {
      const b64 = utf8Decode(chunk.data.subarray(nul + 1));
      try {
        found[key] = JSON.parse(fromBase64Utf8(b64));
      } catch { /* ignore malformed chunk */ }
    }
  }
  const raw = found.ccv3 || found.chara;
  if (!raw) return null;
  if (raw.spec === 'chara_card_v3' && raw.data) return raw;
  const data = raw.data || raw;
  return {
    spec: 'chara_card_v3',
    spec_version: '2.0',
    data,
  };
}

export function cardToSimAdventurer(card) {
  const d = card?.data || {};
  const ext = d.extensions?.arcaneText || {};
  return {
    id: `card_${String(d.name || 'stranger').toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${Date.now().toString(36)}`,
    name: String(d.name || 'Imported Wanderer').slice(0, 40),
    class: ext.class || 'Adventurer',
    rank: (ext.level || 1) >= 6 ? 'Gold' : (ext.level || 1) >= 3 ? 'Iron' : 'Copper',
    level: ext.level || 1,
    location: 'Aurelia Crossing',
    preset: /healer|cleric|druid/i.test(String(ext.class || d.description)) ? 'healer'
      : /rogue|thief|bard|fox/i.test(String(ext.class || d.description)) ? 'trickster'
      : 'vanguard',
    lastDeed: `Arrived via Character Card import${d.creator ? ` (${d.creator})` : ''}`,
    recruited: false,
    fromCard: true,
    description: String(d.description || '').slice(0, 220),
  };
}
