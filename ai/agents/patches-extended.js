// Pure bounded patch sanitizers for Wave 6 post-turn detectors.
// Never emits HP, gold, XP, forced transformations, or unsolicited active quests.

import { isCalmAction } from '../../engine/core/director.js';
import { isPlaceFragment } from '../../engine/extraction/narrative-parser.js';

export function buildVowGoalPatch(state, data) {
  if (!data || typeof data !== 'object') return null;
  const openVows = (state?.vows || []).filter(v => !v.completed);
  const vowUpdates = (Array.isArray(data.vowAdvances) ? data.vowAdvances.slice(0, 3) : [])
    .map(v => {
      const hit = openVows.find(ov =>
        (v?.id && ov.id === v.id)
        || (v?.title && String(ov.title || '').toLowerCase() === String(v.title).trim().toLowerCase()),
      );
      if (!hit) return null;
      const boxes = Math.max(1, Math.min(2, Math.round(Number(v.boxes) || 1)));
      return { id: hit.id, boxes };
    })
    .filter(Boolean);

  if (!vowUpdates.length) return null;
  return { vowUpdates };
}

export function buildClockTensionPatch(state, data, { command = '' } = {}) {
  if (!data || typeof data !== 'object' || !Array.isArray(state?.worldClocks)) return null;
  const calm = isCalmAction(command);
  const clockDeltas = (Array.isArray(data.clockDeltas) ? data.clockDeltas.slice(0, 2) : [])
    .map(c => {
      const target = state.worldClocks.find(wc => wc?.id === c?.id && wc.progress < wc.max);
      if (!target) return null;
      const delta = Math.max(-1, Math.min(1, Math.round(Number(c.delta) || 0)));
      if (!delta) return null;
      // Never push a clock over its climax threshold during a calm player action.
      if (calm && delta > 0 && target.progress + delta >= target.max) return null;
      return { id: target.id, delta };
    })
    .filter(Boolean);

  if (!clockDeltas.length) return null;
  return { clockDeltas };
}

export function buildVisualContinuityPatch(data) {
  if (!data || typeof data !== 'object') return null;
  const parts = [data.outfitTags, data.persistentDetails, data.visualLockNote]
    .map(s => String(s || '').trim())
    .filter(Boolean);
  if (!parts.length) return null;
  return { visualNotes: parts.join(' · ').slice(0, 220) };
}

export function buildCodexLorePatch(state, data) {
  if (!data || typeof data !== 'object') return null;
  const existing = new Set((state?.codex?.terms || []).map(t => String(t?.name || '').toLowerCase()));
  const codexTerms = (Array.isArray(data.entries) ? data.entries.slice(0, 2) : [])
    .filter(e => e?.name && e?.description && String(e.name).trim().length >= 3 && !isPlaceFragment(e.name))
    .map(e => ({
      name: String(e.name).trim().slice(0, 60),
      description: String(e.description).trim().slice(0, 180),
    }))
    .filter(e => !existing.has(e.name.toLowerCase()));
  if (!codexTerms.length) return null;
  return { codexTerms };
}

export function buildOffscreenAgendaPatch(state, simResults = []) {
  const known = state?.npcMemory || {};
  const offscreenNpcUpdates = (Array.isArray(simResults) ? simResults : [])
    .filter(r => r?.npc && known[r.npc] && (r.nextAgenda || r.offscreenNote))
    .slice(0, 3)
    .map(r => ({
      npc: String(r.npc).trim().slice(0, 60),
      agenda: String(r.nextAgenda || '').trim().slice(0, 140),
      offscreenNote: String(r.offscreenNote || '').trim().slice(0, 180),
    }));
  if (!offscreenNpcUpdates.length) return null;
  return { offscreenNpcUpdates };
}
