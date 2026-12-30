import { upsertOffer } from '../../../engine/world/society/offers.js';

function resolveNpcKey(npcMemory, rawName) {
  const trimmed = String(rawName || '').trim();
  if (!trimmed) return '';
  if (npcMemory && Object.prototype.hasOwnProperty.call(npcMemory, trimmed)) return trimmed;
  const lower = trimmed.toLowerCase();
  const matches = Object.keys(npcMemory || {}).filter(k => k.toLowerCase() === lower);
  return matches.length === 1 ? matches[0] : trimmed;
}

function hashClueText(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function socialMemoryReducer(state, action) {
  switch (action.type) {
    // --- NPC Memory (#1) ---
    case 'NPC_MEMORY': {
      const { name, text, speaker, knowledge, location, correction, clearKnowledge, knownHeroIdentity } = action.payload || {};
      const key = resolveNpcKey(state.npcMemory || {}, name);
      if (!key) return state;
      const existing = state.npcMemory[key] || { conversationHistory: [], lastMet: state.turn, relationship: 0, knowledgeAbout: [] };
      if (clearKnowledge === true) {
        return {
          ...state,
          npcMemory: {
            ...state.npcMemory,
            [key]: { ...existing, knowledgeAbout: [] },
          },
        };
      }
      if (correction === true) {
        const nextList = Array.isArray(knowledge)
          ? knowledge.map(k => String(k || '').trim()).filter(Boolean).slice(-20)
          : typeof knowledge === 'string' && knowledge.trim()
            ? knowledge.split(/\n|;/).map(s => s.trim()).filter(Boolean).slice(-20)
            : [];
        return {
          ...state,
          npcMemory: {
            ...state.npcMemory,
            [key]: { ...existing, knowledgeAbout: nextList },
          },
        };
      }
      const cleanKnowledge = typeof knowledge === 'string' ? knowledge.trim() : '';
      const newHistory = text
        ? [...existing.conversationHistory, { text, speaker: speaker || key, turn: state.turn }].slice(-30)
        : existing.conversationHistory;
      const newKnowledge = cleanKnowledge
        ? [...existing.knowledgeAbout.filter(k => k !== cleanKnowledge), cleanKnowledge].slice(-20)
        : existing.knowledgeAbout;
      const resolvedIdentity = knownHeroIdentity || existing.knownHeroIdentity;
      return {
        ...state,
        npcMemory: {
          ...state.npcMemory,
          [key]: {
            ...existing,
            location: location || existing.location || state.currentLocation,
            conversationHistory: newHistory,
            lastMet: state.turn,
            knowledgeAbout: newKnowledge,
            ...(resolvedIdentity ? { knownHeroIdentity: resolvedIdentity } : {}),
          },
        },
      };
    }

    case 'UPDATE_NPC_RELATIONSHIP': {
      const key = resolveNpcKey(state.npcMemory || {}, action.payload?.name);
      if (!key) return state;
      const npc = state.npcMemory[key] || { conversationHistory: [], lastMet: state.turn, relationship: 0, knowledgeAbout: [] };
      return {
        ...state,
        npcMemory: {
          ...state.npcMemory,
          [key]: {
            ...npc,
            lastMet: state.turn,
            relationship: Math.max(-10, Math.min(10, npc.relationship + (action.payload?.delta || 0))),
          },
        },
      };
    }

    // --- Legacy / World State (#14) ---
    case 'RECORD_NPC_REFUSAL': {
      const { npc, topic, reason = '', requiredLeverage = '' } = action.payload || {};
      if (!npc || !topic) return state;
      const key = `${String(npc).toLowerCase()}::${String(topic).toLowerCase()}`;
      return {
        ...state,
        npcRefusals: {
          ...(state.npcRefusals || {}),
          [key]: { npc, topic, reason, requiredLeverage, turn: state.turn || 0, count: ((state.npcRefusals?.[key]?.count) || 0) + 1 },
        },
      };
    }

    case 'CLEAR_NPC_REFUSAL': {
      const { npc, topic } = action.payload || {};
      if (!npc || !topic) return state;
      const key = `${String(npc).toLowerCase()}::${String(topic).toLowerCase()}`;
      if (!state.npcRefusals?.[key]) return state;
      const next = { ...(state.npcRefusals || {}) };
      delete next[key];
      return { ...state, npcRefusals: next };
    }

    case 'UPSERT_OFFER': {
      return { ...state, worldOffers: upsertOffer(state.worldOffers, action.payload, state.turn || 0) };
    }

    case 'PIN_CLUE': {
      const payload = action.payload || {};
      const text = String(payload.text || '').trim().slice(0, 220);
      if (!text) return state;
      const existing = state.pinnedClues || [];
      const turn = payload.turn !== undefined && payload.turn !== null && Number.isFinite(Number(payload.turn))
        ? Number(payload.turn)
        : (state.turn ?? 0);
      const slug = text.slice(0, 16).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'note';
      const id = String(payload.id || `clue_${turn}_${slug}_${hashClueText(text)}`);
      if (existing.some(c => c.text === text || (payload.id && c.id === id))) return state;
      const entry = {
        id,
        text,
        location: payload.location || state.currentLocation || 'Aurelia Crossing',
        day: Number(payload.day) || state.day || 1,
        turn,
        speaker: payload.speaker || '',
        pinnedAt: new Date().toISOString(),
      };
      return { ...state, pinnedClues: [entry, ...existing].slice(0, 500) };
    }

    case 'UNPIN_CLUE': {
      const id = action.payload;
      return { ...state, pinnedClues: (state.pinnedClues || []).filter(c => c.id !== id) };
    }

    default:
      return undefined;
  }
}
