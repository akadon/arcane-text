// Shared pure helpers for Specialist Multi-Agent modules and multi-voice TTS.

import { filterVisibleSecrets } from '../../engine/memory/chronicle-memory.js';

export const KOKORO_VOICE_MAP = {
  warm_female: 'af_sarah',
  crisp_female: 'bf_emma',
  playful_female: 'af_sky',
  gruff_male: 'am_adam',
  gentle_male: 'am_michael',
  ethereal: 'bf_isabella',
};

export function voiceHintToKokoroVoice(hint, fallback = 'af_bella') {
  return KOKORO_VOICE_MAP[hint] || fallback;
}

export function scrubVisibleSecrets(text, state) {
  let out = String(text || '');
  const blocked = filterVisibleSecrets(state);
  if (!Array.isArray(blocked) || !blocked.length) return out;
  for (const secret of blocked) {
    if (!secret || String(secret).length < 3) continue;
    const escaped = String(secret).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(escaped, 'gi'), '[hidden]');
  }
  return out;
}

export function getLastNarration(history, maxLen = 520) {
  const arr = history || [];
  for (let i = arr.length - 1; i >= 0; i -= 1) {
    if (arr[i]?.type === 'narration' && arr[i].text) {
      return String(arr[i].text).slice(-maxLen);
    }
  }
  return '';
}

export function combineSignals(signal, timeoutMs) {
  const timeout = AbortSignal.timeout(Math.max(500, timeoutMs));
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}
