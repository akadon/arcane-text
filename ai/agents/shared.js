// Shared pure helpers for Specialist Multi-Agent modules and multi-voice TTS.

import { filterVisibleSecrets } from '../../engine/memory/chronicle-memory.js';
import { isCalmAction } from '../../engine/core/director.js';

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

export function formatCausalEvent(ev) {
  if (!ev || typeof ev !== 'object') return '';
  if (ev.summary || ev.text || ev.description) {
    return String(ev.summary || ev.text || ev.description).trim();
  }
  const parts = [ev.subject, ev.verb && String(ev.verb).replace(/_/g, ' '), ev.object].filter(Boolean);
  return parts.join(' ').trim();
}

export function formatVisibleFact(fact) {
  if (typeof fact === 'string') return fact.trim();
  if (fact && typeof fact === 'object') return String(fact.text || fact.fact || fact.summary || '').trim();
  return '';
}

export function computeTurnChangeMask(state = {}, command = '', turnPayload = {}) {
  const cmdLower = String(command || '').toLowerCase();
  const proseLower = String(turnPayload?.prose || '').toLowerCase();
  const combined = `${cmdLower} ${proseLower}`;
  const calm = isCalmAction(command);
  const combatActive = Boolean(state?.combat?.active || state?.sceneType === 'combat');
  const locationChanged = Boolean(turnPayload?.locationChanged);
  const formChanged = Boolean(turnPayload?.formChanged);
  const clockClimax = Boolean(turnPayload?.clockClimax);
  const hasKnownNpc = (state?.codex?.npcs || []).some(n => n?.name && combined.includes(n.name.toLowerCase()))
    || Object.values(state?.npcMemory || {}).some(m => m?.location && m.location === state?.currentLocation);
  const hasNpc = Boolean(hasKnownNpc || (state?.companions || []).length > 0);
  const tier = combatActive
    ? 'combat'
    : (locationChanged || formChanged || clockClimax || (state?.deathSaves?.failures || 0) >= 3)
      ? 'pivotal'
      : calm
        ? 'quiet'
        : hasNpc
          ? 'social'
          : 'quiet';
  return { tier, calm, hasNpc, locationChanged, formChanged, combatActive, clockClimax };
}
