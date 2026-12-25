import { upsertOffer } from '../../../engine/world/society/offers.js';

export function socialMemoryReducer(state, action) {
  switch (action.type) {
    // --- NPC Memory (#1) ---
    case 'NPC_MEMORY': {
      const { name, text, speaker, knowledge, location } = action.payload;
      const existing = state.npcMemory[name] || { conversationHistory: [], lastMet: state.turn, relationship: 0, knowledgeAbout: [] };
      const newHistory = [...existing.conversationHistory, { text, speaker: speaker || name, turn: state.turn }].slice(-30);
      const clearingKnowledge = Object.prototype.hasOwnProperty.call(action.payload, 'knowledge') && !knowledge;
      const newKnowledge = clearingKnowledge
        ? []
        : knowledge
          ? [...existing.knowledgeAbout.filter(k => k !== knowledge), knowledge].slice(-20)
          : existing.knowledgeAbout;
      return {
        ...state,
        npcMemory: {
          ...state.npcMemory,
          [name]: {
            ...existing,
            location: location || existing.location || state.currentLocation,
            conversationHistory: newHistory,
            lastMet: state.turn,
            knowledgeAbout: newKnowledge,
          },
        },
      };
    }

    case 'UPDATE_NPC_RELATIONSHIP': {
      const npc = state.npcMemory[action.payload.name] || { conversationHistory: [], lastMet: state.turn, relationship: 0, knowledgeAbout: [] };
      return { ...state, npcMemory: { ...state.npcMemory, [action.payload.name]: { ...npc, relationship: Math.max(-10, Math.min(10, npc.relationship + (action.payload.delta || 0))) } } };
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
      const id = String(payload.id || `clue_${state.turn || 0}_${text.slice(0, 16).toLowerCase().replace(/[^a-z0-9]+/g, '_')}`);
      if (existing.some(c => c.id === id || c.text === text)) return state;
      const entry = {
        id,
        text,
        location: payload.location || state.currentLocation || 'Aurelia Crossing',
        day: Number(payload.day) || state.day || 1,
        turn: Number(payload.turn ?? state.turn) || 0,
        speaker: payload.speaker || '',
        pinnedAt: new Date().toISOString(),
      };
      return { ...state, pinnedClues: [entry, ...existing].slice(0, 40) };
    }

    case 'UNPIN_CLUE': {
      const id = action.payload;
      return { ...state, pinnedClues: (state.pinnedClues || []).filter(c => c.id !== id) };
    }

    default:
      return undefined;
  }
}
